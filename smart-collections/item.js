// @ts-check

import { create_uid } from './utils/helpers.js';
import { deep_merge } from 'smart-utils/deep_merge.js';
import { camel_case_to_snake_case } from 'smart-utils/camel_case_to_snake_case.js';
import { collection_instance_name_from } from "./utils/collection_instance_name_from.js";
import { deep_equal } from "./utils/deep_equal.js";
import { get_item_display_name } from "./utils/get_item_display_name.js";
import { get_scoped_actions } from './utils/create_actions_proxy.js';

/** @typedef {import('./collection.js').Collection} Collection */
/** @typedef {import('smart-types').CollectionEnv} CollectionEnv */
/** @typedef {import('smart-types').CollectionItemData} CollectionItemData */
/** @typedef {import('smart-types').CollectionItemRef} CollectionItemRef */
/** @typedef {import('smart-types').CollectionFilterOptions} CollectionFilterOptions */
/** @typedef {import('smart-types').CollectionScoreResult} CollectionScoreResult */
/** @typedef {import('smart-types').CollectionEventPayload} CollectionEventPayload */
/** @typedef {import('smart-types').CollectionEventCallback} CollectionEventCallback */
/** @typedef {CollectionItem & Object.<string, *> & {env: CollectionEnv, data: CollectionItemData, key: string, collection: Collection, actions: Object.<string, *>, data_adapter: *, constructor: *}} CollectionItemThis */

/**
 * @class CollectionItem
 *
 * Represents an individual item within a `Collection`.
 *
 * **Key Features:**
 * - Encapsulates data and behavior for a single item.
 * - Supports lazy loading via `_queue_load`.
 * - Provides data validation and sanitization before saving.
 * - Can be filtered by a variety of key-based filters.
 */
export class CollectionItem {
  static version = '0.1.0';
  /**
   * Default properties for an instance of CollectionItem.
   * Override in subclasses to define different defaults.
   * @returns {Object.<string, *>}
   */
  static get defaults() {
    return {
      data: {}
    };
  }

  /**
   * @this {*}
   * @param {CollectionEnv} env - The environment/context.
   * @param {Partial<CollectionItemData>|null} [data=null] - Initial data for the item.
   */
  constructor(env, data = null) {
    /** @type {CollectionEnv} */
    this.env = env;
    env.create_env_getter(this);
    // this.config = this.env?.config;
    this.merge_defaults();

    if (data) deep_merge(this.data, data);
    if (!this.data.class_name) this.data.class_name = this.collection.item_class_name;
  }

  get config() {
    return this.env?.config;
  }

  /**
   * Loads an item from data and initializes it.
   * @param {CollectionEnv} env
   * @param {Partial<CollectionItemData>} data
   * @returns {CollectionItem}
   */
  static load(env, data) {
    const item = new this(env, data);
    item.init();
    return item;
  }

  /**
   * Merge default properties from the entire inheritance chain.
   * @private
   * @this {CollectionItemThis}
   */
  merge_defaults() {
    let current_class = this.constructor;
    while (current_class) {
      for (let key in current_class.defaults) {
        const default_val = current_class.defaults[key];
        if (typeof default_val === 'object') {
          this[key] = { ...default_val, ...this[key] };
        } else {
          this[key] = (this[key] === undefined) ? default_val : this[key];
        }
      }
      current_class = Object.getPrototypeOf(current_class);
    }
  }

  /**
   * Generates or retrieves a unique key for the item.
   * Key syntax supports:
   * - `[i]` for sequences
   * - `/` for super-sources (groups, directories, clusters)
   * - `#` for sub-sources (blocks)
   * @this {CollectionItemThis}
   * @returns {string} The unique key
   */
  get_key() {
    return create_uid(this.data);
  }

  /**
   * Updates the item data and returns true if changed.
   * @this {CollectionItemThis}
   * @param {Partial<CollectionItemData>} data
   * @returns {boolean} True if data changed.
   */
  update_data(data) {
    const sanitized_data = this.sanitize_data(data);
    const current_data = { ...this.data };
    deep_merge(current_data, sanitized_data);
    const changed = !deep_equal(this.data, current_data);
    if (!changed) return false;
    this.data = current_data;
    return true;
  }

  /**
   * Sanitizes data for saving. Ensures no circular references.
   * @this {CollectionItemThis}
   * @param {*} data
   * @returns {*} Sanitized data.
   */
  sanitize_data(data) {
    if (data instanceof CollectionItem) return data.ref;
    if (Array.isArray(data)) return data.map(val => this.sanitize_data(val));
    if (typeof data === 'object' && data !== null) {
      return Object.keys(data).reduce((acc, key) => {
        acc[key] = this.sanitize_data(data[key]);
        return acc;
      }, {});
    }
    return data;
  }

  /**
   * Initializes the item. Override as needed.
   * @param {Partial<CollectionItemData>} [input_data] - Additional data that might be provided on creation.
   * @returns {*}
   */
  init(input_data) { /* NO-OP by default */ }

  /**
   * Queues this item for saving.
   * @this {CollectionItemThis}
   */
  queue_save() { this._queue_save = true; }

