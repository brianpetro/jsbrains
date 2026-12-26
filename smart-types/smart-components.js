/**
 * @typedef {Object} SmartEnvComponentConfig
 * @property {import('./smart-environment.js').SmartEnvCallable} render - Component render function.
 * @property {import('./smart-environment.js').SettingsConfig|((...args: never[]) => import('./smart-environment.js').SettingsConfig)} [settings_config] - Optional component settings schema or resolver.
 * @property {string} [display_name] - Optional display label.
 * @property {string} [description] - Optional description.
 * @property {string} [display_description] - Optional description alias.
 * @property {import('./smart-environment.js').SmartEnvVersion} [version] - Component version.
 */
export const SmartEnvComponentConfig = {};

/**
 * @typedef {Object.<string, SmartEnvComponentConfig|import('./smart-environment.js').SmartEnvCallable>} SmartEnvComponentMap
 * @description Flat component map keyed by snake_case component id.
 */
export const SmartEnvComponentMap = {};

/**
 * Config-backed renderer shared by both SmartEnv rendering entry points.
 *
 * @template [TScope=unknown]
 * @template [TOptions=Object.<string, unknown>]
 * @typedef {Object} SmartComponents
 * @property {(component_key: string, scope: TScope, opts?: TOptions) => Promise<HTMLElement|DocumentFragment>} render_component - Renders the best matching component.
 */
export const SmartComponents = {};

/**
 * @deprecated Legacy persisted metadata, retained for consumers of older bundles.
 * @typedef {Object} SmartComponentData
 * @property {string} [key] - Stable component key including scope, version, and hash.
 * @property {string} [scope_key] - Scope key used to resolve the component.
 * @property {string} [component_key] - Component id within the scope.
 * @property {number|string} [version] - Render function version.
 * @property {string} [hash] - Hash of the render function source.
 */
export const SmartComponentData = {};
