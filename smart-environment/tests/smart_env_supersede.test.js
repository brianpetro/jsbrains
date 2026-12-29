import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartEnv } from '../smart_env.js';

function create_deferred() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

test('a newer standalone implementation cannot supersede another application', async () => {
  const shared = globalThis.smart_env;
  class Old extends SmartEnv { async run_load() {} }
  class New extends Old { static version = '99.0.0'; }
  const direct = new Old();
  const a = {};
  const b = {};
  const first = await Old.create(a, { env_path: 'a' });
  const second = await New.create(b, { env_path: 'b' });
  assert.equal(first.state, 'init');
  assert.equal('load_timeout' in first, false);
  assert.equal(first.config.env_path, 'a');
  assert.equal(second.config.env_path, 'b');
  assert.equal(direct.events.env, direct);
  await Promise.all([first.load(), second.load(), direct.load()]);
  assert.equal(first.state, 'loaded');
  assert.equal(second.state, 'loaded');
  assert.equal(a.env, first);
  assert.equal(b.env, second);
  assert.equal(first.events.env, first);
  assert.equal(globalThis.smart_env, shared);
});

test('reentrant and concurrent callers share one promise through after_load', async () => {
  const started = create_deferred();
  const release = create_deferred();
  let nested;
  let runs = 0;
  class Env extends SmartEnv {
    async run_load() {
      runs++;
      nested = this.load();
    }
    async after_load() {
      started.resolve();
      await release.promise;
    }
  }
  const env = new Env();
  const pending = env.load();
  assert.equal(env.state, 'loading');
  await started.promise;
  assert.equal(nested, pending);
  assert.equal(env.load(), pending);
  let complete = false;
  pending.then(() => { complete = true; });
  await Promise.resolve();
  assert.equal(complete, false);
  release.resolve();
  assert.equal(await pending, env);
  assert.equal(env.state, 'loaded');
  assert.equal(env.load(), pending);
  assert.equal(runs, 1);
});

for (const phase of ['run_load', 'after_load']) {
  test(phase + ' failures reject every caller with the same error', async () => {
    const failure = new Error(phase);
    const env = new SmartEnv();
    env.run_load = async () => {};
    env[phase] = () => { throw failure; };
    const first = env.load();
    const second = env.load();
    for (const result of await Promise.allSettled([first, second])) {
      assert.equal(result.status, 'rejected');
      assert.equal(result.reason, failure);
    }
    assert.equal(env.state, 'load_error');
    assert.equal(env.load(), first);
  });
}

test('standalone load applies defaults to supplied settings without saving', async () => {
  const env = new SmartEnv();
  Object.defineProperty(env, 'fs', { value: { async load_files() {} } });
  env._env_config = { default_settings: { mode: 'auto', enabled: true } };
  env.settings = { enabled: false };
  env.smart_settings = { async save() { assert.fail('unexpected save'); } };
  await env.load();
  assert.deepEqual(env.settings, { mode: 'auto', enabled: false });
  assert.equal(env.state, 'loaded');
  await env.init_collections({ default_settings: { extra: 1 } });
  await env.init_collections(null);
  assert.equal('extra' in env.settings, false);
});

test('custom collection initializers receive the configuration after applying defaults', async () => {
  class Env extends SmartEnv {
    async prepare_data_dir() {}
    async load_settings() { return {}; }
    async save_settings() { assert.fail('unexpected save'); }
    async init_collections(config) {
      assert.equal(config, this.config);
      assert.equal(this.settings.enabled, true);
      await super.init_collections(config);
    }
  }
  const env = await Env.create({}, { default_settings: { enabled: true } });
  await env.init();
  assert.equal(env.smart_settings.save_timeout, null);
});
