import test from 'ava';
import { SmartView } from 'smart-view';
import { SmartEnv } from '../smart_env.js';
import { merge_env_config } from '../utils/merge_env_config.js';

function create_env(components, opts = {}) {
  return SmartEnv.create({}, { components, modules: { smart_view: { class: SmartView } }, ...opts });
}

test('both rendering entry points work before init and preserve the caller inputs', async t => {
  const env = await create_env({
    row: { render(scope, opts) { return { view: this, scope, opts }; } },
  });
  const { render_component } = env.smart_components;
  t.is(env.config_revision, undefined);
  const scope = { key: 'note' };
  const opts = { expanded: true };
  const pending = render_component('row', scope, opts);
  t.true(pending instanceof Promise);
  const row = await pending;
  t.true(row.view instanceof SmartView);
  t.is(row.view, env.smart_view);
  t.is(row.scope, scope);
  t.is(row.opts, opts);
  const direct = await env.render_component('row', 'literal scope');
  t.is(direct.view, row.view);
  t.is(direct.scope, 'literal scope');
  t.deepEqual(direct.opts, {});
  t.is(env.state, 'init');
  t.is(env.settings, undefined);
  t.deepEqual(env.to_json(), {});
});

test('nested renders share the environment view and produce independent results', async t => {
  const env = await create_env({
    list: {
      async render(items) {
        return Promise.all(items.map(item => env.smart_components.render_component('row', item)));
      },
    },
    row: { render(item, opts) { return { item, opts, view: this }; } },
  });
  const [a, b] = await env.render_component('list', ['a', 'b']);
  t.deepEqual([a.item, b.item], ['a', 'b']);
  t.not(a.opts, b.opts);
  t.is(a.view, b.view);
});

test('a captured method follows standalone config changes and stays local to its host', async t => {
  const components = { sample: { version: '1.0.0', render: () => 'first' } };
  const env = await create_env(components);
  const service = env.smart_components;
  const { render_component } = service;
  t.is(await render_component('sample'), 'first');
  const other = await create_env(components);
  t.is(await other.render_component('sample'), 'first');
  t.not(env.smart_view, other.smart_view);
  components.sample.render = () => 'second';
  env.invalidate_config();
  t.is(service, env.smart_components);
  t.is(await render_component('sample'), 'second');
  t.is(await other.render_component('sample'), 'first');
  delete components.sample;
  env.invalidate_config();
  await t.throwsAsync(render_component('sample'), { message: 'SmartComponents: no component found for key sample' });
});

test('version selection stays in configuration and retains the winning metadata', async t => {
  const legacy = Object.assign(() => 'legacy', { display_name: 'Legacy', render: () => 'helper' });
  Object.defineProperty(legacy, 'version', { value: 1 });
  const render = Object.assign(() => 'configured', { version: 99 });
  const current = { render, version: '1.2.3', display_name: 'Sample', settings_config: () => ({}) };
  for (const [first, second] of [[legacy, current], [current, legacy]]) {
    const env = await create_env({ sample: first });
    const other = await create_env({ sample: second });
    merge_env_config(env.config, other.config);
    t.is(env.config.components.sample.version, current.version);
    t.is(env.config.components.sample.display_name, current.display_name);
    t.is(env.config.components.sample.settings_config, current.settings_config);
    t.is(await env.render_component('sample'), 'configured');
  }
  const env = await create_env({ sample: legacy });
  t.is(env.config.components.sample.version, 1);
  t.is(env.config.components.sample.display_name, 'Legacy');
  t.is(env.config.components.sample.render, legacy);
  t.is(await env.render_component('sample'), 'legacy');
});

test('literal scopes precede dotted namespaces, then flat and explicit global records', async t => {
  const env = await create_env({
    row: { render: () => 'flat' },
    global: { row: () => 'global row', extra: () => 'extra' },
    'note.md': { row: () => 'literal' },
    note: { md: { row: () => 'shadowed' }, section: { row: () => 'nested' }, only: () => 'note only' },
  });
  const { render_component } = env.smart_components;
  t.is(await render_component('row', { key: 'note.md' }), 'literal');
  t.is(await render_component('row', { key: 'note.section' }), 'nested');
  t.is(await render_component('row', { key: 'other' }), 'flat');
  t.is(await render_component('extra'), 'extra');
  await t.throwsAsync(render_component('only', { key: 'other' }), { message: /no component found/ });
  await t.throwsAsync(render_component('note_only'), { message: /no component found/ });
});

