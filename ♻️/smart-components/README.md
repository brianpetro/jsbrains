# Smart Components

Smart Components manages UI component modules discovered in SmartEnv configuration files.

## Component versions

Declare one stable `major.minor.patch` version on the component module:

```js
export const version = '1.2.5';

export function render(scope, opts = {}) {
  // Return the shell; the component owns asynchronous post-processing.
}
```

Smart Environment uses this version to select a component implementation. SmartComponents uses the same value in component metadata and identity, together with the renderer hash. Do not add a separate `render.version` declaration.

The generated component record supplies the authoritative version. Legacy components with a version on the render function, including finite numeric revisions, remain readable. Existing persisted keys are preserved; a version change creates a new identity without rewriting historical metadata. The selected live registration owns rendering for its scope and component key, so old metadata cannot select an inactive implementation.

New declarations use stable version strings. Legacy numeric interpretation and the existing comparison rules remain compatibility behavior; this change does not introduce a full prerelease SemVer parser.
