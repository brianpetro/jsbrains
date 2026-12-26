// Copyright (c) Brian Joseph Petro

// Permission is hereby granted, free of charge, to any person obtaining
// a copy of this software and associated documentation files (the
// "Software"), to deal in the Software without restriction, including
// without limitation the rights to use, copy, modify, merge, publish,
// distribute, sublicense, and/or sell copies of the Software, and to
// permit persons to whom the Software is furnished to do so, subject to
// the following conditions:

// The above copyright notice and this permission notice shall be
// included in all copies or substantial portions of the Software.

// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
// EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
// MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
// NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
// LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
// OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
// WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

import { SmartEvents } from 'smart-events';
import { SmartSettings } from 'smart-settings/smart_settings.js';
import { normalize_exclusion_list } from 'smart-sources/utils/exclusions.js';
import { is_legacy_component_collection, normalize_opts } from './utils/normalize_opts.js';
import { deep_clone_config } from './utils/deep_clone_config.js';
import { merge_env_config } from './utils/merge_env_config.js';
import pkg from './package.json' with { type: 'json' };

/** Each environment owns its application, settings, collections and modules. */
export class SmartEnv {
  static version = pkg.version;
  scope_name = 'smart_env';

  constructor() {
    this.state = 'init';
    this.smart_components = { render_component: this.render_component.bind(this) };
    this.collections = {};
    this._load_promise = null;
  }

  /** SmartEvents.create installs the event bus on this instance on first use. */
  get events() {
    return SmartEvents.create(this, build_events_opts(this.config.modules?.smart_events));
  }

  /** Publish only after a complete build. A failed read can be retried. */
  get config() {
    while (!this._config?.revision) {
      // Invalidation during a build detaches this snapshot, including its revision.
      const snapshot = this._config = {};
      snapshot.value = this.build_config();
      snapshot.revision = Symbol();
    }
    return this._config.value;
  }

  /** Standalone environments use the active main's configuration only. */
  build_config() {
    if (!this._env_config) return {};
    const opts = deep_clone_config(this._env_config);
    opts.version = this.constructor.version;
    return merge_env_config({}, normalize_opts(opts));
  }

  /** A scope can check its snapshot without reading or retaining the config. */
  get config_revision() {
    return this._config?.revision;
  }

  /** Call after editing configuration inputs or class versions in place. */
  invalidate_config() {
    this._config = null;
    this._smart_view = null;
  }

  /**
   * Serializes all collection data in the environment into a plain object.
   * @returns {object}
   */
  to_json() {
    return Object.fromEntries(
      Object.entries(this).filter(([, val]) => typeof val?.collection_key !== 'undefined')
        .map(([key, collection]) => [key, collection_to_plain(collection)]),
    );
  }

  /**
   * Bind an application to a fresh environment. Call load() to start I/O.
   * @param {Object} main
   * @param {Object} env_config
   * @returns {Promise<SmartEnv>}
   */
  static async create(main, env_config) {
    if (!main || typeof main !== 'object') throw new TypeError('SmartEnv: Invalid main object provided');
    if (!env_config) throw new Error("SmartEnv.create: 'env_config' parameter is required.");

    const env = new this();
    env._main = main;
    env._env_config = env_config;
    env.create_env_getter(main);
    return env;
  }

  /** Standalone scopes stay attached to the instance that created them. */
  create_env_getter(scope) {
    Object.defineProperty(scope, 'env', { configurable: true, get: () => this });
  }

  /** All callers share the full load, including asynchronous after_load work. */
  load() {
    if (this._load_promise) return this._load_promise;
    if (this.state !== 'init') return Promise.reject(new Error('Cannot load an inactive environment.'));

    this.state = 'loading';
    // Publish the promise before any user code can re-enter load().
    this._load_promise = Promise.resolve().then(async () => {
      try {
        if (this.state === 'loading') await this.run_load();
        if (this.state === 'loading') await this.after_load();
        if (this.state === 'loading') await this.publish_loaded();
        return this;
      } catch (error) {
        if (this.state !== 'loading' && this.state !== 'loaded') return this;
        this.state = 'load_error';
        throw error;
      }
    });
    return this._load_promise;
  }

