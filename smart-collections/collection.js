// @ts-check

import { deep_merge } from 'smart-utils/deep_merge.js';
import { compare_versions } from 'smart-utils/compare_versions.js';
import { get_scoped_actions } from './utils/create_actions_proxy.js';

/** @typedef {import('./item.js').CollectionItem} CollectionItem */
/** @typedef {import('./adapters/_adapter.js').CollectionDataAdapter} CollectionDataAdapter */
/** @typedef {import('smart-types').CollectionEnv} CollectionEnv */
/** @typedef {import('smart-types').CollectionItemData} CollectionItemData */
/** @typedef {import('smart-types').CollectionFilterOptions} CollectionFilterOptions */
/** @typedef {import('smart-types').CollectionOptions} CollectionOptions */
/** @typedef {import('smart-types').CollectionQueueOptions} CollectionQueueOptions */
/** @typedef {import('smart-types').CollectionEventPayload} CollectionEventPayload */
/** @typedef {import('smart-types').CollectionEventCallback} CollectionEventCallback */
/** @typedef {import('smart-types').FileSystem} FileSystem */
/** @typedef {import('smart-types').SettingsConfig} SettingsConfig */
/** @typedef {CollectionItem & Object.<string, *> & {env: CollectionEnv, data: CollectionItemData, key: string}} CollectionItemInstance */
/** @typedef {CollectionFilterOptions|((item: CollectionItemInstance) => boolean)} CollectionFilterInput */
/** @typedef {new (env: CollectionEnv, data?: Partial<CollectionItemData>|null) => CollectionItemInstance} CollectionItemConstructor */
/** @typedef {CollectionDataAdapter & {process_save_queue: (opts?: CollectionQueueOptions) => Promise<void>}} CollectionDataAdapterInstance */
/** @typedef {new (collection: CollectionThis) => CollectionDataAdapterInstance} CollectionDataAdapterConstructor */
/** @typedef {Collection & Object.<string, *> & {env: CollectionEnv, opts: CollectionOptions, items: Object.<string, CollectionItemInstance>, collection_key: string, data_adapter: CollectionDataAdapterInstance, item_type: CollectionItemConstructor, constructor: typeof Collection & {key?: string}}} CollectionThis */

const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;

const QUEUE_SAVE_DEBOUNCE_MS = 750;

/**
 * @class Collection
 *
 * The `Collection` class represents a group of `CollectionItem` instances. It provides:
 * - CRUD operations (create, update, delete) for items
 * - Filtering and listing items
 * - Loading and saving items via a data adapter
 * - Rendering collection-level settings
 *
 * **Key Features:**
 * - Maintains items in a flat key-to-instance structure for performance
 * - Batch and queue processing for load/save operations
 * - Data-driven configuration from environment
 * - Supports filtering by various item key patterns
 * - Supports rendering settings and using components pattern for UI
 */
export class Collection {
  /** @type {string|number} */
  static version = 0.001;
  /**
   * Constructs a new Collection instance.
   *
   * @this {*}
   * @param {CollectionEnv} env - The environment context containing configurations and adapters.
   * @param {CollectionOptions} [opts={}] - Optional configuration.
   */
  constructor(env, opts = {}) {
    // this.env = env;
    env.create_env_getter(this);
    this.opts = opts;
    if (opts.collection_key) this.collection_key = opts.collection_key;
    this.env[this.collection_key] = this;
    this.config = this.env.config;
    // init_collections shallow-copies the original Action source into opts.
    this._inherited_actions = this.config?.collections?.[this.collection_key]?.actions;
    this.items = {};
    this.loaded = null;
    this._loading = false;
    this.load_time_ms = null;
    this.settings_container = null;
  }

  /**
   * Initializes a new collection in the environment. Override in subclass if needed.
   *
   * @param {CollectionEnv} env
   * @param {CollectionOptions} [opts={}]
   * @returns {Promise<void>}
   */
  static async init(env, opts = {}) {
    env[this.collection_key] = new this(env, opts);
    await env[this.collection_key].init();
    env.collections[this.collection_key] = 'init';
  }

