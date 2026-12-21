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
		
		- Stored in `this.data_fs_path` (defaults to `<env_path>/.smart-env` in many cases).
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
		- `env_data_dir` defaults to `.smart-env`, but the system detects existing `smart_env.json` files to confirm or override.


