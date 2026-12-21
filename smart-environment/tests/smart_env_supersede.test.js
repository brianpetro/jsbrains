import test from 'ava';
import { SmartEnv } from '../smart_env.js';

function create_deferred() {
  let resolve;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

test('a newer standalone implementation cannot supersede another application', async t => {
  const shared = globalThis.smart_env;
  class Old extends SmartEnv { async run_load() {} }
  class New extends Old { static version = '99.0.0'; }
  const direct = new Old();
  const a = {};
  const b = {};
  const first = await Old.create(a, { env_path: 'a' });
  const second = await New.create(b, { env_path: 'b' });
  t.is(first.state, 'init');
  t.false('load_timeout' in first);
  t.is(first.config.env_path, 'a');
  t.is(second.config.env_path, 'b');
  t.is(direct.events.env, direct);
  await Promise.all([first.load(), second.load(), direct.load()]);
  t.is(first.state, 'loaded');
  t.is(second.state, 'loaded');
  t.is(a.env, first);
  t.is(b.env, second);
  t.is(first.events.env, first);
  t.is(globalThis.smart_env, shared);
});

test('reentrant and concurrent callers share one promise through after_load', async t => {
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
  t.is(env.state, 'loading');
  await started.promise;
  t.is(nested, pending);
  t.is(env.load(), pending);
  let complete = false;
  pending.then(() => { complete = true; });
  await Promise.resolve();
  t.false(complete);
  release.resolve();
  t.is(await pending, env);
  t.is(env.state, 'loaded');
  t.is(env.load(), pending);
  t.is(runs, 1);
});

for (const phase of ['run_load', 'after_load']) {
  test(phase + ' failures reject every caller with the same error', async t => {
    const failure = new Error(phase);
    const env = new SmartEnv();
    env.run_load = async () => {};
    env[phase] = () => { throw failure; };
    const first = env.load();
    const second = env.load();
    for (const result of await Promise.allSettled([first, second])) {
      t.is(result.status, 'rejected');
      t.is(result.reason, failure);
    }
    t.is(env.state, 'load_error');
    t.is(env.load(), first);
  });
}

test('load waits for settings persistence before initializing collections', async t => {
  const env = new SmartEnv();
  const failure = new Error('settings write failed');
  Object.defineProperty(env, 'fs', { value: { async load_files() {} } });
  env.settings = {};
  env.smart_settings = { async save() { throw failure; } };
  env.init_collections = () => t.fail('initialization proceeded after a failed save');
  const [result] = await Promise.allSettled([env.load()]);
  t.is(result.reason, failure);
  t.is(env.state, 'load_error');
});
