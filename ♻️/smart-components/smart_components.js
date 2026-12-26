import { Collection } from 'smart-collections/collection.js';
import ajson_single_file_data_adapter from 'smart-collections/adapters/ajson_single_file.js';
import { SmartComponent } from './smart_component.js';
import { SmartViewComponentAdapter } from './adapters/smart_view_component_adapter.js';

function flatten_components_config(config, path = [], acc = []) {
  if (!config || typeof config !== 'object') return acc;
  Object.entries(config).forEach(([key, value]) => {
    const next_path = [...path, key];
    if (!value) return;
    if (typeof value === 'function' || typeof value?.render === 'function') {
      acc.push({ properties: next_path, module: value });
      return;
    }
    if (typeof value === 'object') {
      flatten_components_config(value, next_path, acc);
    }
  });
  return acc;
}
/**
 * @class SmartComponents
 * @extends Collection
 */
export class SmartComponents extends Collection {
  static version = '1.1.0';
  static key = 'smart_components';
  static collection_key = 'smart_components';
  collection_key = 'smart_components';

  async init() {
    await this.load_components_from_config();
  }

  get component_adapters() {
    if (Array.isArray(this.opts?.component_adapters)) {
      return this.opts.component_adapters;
    }
    if (this.opts?.component_adapters && typeof this.opts.component_adapters === 'object') {
      return Object.values(this.opts.component_adapters);
    }
    return this.constructor.default_component_adapters || [];
  }

  /**
   * @private
   * @returns {Promise<void>}
   */
  async load_components_from_config() {
    const records = flatten_components_config(this.env.config?.components || {});
    for (const record of records) {
      await this.register_component(record.properties, record.module);
    }
  }

  /**
   * @private
   * @param {string[]} component_properties
   * @param {Object|Function} component_module
   * @returns {Promise<import('./smart_component.js').SmartComponent|null>}
   */
  async register_component(component_properties, component_module) {
    for (const AdapterClass of this.component_adapters) {
      const item = await AdapterClass.register_component(this, component_properties, component_module);
      if (item) {
        // The resolved config owns this component; retain old metadata without rendering stale registrations.
        for (const previous of this.filter((entry) => entry !== item
          && entry.scope_key === item.scope_key && entry.component_key === item.component_key)) {
          delete previous._component_adapter;
          delete previous._component_module;
        }
        return item;
      }
    }
    return null;
  }

  async render_component(component_key, scope, opts = {}) {
    const components = this
      .filter((item) => {
        if (!item.component_adapter || item.deleted) return false;
        if( item.key.startsWith(component_key + '#') ) return true;
        return item.component_key === component_key;
      })
      // Prefer the matching scope, then the active global fallback.
      .sort((a, b) => {
        const a_scope_match = a.scope_key === scope.key ? 2 : a.scope_key === 'global' ? 1 : 0;
        const b_scope_match = b.scope_key === scope.key ? 2 : b.scope_key === 'global' ? 1 : 0;
        return b_scope_match - a_scope_match;
      })
    ;
    // console.log('matching components for', component_key, 'in scope', scope.key, components);
    if (components.length === 0) {
      throw new Error(`SmartComponents: no component found for key ${component_key}`);
    }
    const selected_component = components[0];
    return await selected_component.render(scope, opts);
  }
}

export default {
  class: SmartComponents,
  item_type: SmartComponent,
  data_adapter: ajson_single_file_data_adapter,
  component_adapters: {
    SmartViewComponentAdapter,
  },
};