  /** Share settings and collection construction without loading collection data. */
  init() {
    return this._init_promise ??= Promise.resolve().then(async () => {
      await this.prepare_data_dir();
      if (this.state !== 'init' && this.state !== 'loading') return;
      if (!this.settings) await SmartSettings.create(this);
      const config = this.config;
      // Custom loaders and preinstalled settings need defaults before collection initialization.
      apply_defaults(this, config.default_settings);
      if (this.state === 'init' || this.state === 'loading') await this.init_collections(config);
    }).catch(error => {
      this._init_promise = null;
      throw error;
    });
  }

  /** Standalone source collections use this inventory during initialization. */
  prepare_data_dir() {
    return this.fs.load_files();
  }

  async run_load() {
    await this.init();
    if (this.state !== 'loading') return;
    await this.ready_to_load_collections();
    await this.load_collections();
    return this;
  }

  /** Required initialization that must complete before the environment is ready. */
  async after_load() {}

  /** Publish readiness only after all required work succeeds. */
  publish_loaded() {
    this.state = 'loaded';
  }

  /**
   * Initializes collection classes if they have an 'init' function.
   * @param {Object} [config=this.config]
   */
  async init_collections(config) {
    // The initial snapshot already supplied its defaults.
    if (!config) {
      config = this.config;
      apply_defaults(this, config.default_settings);
    }
    for (const key of Object.keys(config.collections || {})) {
      const collection_config = config.collections[key] || {};
      // Explicit re-imports can bypass normalize_opts().
      if (is_legacy_component_collection(key, collection_config)) continue;
      const _class = collection_config.class;
      const existing_collection = this[key];
      // Repeated initialization must not merge class defaults into live settings again.
      if (this.collections[key] && existing_collection?.constructor === _class) continue;

      const defaults = _class?.default_settings;
      if (defaults) apply_defaults(this, { [key]: defaults });
      if (!_class || typeof _class.init !== 'function') continue;

      if (existing_collection && existing_collection.constructor !== _class) {
        existing_collection.unload?.();
        this[key] = null;
        this.collections[key] = null;
      }

      await _class.init(this, { ...collection_config });
      this.collections[key] = 'init';
    }
  }
  /**
   * Hook/Override this method to wait for any conditions before loading collections.
   */
  async ready_to_load_collections() {
    // OVERRIDE IF NEEDED TO WAIT BEFORE LOADING COLLECTIONS
  }
  /**
   * Loads any available collections, processing their load queues.
   * @param {Object} [collections=this.collections] - Key-value map of collection states.
   */
  async load_collections(collections = this.collections) {
    const collection_keys = Object.keys(collections || {})
      .filter((key) => collections[key] === 'init')
      .sort((a, b) => {
        const order_a = this.config.collections?.[a]?.load_order || 0;
        const order_b = this.config.collections?.[b]?.load_order || 0;
        return order_a - order_b;
      })
    ;
    for (const key of collection_keys) {
      const time_start = Date.now();
      if (typeof this[key]?.process_load_queue === 'function') {
        await this[key].process_load_queue();
        this[key].load_time_ms = Date.now() - time_start;
        this.collections[key] = 'loaded';
        console.log(`Loaded ${this[key].collection_key} in ${this[key].load_time_ms}ms`);
      }
    }
  }
  /**
   * Triggers a save event in all known collections.
   */
  save() {
    for (const key of Object.keys(this.collections)) {
      this[key].process_save_queue?.();
    }
  }