  /**
   * Saves this item using its data adapter.
   * @this {CollectionItemThis}
   * @returns {Promise<void>}
   */
  async save() {
    try {
      await this.data_adapter.save_item(this);
      this.init();
    } catch (err) {
      this._queue_save = true;
      console.error(err, err.stack);
    }
  }

  /**
   * Queues this item for loading.
   * @this {CollectionItemThis}
   */
  queue_load() { this._queue_load = true; }

  /**
   * Loads this item using its data adapter.
   * @this {CollectionItemThis}
   * @returns {Promise<void>}
   */
  async load() {
    try {
      await this.data_adapter.load_item(this);
      this.init();
    } catch (err) {
      this._load_error = err;
      this.on_load_error(err);
    }
  }

  /**
   * Handles load errors by re-queuing for load.
   * Override if needed.
   * @this {CollectionItemThis}
   * @param {Error} err
   */
  on_load_error(err) {
    this.queue_load();
  }

  /**
   * Validates the item before saving. Checks for presence and validity of key.
   * @deprecated should be better handled 2025-12-17 (wrong scope?)
   * @this {CollectionItemThis}
   * @returns {boolean}
   */
  validate_save() {
    if (!this.key) return false;
    if (this.key.trim() === '') return false;
    if (this.key === 'undefined') return false;
    return true;
  }

  /**
   * Marks this item as deleted. This does not immediately remove it from memory,
   * but queues a save that will result in the item being removed from persistent storage.
   * @this {CollectionItemThis}
   */
  delete() {
    this.deleted = true;
    this.queue_save();
  }

  /**
   * Filters items in the collection based on provided options.
   * functional filter (returns true or false) for filtering items in collection; called by collection class
   * @this {CollectionItemThis}
   * @param {CollectionFilterOptions} filter_opts - Filtering options.
   * @returns {boolean} True if the item passes the filter, false otherwise.
   */
  filter(filter_opts = {}) {
    const {
      exclude_key,
      exclude_keys = exclude_key ? [exclude_key] : [],
      exclude_key_starts_with,
      exclude_key_starts_with_any,
      exclude_key_includes,
      exclude_key_includes_any,
      exclude_key_ends_with,
      exclude_key_ends_with_any,
      key_ends_with,
      key_starts_with,
      key_starts_with_any,
      key_includes,
      key_includes_any,
    } = filter_opts;

    // Exclude keys that are in the exclude_keys array
    if (exclude_keys?.includes(this.key)) return false;

    // Exclude keys that start with a specific string
    if (exclude_key_starts_with && this.key.startsWith(exclude_key_starts_with)) return false;

    // Exclude keys that start with any of the provided prefixes
    if (exclude_key_starts_with_any && exclude_key_starts_with_any.some((prefix) => this.key.startsWith(prefix))) return false;

    // Exclude keys that include a specific string
    if (exclude_key_includes && this.key.includes(exclude_key_includes)) return false;

    // Exclude keys that include any of the provided strings
    if (exclude_key_includes_any && exclude_key_includes_any.some((include) => this.key.includes(include))) return false;

    // Exclude keys that end with a specific string
    if (exclude_key_ends_with && this.key.endsWith(exclude_key_ends_with)) return false;

    // Exclude keys that end with any of the provided suffixes
    if (exclude_key_ends_with_any && exclude_key_ends_with_any.some((suffix) => this.key.endsWith(suffix))) return false;

    // Include only keys that end with a specific string
    if (key_ends_with && !this.key.endsWith(key_ends_with)) return false;

    // Include only keys that start with a specific string
    if (key_starts_with && !this.key.startsWith(key_starts_with)) return false;

    // Include only keys that start with any of the provided prefixes
    if (key_starts_with_any && !key_starts_with_any.some((prefix) => this.key.startsWith(prefix))) return false;

    // Include only keys that include a specific string
    if (key_includes && !this.key.includes(key_includes)) return false;

    // key_includes_any
    if (key_includes_any && !key_includes_any.some((include) => this.key.includes(include))) return false;

    // OVERRIDE FILTER LOGIC here: pattern: if(opts.pattern && !this.data[opts.pattern.matcher]) return false;

    // If all conditions pass, return true
    return true;
  }

  /**
   * @this {CollectionItemThis}
   * @param {Object.<string, *>} [params={}]
   * @returns {CollectionScoreResult|CollectionScoreResult[]|null}
   */
  filter_and_score(params={}) {
    if(this.filter(params.filter) === false) return null;
    return this.score(params);
  }
  /**
   * @this {CollectionItemThis}
   * @param {Object.<string, *>} [params={}]
   * @returns {CollectionScoreResult}
   */
  score(params={}) {
    const score_action = this.actions[params.score_algo_key];
    if(typeof score_action !== 'function') throw new Error(`Missing score action: ${params.score_algo_key}`);
    return {
      ...(score_action(params) || {}),
      item: this,
    };
  }


  /**
   * @this {CollectionItemThis}
   * @returns {Object}
   */
  get actions() {
    return get_scoped_actions(this);
  }