test('lookup rejects inherited properties, invalid records and metadata helpers', async t => {
  const env = await create_env({
    row: { render: () => 'row', settings_config: () => 'metadata' },
    invalid: { render: 1 },
    unrelated: { class: () => 'class' },
  });
  for (const key of ['constructor', 'toString', 'invalid', 'unrelated', 'settings_config']) {
    await t.throwsAsync(env.render_component(key, { key: 'row' }), {
      message: `SmartComponents: no component found for key ${key}`,
    });
  }
});

test('a scoped error rejects with the original cause without retrying the global renderer', async t => {
  const failure = new Error('renderer failed');
  const env = await create_env({
    row: { render: () => t.fail('unexpected fallback') },
    sync: { row() { throw failure; } },
    async: { async row() { throw failure; } },
  });
  for (const key of ['sync', 'async']) {
    t.is(await t.throwsAsync(env.smart_components.render_component('row', { key })), failure);
  }
});

test('normalized and explicit legacy collections cannot replace the renderer', async t => {
  class Legacy {
    static init() { t.fail('legacy collection initialized'); }
  }
  const record = { class: Legacy, item_type: class SmartComponent {} };
  const collections = {
    smartComponents: record,
    alias: { ...record, collection_key: 'smart_components' },
    other: { class: class extends Legacy { static collection_key = 'smart_components'; } },
  };
  const env = await create_env({ row: () => 'active' }, { collections, items: { smart_component: {} } });
  const service = env.smart_components;
  t.is(env.config.collections.smart_components, undefined);
  t.is(env.config.collections.alias, undefined);
  t.is(env.config.collections.other, undefined);
  t.is(env.config.items.smart_component, undefined);
  t.is(collections.smartComponents, record);
  await env.init_collections({ collections: { ...collections, smart_components: record } });
  t.is(env.smart_components, service);
  t.is(env.collections.smart_components, undefined);
  t.is(await env.render_component('row'), 'active');
});

test('standalone invalidation refreshes the view behind a captured renderer', async t => {
  const modules = { smart_view: { class: SmartView } };
  const components = { row: { render() { return this; } } };
  const env = await create_env(components, { modules });
  const { render_component } = env.smart_components;
  const original = await render_component('row');
  t.is(original, env.smart_view);
  class UpdatedView extends SmartView {
    caption() { return 'updated'; }
  }
  modules.smart_view.class = UpdatedView;
  components.row.render = function () { return this.caption(); };
  env.invalidate_config();
  t.is(await render_component('row'), 'updated');
  t.not(env.smart_view, original);
  t.true(env.smart_view instanceof UpdatedView);
});

test('a literal scope overrides only keys it supplies, including a component named render', async t => {
  const env = await create_env({
    row: () => 'flat',
    'note.md': { title: () => 'literal' },
    note: { md: {
      title: () => 'nested',
      render: { render: () => 'named render' },
      row: { render: () => 'nested row' },
    } },
  });
  const scope = { key: 'note.md' };
  t.is(await env.render_component('title', scope), 'literal');
  t.is(await env.render_component('row', scope), 'nested row');
  t.is(await env.render_component('render', scope), 'named render');
});

test('precomposed shorthand preserves renderer metadata and replacement identity', async t => {
  const row = Object.assign(() => 'first', { display_name: 'Row' });
  Object.defineProperty(row, 'version', { value: 1 });
  const config = merge_env_config({}, { components: { row } });
  const env = await create_env(config.components);
  t.is(await env.render_component('row'), 'first');
  t.is(env.config.components.row.render, row);
  t.is(env.config.components.row.display_name, 'Row');
  t.is(env.config.components.row.version, 1);
  const replacement = Object.assign(() => 'second', { version: 2 });
  merge_env_config(config, { components: { row: replacement } });
  t.is(config.components.row, replacement);
  env.invalidate_config();
  t.is(await env.render_component('row'), 'second');
});