  /**
   * Initialize a module from the configured `this.opts.modules`.
   * @param {string} module_key
   * @param {object} opts
   * @deprecated smart_env_config.modules is deprecated (2026-04-12)
   * @returns {object|null} instance of the requested module or null if not found
   */
  init_module(module_key, opts = {}) {
    const module_config = this.opts.modules[module_key];
    if (!module_config) {
      return console.warn(`SmartEnv: module ${module_key} not found`);
    }
    opts = {
      ...{ ...module_config, class: null },
      ...opts,
    };
    return new module_config.class(opts);
  }
  /**
   * @deprecated 2026-03-31
   */
  get notices() {
    if (!this._notices) {
      const SmartNoticesClass = this.config.modules.smart_notices.class;
      this._notices = new SmartNoticesClass(this, {
        adapter: this.config.modules.smart_notices.adapter,
      });
    }
    return this._notices;
  }

  /**
   * Renders a named component using an optional scope and options.
   * Also exposed as env.smart_components.render_component before initialization.
   * @param {string} component_key
   * @param {Object} scope
   * @param {Object} [opts]
   * @returns {Promise<HTMLElement|DocumentFragment>}
   */
  async render_component(component_key, scope, opts = {}) {
    const components = this.config.components;
    const render = scoped_render(components, scope?.key, component_key)
      ?? component_render(components, component_key)
      ?? component_render(component_group(components, 'global'), component_key);
    if (!render) throw new Error(`SmartComponents: no component found for key ${component_key}`);
    return render.call(this.smart_view, scope, opts);
  }

  /**
   * A built-in settings schema for this environment.
   * @abstract
   * @returns {Object}
   */
  get settings_config() {
    return {};
  }

  get fs_module_config() {
    return this.opts.modules.smart_fs;
  }

  get fs() {
    if (!this.smart_fs) {
      this.smart_fs = new this.fs_module_config.class(this, {
        adapter: this.fs_module_config.adapter,
        fs_path: this.opts.env_path || '',
      });
    }
    return this.smart_fs;
  }

  get env_data_dir() {
    return '.smart-env';
  }

  get data_fs() {
    if (!this._fs) {
      this._fs = new this.fs_module_config.class(this, {
        adapter: this.fs_module_config.adapter,
        fs_path: this.data_fs_path,
      });
    }
    return this._fs;
  }

