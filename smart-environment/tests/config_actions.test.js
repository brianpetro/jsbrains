import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartEnv, run_action_entry } from '../index.js';
import { Collection } from 'smart-collections/collection.js';
import { CollectionItem } from 'smart-collections/item.js';

class Main {}
class Notes extends Collection {}
class Note extends CollectionItem {}

function config_for(version) {
  const ping = { action: () => version };
  return {
    actions: { ping, local: ping },
    collections: { notes: { class: Notes, actions: { local: () => 'collection ' + version } } },
    items: { note: { class: Note, actions: { local: () => 'item ' + version } } },
  };
}

async function create_scopes() {
  class Env extends SmartEnv {
    get config() {
      this.reads = (this.reads || 0) + 1;
      return super.config;
    }
  }
  const input = config_for(1);
  const env = await Env.create(new Main(), input);
  env.settings = {};
  await env.init_collections();
  const note = new Note(env, { key: 'a', class_name: 'Note' });
  function replace_input(next) {
    for (const key of Object.keys(input)) delete input[key];
    Object.defineProperties(input, Object.getOwnPropertyDescriptors(next));
    env.invalidate_config();
  }
  return { env, notes: env.notes, note, replace_input };
}

test('standalone inputs are normalized independently without mutating the source', async () => {
  class Other {}
  const first = new Main();
  const source = { collections: { Notes }, items: { note: Note } };
  const env = await SmartEnv.create(first, source);
  const initial = env.config;
  assert.equal(env.main, first);
  assert.equal(initial.collections.notes.class, Notes);
  assert.equal(initial.items.note.class, Note);
  assert.deepEqual(source, { collections: { Notes }, items: { note: Note } });
  const other = new Other();
  const second = await SmartEnv.create(other, config_for(2));
  assert.notEqual(second, env);
  assert.equal(env.main, first);
  assert.equal(first.env, env);
  assert.equal(other.env, second);
  assert.equal(second.config.actions.ping.action(), 2);
  assert.equal(env.config, initial);
  assert.equal(initial.actions, undefined);
  assert.equal('other' in env, false);
});

test('the first event access resolves the adapter once, after configuration is available', async () => {
  class Adapter {}
  let reads = 0;
  const env = await SmartEnv.create(new Main(), {
    get modules() {
      reads++;
      return { smart_events: { adapter_class: Adapter } };
    },
  });
  assert.equal(reads, 0);
  const events = env.events;
  assert.equal(events.adapter instanceof Adapter, true);
  env.invalidate_config();
  assert.equal(env.events, events);
  assert.equal(reads, 1);
});

test('live scopes adopt new sources while captured proxies and bindings stay snapshots', async () => {
  const { replace_input, notes, note } = await create_scopes();
  const previous = notes.actions;
  const bound = note.actions.local;
  assert.equal(previous.local(), 'collection 1');
  replace_input(config_for(2));
  assert.equal(run_action_entry(notes, 'local'), 'collection 2');
  assert.equal(run_action_entry(note, 'local'), 'item 2');
  assert.equal(previous.local(), 'collection 1');
  assert.equal(previous.ping(), 1);
  assert.equal(bound(), 'item 1');
  replace_input({});
  assert.equal(notes.actions.local, undefined);
  assert.equal(note.actions.ping, undefined);
});

test('only explicit writes survive refresh and deletion restores current lookup', async () => {
  const { replace_input, env, notes, note } = await create_scopes();
  const old = note.actions;
  const override = () => 'pinned';
  old.ping = override;
  Object.defineProperty(notes.actions, 'ping', { value: override, configurable: true });
  assert.equal(notes.refresh_actions().ping, override);
  assert.equal(old.extra, undefined);
  const next = config_for(2);
  next.actions.extra = { action: () => 3 };
  replace_input(next);
  assert.equal(note.actions.extra(), 3);
  assert.equal(old.extra, undefined);
  assert.equal(notes.actions.ping, override);
  assert.equal(note.actions.ping, override);
  delete note.actions.ping;
  assert.equal(note.actions.ping(), 2);
  env.invalidate_config();
  assert.equal(note.actions.ping(), 2);
  assert.equal(old.ping, override);
});

test('refresh distinguishes inherited options from deliberate local sources', async () => {
  const { replace_input, env, notes } = await create_scopes();
  assert.equal(notes.actions.local(), 'collection 1');
  env.config.collections.notes.actions = { local: () => 'edited' };
  assert.equal(notes.actions.local(), 'collection 1');
  assert.equal(notes.refresh_actions().local(), 'edited');
  replace_input(config_for(2));
  assert.equal(notes.actions.local(), 'collection 2');
  notes.opts.actions = { local: () => 'custom' };
  env.invalidate_config();
  assert.equal(notes.actions.local(), 'custom');
});

test('failed builds leave both scopes retryable', async () => {
  const { replace_input, notes, note } = await create_scopes();
  const old = notes.actions;
  let fail = true;
  replace_input({
    get actions() {
      if (fail) throw new Error('bad config');
      return config_for(2).actions;
    },
  });
  assert.throws(() => notes.actions, { message: 'bad config' });
  assert.throws(() => note.actions, { message: 'bad config' });
  fail = false;
  assert.equal(note.actions.ping(), 2);
  assert.equal(notes.actions.ping(), 2);
  assert.equal(old.ping(), 1);
});

test('warm scopes skip config reads and remain local when another environment is created', async () => {
  const { env, notes, note } = await create_scopes();
  const actions = notes.actions;
  const ping = note.actions.ping;
  env.reads = 0;
  for (let i = 0; i < 100; i++) {
    assert.equal(notes.actions, actions);
    assert.equal(note.actions.ping, ping);
  }
  assert.equal(env.reads, 0);
  const other = await SmartEnv.create(new Main(), config_for(2));
  assert.notEqual(other, env);
  assert.equal(notes.env, env);
  assert.equal(note.env, env);
  assert.equal(notes.actions, actions);
  assert.equal(note.actions.ping, ping);
  assert.equal(ping(), 1);
});