  /**
   * The unique collection key derived from the class name.
   * @returns {string}
   */
  static get collection_key() {
    let name = this.name;
    // if ends with number, remove it
    if (name.match(/\d$/)) name = name.slice(0, -1);
    return name.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
  }

  /**
   * Instance-level init. Override in subclasses if necessary.
   * @returns {Promise<void>}
   */
  async init() {}

  /**
   * Creates or updates an item in the collection.
   * - If `data` includes a key that matches an existing item, that item is updated.
   * - Otherwise, a new item is created.
   * After updating or creating, the item is validated. If validation fails, the item is logged and returned without being saved.
   * If validation succeeds for a new item, it is added to the collection and marked for saving.
   *
   * If the item’s `init()` method is async, a promise is returned that resolves once init completes.
   * 
   * NOTE: wrapping in try/catch seems to fail to catch errors thrown in async init functions when awaiting create_or_update
   *
   * @this {CollectionThis}
   * @param {Partial<CollectionItemData>} [data={}] - Data for creating/updating an item.
   * @returns {Promise<CollectionItemInstance>|CollectionItemInstance} The created or updated item. May return a promise if `init()` is async.
   */

  create_or_update(data = {}) {
    // Attempt to find an existing item based on the provided data
    const existing_item = this.find_by(data);

    // If no existing item, create a new one
    const item = existing_item ? existing_item : new this.item_type(this.env);

    // If a new item is being created, we need to save it by default
    item._queue_save = !existing_item;

    // Update the item's data and note if it changed
    const data_changed = item.update_data(data);

    // If this is a new item, validate it before adding to the collection
    if (!existing_item && !item.validate_save()) {
      // console.warn("Invalid item, skipping adding to collection:", item);
      return item;
    }

    // If new item is valid, add it to the collection
    if (!existing_item) {
      this.set(item);
    }

    // If existing item data didn't change, no need to re-save or re-init
    if (existing_item && !data_changed) return existing_item;

    // If initialization is asynchronous, return a promise that resolves after init
    if (item.init instanceof AsyncFunction) {
      return new Promise((resolve) => {
        item.init(data).then(() => resolve(item));
      });
    }

    // For synchronous init, just run init and return the item
    item.init(data);
    return item;
  }

  /**
   * Finds an item by partial data match (first checks key). If `data.key` provided,
   * returns the item with that key; otherwise attempts a match by merging data.
   *
   * @this {CollectionThis}
   * @param {Partial<CollectionItemData>} data - Data to match against.
   * @returns {CollectionItemInstance|null|undefined}
   */
  find_by(data) {
    if (data.key) return this.get(data.key);
    const temp = new this.item_type(this.env);
    const temp_data = JSON.parse(JSON.stringify(data, temp.sanitize_data(data)));
    deep_merge(temp.data, temp_data);
    return temp.key ? this.get(temp.key) : null;
  }

  /**
   * Filters items based on provided filter options or a custom function.
   *
   * @this {CollectionThis}
   * @param {*} [filter_opts={}] - Filter options or a predicate function.
   * @returns {CollectionItemInstance[]} Array of filtered items.
   */
  filter(filter_opts = {}) {
    if (typeof filter_opts === 'function') {
      return Object.values(this.items).filter(filter_opts);
    }

    const results = [];
    const { first_n } = filter_opts;

    for (const item of Object.values(this.items)) {
      if (first_n && results.length >= first_n) break;
      if (item.filter(filter_opts)) results.push(item);
    }
    return results;
  }

  /**
   * Alias for `filter()`
   * @this {CollectionThis}
   * @param {*} filter_opts
   * @returns {CollectionItemInstance[]}
   */
  list(filter_opts) { return this.filter(filter_opts); }

  /**
   * Retrieves an item by key.
   * @this {CollectionThis}
   * @param {string} key
   * @returns {CollectionItemInstance|undefined}
   */
  get(key) { return this.items[key]; }

