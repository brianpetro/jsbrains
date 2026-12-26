# smart-environment Specification

Exports from `index.js`:

| Export | Description |
| --- | --- |
| `SmartEnv` | Instance managing configuration, collections and modules for one application. |

## Key Methods

| Method | Notes |
| --- | --- |
| `static create(main, opts)` | Returns a new environment in the init state and binds main.env. |
| `create_env_getter(scope)` | Binds a scope to this instance. |
| `load()` | Starts loading and returns the same promise for subsequent calls. |
| `build_config()` | Builds a fresh configuration from the current input. Hosts can override this method. |
| `invalidate_config()` | Marks the snapshot for rebuilding on demand. |
| `init_collections(config)` | Instantiates collection classes. |
| `load_collections(collections)` | Processes load queues for collections. |
| `render_component(key, scope, opts)` | Renders a UI component via SmartView. |

### Component rendering

Both `env.render_component(key, scope, opts)` and `env.smart_components.render_component(key, scope, opts)` return a Promise. The latter can be passed as a callback. Rendering is available before collection initialization. Callers still wait for any data a component needs.

Export a named `render(scope, opts = {})`. The loader emits a flat record with the renderer and its display and settings metadata. Components normally inherit the builder version. When an override needs an explicit version, export one stable `version` string such as `'1.2.5'` on the module. Existing config merge rules select the implementation. Legacy numeric versions and function shorthand remain supported.

Each call looks up the requested component in `env.config.components`. Try the literal scope key, the corresponding dotted path, the flat key and finally the explicit `global` namespace. A literal scope can override just one component. Missing keys reject. The selected renderer receives the environment's shared SmartView as `this` and owns its own post-processing. The caller mounts the result.

Standalone `invalidate_config()` clears the config and cached SmartView. The next render uses the updated module. Obsidian allows the same refresh before registration closes. It then retains the complete session configuration, including renderers, modules and action definitions. A plugin can unload and remove its aliases and native controls. Consumers that need a running plugin must check its current registration. Rendering requires no collection, storage or migration.

## Data Flow

### Standalone ownership and loading

A standalone environment has one `env.main` and one configuration input.
Construction never schedules a load or accesses a global registry. A second
`create` call creates an independent instance. Share the return value to share
state. Compose multiple inputs before calling `create` or supply a host builder.

Call `await env.load()` explicitly. The shared promise covers `run_load()` and
`after_load()`. A successful load resolves with the instance in the loaded state.
A failure sets `load_error` and rejects with the original error. Subsequent calls
observe that rejection. Use a new instance for a fresh attempt.

Hosts own startup triggers, runtime replacement and cross-instance waiting.
Standalone code needs no static wait, global property or startup delay.

### Configuration snapshots

The first `env.config` read clones and normalizes the input. Only a successful
build publishes the snapshot and its unique `config_revision`. A failed read
can be retried. First access to `env.events` chooses the event adapter once.

After editing inputs or class versions in place, call `env.invalidate_config()` once. Warm reads do not
scan versions. Collection and item Action proxies refresh on the next access.
Explicit overrides survive. Captured proxies and bound functions retain
their previous sources. Read `scope.actions` again for current behavior.

### data_spec.md

Location: at the root of the smart-environment folder.

This file describes how `SmartEnv` stores and manages its configuration data (`this.opts`, `main_env_opts`, selection of environment-level options), and any domain-specific rules about that data.



#### Purpose

- Capture the shape and usage of `SmartEnv`-related data structures (e.g., `env.opts`, `main_env_opts`, merges).
- Clarify domain-specific constraints or side effects not fully covered by JSDoc.



#### Overview of Data Flow

1. `main_env_opts`
		
		- Supplied to `SmartEnv.create(main, main_env_opts)` as a single input.
		- A typical shape includes:
				
				```js
				{
					env_path: "/path/to/env",
					collections: {
						// ...
					},
					// ...
				}
				```
				
2. `this.opts`
		
		- `this.opts` is a compatibility alias for the published `this.config`.
		- Invalidating the configuration leaves existing collection data in memory.
3. Scope references

		- Scopes created by a standalone instance keep that instance through their `env` getters.
4. Settings Data (`smart_env.json`)
		
		- Stored in `<env_path>/.smart-env/smart_env.json`.
		- `load_settings` merges from file into in-memory defaults, so final `settings` is effectively:
				
				```
				final_settings = deep_merge(
					default_settings, 
					data_from_file, 
					opts.smart_env_settings
				);
				```
				
		- `save_settings` writes the final object as JSON.



#### Domain-Specific Constraints

- Access the current application through `env.main`.
- Directory Paths:
		- `env_path` can be absolute or relative.
		- `env_data_dir` is always `.smart-env` relative to `env_path`.