  /** @this {CollectionItemThis} */
  get action_sources() {
    const env = this.env;
    const config = env.config;
    const key = this.item_type_key;
    return [
      config.actions, // main actions scope for actions/ exports
      env.opts?.items?.[key]?.actions ?? config.items?.[key]?.actions,
    ];
  }

  /**
   * Derives the collection key from the class name.
   * @returns {string}
   */
  static get collection_key() {
    let name = this.name;
    if (name.match(/\d$/)) name = name.slice(0, -1);
    return collection_instance_name_from(name);
  }

  /**
   * @returns {string} The collection key for this item.
   */
  get collection_key() {
    let name = this.constructor.name;
    if (name.match(/\d$/)) name = name.slice(0, -1);
    return collection_instance_name_from(name);
  }

  /**
   * Retrieves the parent collection from the environment.
   * @this {CollectionItemThis}
   * @returns {Collection}
   */
  get collection() {
    return this.env[this.collection_key];
  }

  /**
   * @this {CollectionItemThis}
   * @returns {string} The item's key.
   */
  get key() {
    return this.data?.key || this.get_key();
  }

  /**
   * @returns {string}
   */
  get item_type_key() {
    let name = this.constructor.name;
    if (name.match(/\d$/)) name = name.slice(0, -1);
    return camel_case_to_snake_case(name);
  }


  /**
   * Emits an event with item metadata.
   *
   * @this {CollectionItemThis}
   * @param {string} event_key
   * @param {CollectionEventPayload & Object.<string, *>} [payload={}]
   * @returns {void}
   */
  emit_event(event_key, payload = {}) {
    this.env.events?.emit(event_key, { collection_key: this.collection_key, item_key: this.key, ...payload });
  }
  /**
   * @this {CollectionItemThis}
   * @param {string} event_key
   * @param {CollectionEventPayload & Object.<string, *>} [payload={}]
   * @returns {void}
   */
  emit_info_event(event_key, payload = {}) {
    this.emit_event(event_key, { level: 'info', ...payload });
  }
  /**
   * @this {CollectionItemThis}
   * @param {string} event_key
   * @param {CollectionEventPayload & Object.<string, *>} [payload={}]
   * @returns {void}
   */
  emit_warning_event(event_key, payload = {}) {
    this.emit_event(event_key, { level: 'warning', ...payload });
  }
  /**
   * @this {CollectionItemThis}
   * @param {string} event_key
   * @param {CollectionEventPayload & Object.<string, *>} [payload={}]
   * @returns {void}
   */
  emit_error_event(event_key, payload = {}) {
    this.emit_event(event_key, { level: 'error', ...payload });
  }
  /**
   * @this {CollectionItemThis}
   * @param {string} event_key
   * @param {CollectionEventCallback} callback
   * @returns {*}
   */
  on_event(event_key, callback) {
    return this.env.events?.on(event_key, (payload) => {
      if (payload?.item_key && payload.item_key !== this.key) return;
      callback(payload);
    });
  }
  /**
   * @this {CollectionItemThis}
   * @param {string} event_key
   * @param {CollectionEventCallback} callback
   * @returns {*}
   */
  once_event(event_key, callback) {
    return this.env.events?.once(event_key, (payload) => {
      if (payload?.item_key && payload.item_key !== this.key) return;
      callback(payload);
    });
  }

  /**
   * @this {CollectionItemThis}
   * @returns {*} The data adapter for this item's collection.
   */
  get data_adapter() {
    return this.collection.data_adapter; 
  }

  /**
   * @this {CollectionItemThis}
   * @returns {Object} The filesystem adapter.
   */
  get data_fs() { 
    return this.collection.data_fs; 
  }

  /**
   * Access to collection-level settings.
   * @this {CollectionItemThis}
   * @returns {Object}
   */
  get settings() {
    const { settings, smart_settings } = this.env;
    const key = this.collection_key;
    if (!settings[key]) {
      if (smart_settings?.apply_defaults) smart_settings.apply_defaults({}, key);
      else settings[key] = {};
    }
    return settings[key];
  }

  /**
   * @this {CollectionItemThis}
   * @param {Object.<string, *>} settings
   */
  set settings(settings) {
    this.env.settings[this.collection_key] = settings;
    this.env.smart_settings.save();
  }

  /**
   * A simple reference object for this item.
   * @deprecated 2025-11-11 lacks adoption
   * @this {CollectionItemThis}
   * @returns {CollectionItemRef}
   */
  get ref() {
    return { collection_key: this.collection_key, key: this.key };
  }

  /**
   * @deprecated use env.smart_components~~env.smart_view~~ instead
   * @this {CollectionItemThis}
   */
  get smart_view() {
    if (!this._smart_view) this._smart_view = this.env.init_module('smart_view');
    return this._smart_view;
  }

  /**
   * Retrieves the display name of the collection item.
   * @readonly
   * @deprecated Use `get_item_display_name(key, show_full_path)` instead (keep UI logic out of collections).
   * @this {CollectionItemThis}
   * @returns {string} The display name.
   */
  get name() {
    return get_item_display_name(
      this.key,
      this.env.settings.smart_view_filter?.show_full_path
    );
  }
}