  /**
   * Retrieves multiple items by an array of keys.
   * @this {CollectionThis}
   * @param {string[]} keys
   * @returns {Array<*>}
   */
  get_many(keys = []) {
    if (!Array.isArray(keys)) {
      console.error("get_many called with non-array keys:", keys);
      return [];
    }
    return keys.map((key) => this.get(key)).filter(Boolean);
  }

  /**
   * Retrieves a random item from the collection, optionally filtered by options.
   * @this {CollectionThis}
   * @param {*} [opts]
   * @returns {CollectionItemInstance|undefined}
   */
  get_rand(opts = null) {
    if (opts) {
      const filtered = this.filter(opts);
      return filtered[Math.floor(Math.random() * filtered.length)];
    }
    const keys = this.keys;
    return this.items[keys[Math.floor(Math.random() * keys.length)]];
  }

  /**
   * Adds or updates an item in the collection.
   * @this {CollectionThis}
   * @param {CollectionItemInstance} item
   */
  set(item) {
    if (!item.key) throw new Error("Item must have a key property");
    this.items[item.key] = item;
  }

  /**
   * Updates multiple items by their keys.
   * @this {CollectionThis}
   * @param {string[]} keys
   * @param {Partial<CollectionItemData>} data
   */
  update_many(keys = [], data = {}) {
    this.get_many(keys).forEach((item) => item.update_data(data));
  }

  /**
   * Clears all items from the collection.
   * @this {CollectionThis}
   */
  clear() {
    this.items = {};
  }

  /**
   * @this {CollectionThis}
   * @returns {string} The collection key, can be overridden by opts.collection_key
   */
  get collection_key() {
    return this._collection_key ? this._collection_key : this.constructor.collection_key;
  }
  set collection_key(key) { this._collection_key = key; }


  /**
   * Lazily initializes and returns the data adapter instance for this collection.
   * @this {CollectionThis}
   * @returns {CollectionDataAdapterInstance} The data adapter instance.
   */
  get data_adapter() {
    if (!this._data_adapter) {
      const AdapterClass = this.get_adapter_class('data');
      this._data_adapter = new AdapterClass(this);
    }
    return this._data_adapter;
  }

  /**
   * @private
   * @this {CollectionThis}
   * @param {string} type
   * @returns {*}
   */
  get_adapter_class(type) {
    const config = this.env.opts.collections?.[this.collection_key];
    const adapter_key = type + '_adapter';
    const adapter_module = config?.[adapter_key]
      ?? this.env.opts.collections?.smart_collections?.[adapter_key]
    ;
    if(typeof adapter_module === 'function') return adapter_module; // backward compatibility
    if(typeof adapter_module?.collection === 'function') return adapter_module.collection;
    throw new Error(`No '${type}' adapter class found for ${this.collection_key} or smart_collections`);
  }

  /**
   * Data directory strategy for this collection. Defaults to 'multi'.
   * @deprecated should be handled in adapters (2025-12-09)
   * @this {CollectionThis}
   * @returns {string}
   */
  get data_dir() { return this.collection_key; }

  /**
   * File system adapter from the environment.
   * @this {CollectionThis}
   * @returns {FileSystem}
   */
  get data_fs() { return this.env.data_fs; }

  /**
   * Derives the corresponding item class name based on this collection's class name.
   * @returns {string}
   */
  get item_class_name() {
    let name = this.constructor.name;
    // if ends with number, remove it
    if (name.match(/\d$/)) name = name.slice(0, -1);
    if (name.endsWith('ies')) return name.slice(0, -3) + 'y'; 
    else if (name.endsWith('s')) return name.slice(0, -1);
    return name + "Item";
  }

  /**
   * Derives a readable item name from the item class name.
   * @this {CollectionThis}
   * @returns {string}
   */
  get item_name() {
    return this.item_class_name.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
  }

