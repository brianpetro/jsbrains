# Smart Environment

## Overview
Smart Environment orchestrates runtime configuration and coordinates Smart modules, providing a single context for collections, adapters, and settings.

## Quick Start

```js
import { SmartEnv } from 'smart-environment';
import { SmartFs } from 'smart-file-system/smart_fs.js';
import { NodeFsSmartFsAdapter } from 'smart-file-system/adapters/node_fs.js';

const main = {};
const env = await SmartEnv.create(main, {
  env_path: '/data',
  modules: {
    smart_fs: { class: SmartFs, adapter: NodeFsSmartFsAdapter },
  },
  collections: {},
});
await env.load();
```

## Key APIs

- `SmartEnv.create(main, opts)` binds one application to a fresh instance. It schedules no I/O.
- `env.load()` starts loading. Concurrent calls share one promise through required initialization.
- `env.invalidate_config()` marks a changed input for rebuilding on the next config read.

Keep the returned instance to share an environment. Each application and its scopes resolve their own `env`. Standalone callers migrating from the global singleton should replace static waits and delayed startup with `await env.load()`.

### Key Components of `smart_env_config`

- **`env_path`**: The base path for the environment, important for file system operations.
- **`collections`**: Defines the data collections managed by the environment.
  - Each collection should have:
    - **`class`**: The constructor function or class for the collection.
    - **`data_adapter`**: Adapter for handling data persistence.
    - **`item_type`**: Definitions of item classes within the collection.
- **`modules`**: Specifies additional functionalities or services.
  - Each module should have:
    - **`class`**: The constructor function or class for the module.
    - **`adapter`**: Adapter specific to the module's operation.
- **`default_settings`**: Default configuration settings that can be overridden by user preferences.
- **`components`**: UI components for rendering settings, views, and other interactive elements.

```js
export const smart_env_config = {
	
	// Base path for the environment
	env_path: '',
	
	// Collections to initialize
	collections: {
		smart_sources: {
			class: SmartSources,
			data_adapter: SmartCollectionMultiFileDataAdapter,
			// Collection-specific options...
		},
		// Other collections...
	},

	// Module configurations
	modules: {
		smart_fs: {
			class: SmartFs,
			adapter: SmartFsAdapter,
		},
		smart_view: {
			class: SmartView,
			adapter: ViewAdapter,
		},
		// Other modules...
	},

	// Default settings
	default_settings: {
		smart_sources: {
			file_exclusions: 'Untitled',
			folder_exclusions: 'smart-chats',
			excluded_headings: '',
		},
		// Other default settings...
	}
};
```

## Independent environments

```js
const first = await SmartEnv.create({}, first_config);
const second = await SmartEnv.create({}, second_config);
await Promise.all([first.load(), second.load()]);
```

## Architecture
```mermaid
flowchart TD
	Main[Application] --> Env[SmartEnv]
	Env --> Modules[Modules]
	Env --> Collections[Collections]
	Env --> Settings[Settings]
```

## Further Reading
- [Spec](./spec.md)
- [Tests](./integration.test.js)