  get data_fs_path() {
    if (!this._data_fs_path) {
      const env_path = this.opts.env_path || '';
      this._data_fs_path = (env_path
        + (env_path ? (env_path.includes('\\') ? '\\' : '/') : '')
        + this.env_data_dir).replace(/\\\\/g, '\\').replace(/\/\//g, '/')
      ;
    }
    return this._data_fs_path;
  }

  /**
   * Saves the current settings to the file system.
   * @param {Object|null} [settings=null] - Optional settings to override the current settings before saving.
   * @returns {Promise<void>}
   */
  async save_settings(settings) {
    this._saved = false;
    if (!(await this.data_fs.exists(''))) {
      await this.data_fs.mkdir('');
    }
    await this.data_fs.write('smart_env.json', JSON.stringify(settings, null, 2));
    this._saved = true;
  }

  /**
   * Loads settings from the file system, merging with any `default_settings`.
   * Legacy exclusion strings stay intact for older clients; array settings use separate list keys.
   * @returns {Promise<Object>} the loaded settings
   */
  async load_settings() {
    let saved = {};
    if (await this.data_fs.exists('smart_env.json')) {
      saved = JSON.parse(await this.data_fs.read('smart_env.json'));
      if (saved === null || typeof saved !== 'object' || Array.isArray(saved)) {
        throw new TypeError('smart_env.json must contain a settings object.');
      }
    } else if (!(await this.data_fs.exists(''))) {
      // Collections can create subdirectories before the first settings edit.
      await this.data_fs.mkdir('');
    }
    const settings = SmartSettings.apply_defaults(saved, this.config.default_settings);
    this._saved = true;

    const smart_sources_settings = settings.smart_sources;
    if (smart_sources_settings) {
      // Repair the short-lived build that wrote arrays to the legacy CSV keys.
      // New code uses the list keys while older clients retain parseable strings.
      if (Array.isArray(smart_sources_settings.file_exclusions)) {
        const file_exclusions = normalize_exclusion_list(
          smart_sources_settings.file_exclusions_list
            ?? smart_sources_settings.file_exclusions,
        );
        smart_sources_settings.file_exclusions_list = file_exclusions;
        // CSV cannot safely represent paths containing commas.
        smart_sources_settings.file_exclusions = file_exclusions
          .filter((value) => !value.includes(','))
          .join(',')
        ;
      }

      if (Array.isArray(smart_sources_settings.folder_exclusions)) {
        const folder_exclusions = normalize_exclusion_list(
          smart_sources_settings.folder_exclusions_list
            ?? smart_sources_settings.folder_exclusions,
        );
        smart_sources_settings.folder_exclusions_list = folder_exclusions;
        // CSV cannot safely represent paths containing commas.
        smart_sources_settings.folder_exclusions = folder_exclusions
          .filter((value) => !value.includes(','))
          .join(',')
        ;
      }
    }

    return settings;
  }

  /**
   * Refreshes file-system state if exclusions changed,
   * then re-renders relevant settings UI
   */
  async update_exclusions() {
    this.smart_sources._fs = null;
    await this.smart_sources.init_fs();
  }

  /**
   * Lazily share one SmartView across this environment's renderers.
   * @returns {object}
   */
  get smart_view() {
    if (!this._smart_view) {
      this._smart_view = this.init_module('smart_view');
    }
    return this._smart_view;
  }

  /** @deprecated access `this.state` and `collection.state` directly instead */
  get collections_loaded() {
    return this.state === 'loaded';
  }
  get main() {
    return this._main;
  }
  /**
   * @deprecated use component pattern instead
   */
  get ejs() {
    return this.opts.ejs;
  }
  /**
   * @deprecated use component pattern instead
   */
  get templates() {
    return this.opts.templates;
  }
  /**
   * @deprecated use component pattern instead
   */
  get views() {
    return this.opts.views;
  }
  /**
   * @deprecated use this.config instead
   */
  get opts() {
    return this.config;
  }
  /**
   * @deprecated Use this.main_class_name instead of this.plugin
   */
  get plugin() {
    return this.main;
  }
}

function component_render(components, key) {
  if (!components || !Object.hasOwn(components, key)) return;
  const entry = components[key];
  if (typeof entry === 'function') return entry;
  if (entry && Object.hasOwn(entry, 'render') && typeof entry.render === 'function') return entry.render;
}

// Resolve each key independently. A literal "Note.md" may supply only some renderers.
function scoped_render(components, scope_key, key) {
  if (!components || typeof scope_key !== 'string' || !scope_key) return;
  const literal = component_render(component_group(components, scope_key), key);
  if (literal || !scope_key.includes('.')) return literal;
  for (const part of scope_key.split('.')) {
    components = component_group(components, part);
    if (!components) return;
  }
  return component_render(components, key);
}

function component_group(components, key) {
  if (!components || !Object.hasOwn(components, key)) return;
  const group = components[key];
  if (!group || typeof group !== 'object') return;
  // Never enter a renderer's metadata. A group can itself contain a descriptor named "render".
  if (!Object.hasOwn(group, 'render')) return group;
  if (typeof group.render === 'object' && component_render(group, 'render')) return group;
}

// Standalone callers can supply a plain settings object.
function apply_defaults(env, defaults) {
  if (env.smart_settings?.apply_defaults) env.smart_settings.apply_defaults(defaults);
  else SmartSettings.apply_defaults(env.settings, defaults);
}

function collection_to_plain(collection) {
  return {
    items: Object.fromEntries(
      Object.entries(collection.items || {}).map(([key, item]) => [key, item.data]),
    ),
  };
}

function build_events_opts(module_config) {
  if (!module_config) return {};
  if (typeof module_config === 'function') {
    return { adapter_class: module_config };
  }
  const adapter_class = module_config.adapter_class || module_config.adapter;
  return adapter_class ? { adapter_class } : {};
}