  /**
   * Retrieves the item type (constructor) from the environment.
   * @deprecated replace with item_class with strict adherence to conventions (2025-10-28)
   * @this {CollectionThis}
   * @returns {CollectionItemConstructor} Item constructor.
   */
  get item_type() {
    if(!this._item_type) this._item_type = this.resolve_item_type();
    return this._item_type;
  }
  // TEMP resolver (2025-11-03): until better handled on merging configs at obsidian-smart-env startup
  /**
   * @private
   * @this {CollectionThis}
   * @returns {*}
   */
  resolve_item_type() {
    const available = [
      this.env.config?.items?.[this.item_name],
      this.opts.item_type, // Is this necessary? (2026-04-11 needs review - ideally should be able to rely on env.config for this)
    ].filter(Boolean).sort((a,b) => {
      // Highest version first; explicit record metadata matches environment selection.
      const a_version = a.version !== undefined ? a.version : a?.class?.version;
      const b_version = b.version !== undefined ? b.version : b?.class?.version;
      return compare_versions(b_version, a_version);
    });
    if(available.length === 0) {
      throw new Error(`No item_type found for collection '${this.collection_key}' with item_name '${this.item_name}' or class_name '${this.item_class_name}'`);
    }
    return available[0].class || available[0];
  }

  /**
   * Returns an array of all keys in the collection.
   * @this {CollectionThis}
   * @returns {string[]}
   */
  get keys() { return Object.keys(this.items); }

  /**
   * @deprecated use data_adapter instead (2024-09-14)
   * @this {CollectionThis}
   */
  get adapter() { return this.data_adapter; }


  /**
   * @method process_save_queue
   * @description 
   * Saves items flagged for saving (_queue_save) back to AJSON or SQLite. This ensures persistent storage 
   * of any updates made since last load/import. This method also writes changes to disk (AJSON files or DB).
   * @this {CollectionThis}
   * @param {CollectionQueueOptions} [opts={}]
   * @returns {Promise<void>}
   */
  async process_save_queue(opts = {}) {
    if(opts.force) {
      Object.values(this.items).forEach((item) => item._queue_save = true);
    }
    // Just delegate to the adapter
    await this.data_adapter.process_save_queue(opts);
  }
  /**
   * @alias process_save_queue
   * @this {CollectionThis}
   * @param {CollectionQueueOptions} [opts={}]
   * @returns {Promise<void>}
   */
  async save(opts = {}) { await this.process_save_queue(opts); }

  /**
   * @method process_load_queue
   * @description 
   * Loads items that have been flagged for loading (_queue_load). This may involve 
   * reading from AJSON/SQLite or re-importing from markdown if needed. 
   * Called once initial environment is ready and collections are known.
   * @this {CollectionThis}
   * @returns {Promise<void>}
   */
  async process_load_queue() {
    // Just delegate to the adapter
    await this.data_adapter.process_load_queue();
  }

  /**
   * Retrieves processed settings configuration.
   * @this {CollectionThis}
   * @returns {SettingsConfig}
   */
  get settings_config() { return this.process_settings_config({}); }

  /**
   * Processes given settings config, adding prefixes and handling conditionals.
   * @deprecated removing settings_config from collections (2025-11-24)
   *
   * @private
   * @this {CollectionThis}
   * @param {SettingsConfig} _settings_config
   * @param {string} [prefix='']
   * @returns {SettingsConfig}
   */
  process_settings_config(_settings_config, prefix = '') {
    const add_prefix = (key) =>
      prefix && !key.includes(`${prefix}.`) ? `${prefix}.${key}` : key;

    return Object.entries(_settings_config).reduce((acc, [key, val]) => {
      let new_val = { ...val };

      if (new_val.conditional) {
        if (!new_val.conditional(this)) return acc;
        delete new_val.conditional;
      }

      if (new_val.callback) new_val.callback = add_prefix(new_val.callback);
      if (new_val.btn_callback) new_val.btn_callback = add_prefix(new_val.btn_callback);
      if (new_val.options_callback) new_val.options_callback = add_prefix(new_val.options_callback);

      const new_key = add_prefix(this.process_setting_key(key));
      acc[new_key] = new_val;
      return acc;
    }, {});
  }

  /**
   * Processes an individual setting key. Override if needed.
   * @param {string} key
   * @returns {string}
   */
  process_setting_key(key) { return key; }

  /**
   * Default settings for this collection. Override in subclasses as needed.
   * @returns {Object}
   */
  get default_settings() { return {}; }

