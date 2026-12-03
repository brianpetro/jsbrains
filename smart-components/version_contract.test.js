import test from 'ava';
import smart_components, { SmartComponents } from './smart_components.js';
import { SmartComponent } from './smart_component.js';
import { SmartViewComponentAdapter } from './adapters/smart_view_component_adapter.js';

function fixture(options = {}) {
  const env = {
    config: { items: {} },
    create_env_getter(target) { Object.defineProperty(target, 'env', { value: this, configurable: true }); },
    init_module() { return {}; },
  };
  const collection = new SmartComponents(env, { ...smart_components, ...options });
  return { env, collection };
}

test('one module version is used for metadata and identity ahead of a legacy renderer version', async (t) => {
  const { collection } = fixture();
  const render = () => 'current';
  render.version = 99;
  const item = await collection.register_component(['sample'], { render, version: '1.2.3' });
  t.is(item.data.version, '1.2.3');
  t.true(item.key.startsWith('sample#1.2.3#'));
  t.is(await collection.render_component('sample', {}), 'current');
});

for (const version of [1, 1.2, '1.2.3']) {
  test(`legacy function version ${JSON.stringify(version)} stays readable`, async (t) => {
    const { collection } = fixture();
    const render = () => 'legacy';
    render.version = version;
    const item = await collection.register_component(['sample'], render);
    t.is(item.data.version, version);
    t.true(item.key.startsWith(`sample#${version}#`));
    t.is(await collection.render_component('sample', {}), 'legacy');
  });
}

for (const version of [0, null, '', '1.2.3#extra', Infinity, NaN, {}]) {
  test(`explicit module version ${String(version)} never falls back to a different renderer revision`, async (t) => {
    const { collection } = fixture();
    const render = () => 'current';
    render.version = '9.9.9';
    const item = await collection.register_component(['sample'], { render, version });
    t.is(item.data.version, 0);
    t.true(item.key.startsWith('sample#0#'));
  });
}

test('missing module versions use the legacy renderer value or the unversioned identity', async (t) => {
  const { collection } = fixture();
  const legacy = () => 'legacy';
  legacy.version = '1.1.0';
  t.is((await collection.register_component(['sample'], { render: legacy })).data.version, '1.1.0');
  t.is((await collection.register_component(['plain'], { render: () => 'plain' })).data.version, 0);
});

test('saved keys are never rewritten when the version reader is upgraded', (t) => {
  const { env } = fixture();
  const key = 'sample#0#savedhash';
  const item = new SmartComponent(env, { key, scope_key: 'global', component_key: 'sample', version: '1.2.3' });
  t.is(item.get_key(), key);
  t.is(item.data.key, key);
});

test('persisted metadata cannot preempt the active configured registration', async (t) => {
  const { collection } = fixture();
  const saved = collection.create_or_update({ scope_key: 'global', component_key: 'sample', version: 99, hash: 'saved' });
  const saved_key = saved.key;
  await collection.register_component(['sample'], { render: () => 'configured', version: '1.2.3' });
  t.is(await collection.render_component('sample', {}), 'configured');
  t.is(collection.get(saved_key), saved);
  t.is(saved.key, saved_key);
});

test('re-registering a component retires its old runtime adapter without changing its stored metadata', async (t) => {
  const { collection } = fixture();
  const old = await collection.register_component(['sample'], { render: () => 'old', version: '1.0.0' });
  const old_data = JSON.stringify(old.data), old_key = old.key;
  const current = await collection.register_component(['sample'], { render: () => 'new', version: '1.1.0' });
  t.is(await collection.render_component('sample', {}), 'new');
  t.falsy(old.component_adapter);
  t.truthy(current.component_adapter);
  t.is(collection.get(old_key), old);
  t.is(JSON.stringify(old.data), old_data);
});

test('a changed render hash at the same version replaces its prior registration', async (t) => {
  const { collection } = fixture();
  const first = await collection.register_component(['sample'], { render: () => 'first', version: '1.0.0' });
  const second = await collection.register_component(['sample'], { render: () => 'second', version: '1.0.0' });
  t.not(first.key, second.key);
  t.is(await collection.render_component('sample', {}), 'second');
});

test('updating a global component preserves independently registered scope-specific renderers', async (t) => {
  const { collection } = fixture();
  await collection.register_component(['sample'], { render: () => 'global old', version: '1.0.0' });
  await collection.register_component(['note', 'sample'], { render: () => 'note', version: '1.0.0' });
  await collection.register_component(['sample'], { render: () => 'global new', version: '1.1.0' });
  t.is(await collection.render_component('sample', { key: 'note' }), 'note');
  t.is(await collection.render_component('sample', { key: 'other' }), 'global new');
});

test('failed replacement does not retire the working component', async (t) => {
  class CheckedAdapter extends SmartViewComponentAdapter {
    static async register_component(collection, properties, module) {
      if (module.fail) throw new Error('Rejected replacement');
      return super.register_component(collection, properties, module);
    }
  }
  const { collection } = fixture({ component_adapters: [CheckedAdapter] });
  await collection.register_component(['sample'], { render: () => 'working', version: '1.0.0' });
  await t.throwsAsync(collection.register_component(['sample'], { render: () => 'bad', version: '2.0.0', fail: true }));
  t.is(await collection.render_component('sample', {}), 'working');
});