  /**
   * Current settings for the collection.
   * Initializes with default settings if none exist.
   * @this {CollectionThis}
   * @returns {Object}
   */
  get settings() {
    const { settings, smart_settings } = this.env;
    const key = this.collection_key;
    if (!settings[key]) {
      if (smart_settings?.apply_defaults) smart_settings.apply_defaults(this.default_settings, key);
      else settings[key] = this.default_settings;
    }
    return settings[key];
  }

  /**
   * Unloads collection data from memory.
   * @this {*}
   * @returns {*}
   */
  unload() {
    this.clear();
    this.unloaded = true;
    this.env.collections[this.collection_key] = null;
  }

  /**
   * Emits an event with collection metadata.
   *
   * @this {CollectionThis}
   * @param {string} event_key
   * @param {CollectionEventPayload & Object.<string, *>} [payload={}]
   * @returns {void}
   */
  emit_event(event_key, payload = {}) {
    this.env.events?.emit(event_key, { collection_key: this.collection_key, ...payload });
  }
  /**
   * @this {CollectionThis}
   * @param {string} event_key
   * @param {CollectionEventPayload & Object.<string, *>} [payload={}]
   * @returns {void}
   */
  emit_info_event(event_key, payload = {}) {
    this.emit_event(event_key, { level: 'info', ...payload });
  }
  /**
   * @this {CollectionThis}
   * @param {string} event_key
   * @param {CollectionEventPayload & Object.<string, *>} [payload={}]
   * @returns {void}
   */
  emit_warning_event(event_key, payload = {}) {
    this.emit_event(event_key, { level: 'warning', ...payload });
  }
  /**
   * @this {CollectionThis}
   * @param {string} event_key
   * @param {CollectionEventPayload & Object.<string, *>} [payload={}]
   * @returns {void}
   */
  emit_error_event(event_key, payload = {}) {
    this.emit_event(event_key, { level: 'error', ...payload });
  }
  /**
   * @this {CollectionThis}
   * @param {string} event_key
   * @param {CollectionEventCallback} callback
   * @returns {*}
   */
  on_event(event_key, callback) {
    return this.env.events?.on(event_key, (payload) => {
      if (payload?.collection_key && payload.collection_key !== this.collection_key) return;
      callback(payload);
    });
  }

  /**
   * Lazily binds action functions to the collection instance.
   *
   * @this {CollectionThis}
   * @returns {Object} Bound action functions keyed by name.
   */
  get actions() {
    return get_scoped_actions(this);
  }

  /**
   * Ordered from environment defaults to explicit collection options.
   * @this {CollectionThis}
   */
  get action_sources() {
    if (!this.constructor.key) this.constructor.key = this.collection_key;
    const env = this.env;
    const config = env.config;
    const key = this.collection_key;
    const sources = [config?.actions, config?.collections?.[key]?.actions];
    const opts = env.opts;
    if (opts !== config) sources.push(opts?.collections?.[key]?.actions);
    const local_actions = this.opts?.actions;
    if (local_actions && local_actions !== this._inherited_actions) sources.push(local_actions);
    return sources;
  }

  /**
   * Rebind the latest sources while preserving explicit overrides.
   * @this {CollectionThis}
   * @returns {Object} Rebuilt proxy with latest source snapshot.
   */
  refresh_actions() {
    return get_scoped_actions(this, true);
  }

  // debounce running process save queue
  /**
   * @this {CollectionThis}
   * @returns {void}
   */
  queue_save() {
    if(this._debounce_queue_save) clearTimeout(this._debounce_queue_save);
    this._debounce_queue_save = setTimeout(() => {
      this.process_save_queue();
    }, this.queue_save_debounce_ms || QUEUE_SAVE_DEBOUNCE_MS);
  }

  // BEGIN DEPRECATED
  /**
   * @deprecated use env.smart_components~~env.smart_view~~ instead (2026-02-11)
   * @this {CollectionThis}
   * @returns {Object} smart_view instance
   */
  get smart_view() {
    if(!this._smart_view) this._smart_view = this.env.init_module('smart_view');
    return this._smart_view;
  }

}
