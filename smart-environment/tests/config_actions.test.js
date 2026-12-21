import test from 'ava';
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

test('standalone inputs are normalized independently without mutating the source', async t => {
  class Other {}
  const first = new Main();
  const source = { collections: { Notes }, items: { note: Note } };
  const env = await SmartEnv.create(first, source);
  const initial = env.config;
  t.is(env.main, first);
  t.is(initial.collections.notes.class, Notes);
  t.is(initial.items.note.class, Note);
  t.deepEqual(source, { collections: { Notes }, items: { note: Note } });
  const other = new Other();
  const second = await SmartEnv.create(other, config_for(2));
  t.not(second, env);
  t.is(env.main, first);
  t.is(first.env, env);
  t.is(other.env, second);
  t.is(second.config.actions.ping.action(), 2);
  t.is(env.config, initial);
  t.is(initial.actions, undefined);
  t.false('other' in env);
});

test('the first event access resolves the adapter once, after configuration is available', async t => {
  class Adapter {}
  let reads = 0;
  const env = await SmartEnv.create(new Main(), {
    get modules() {
      reads++;
      return { smart_events: { adapter_class: Adapter } };
    },
  });
  t.is(reads, 0);
  const events = env.events;
  t.true(events.adapter instanceof Adapter);
  env.invalidate_config();
  t.is(env.events, events);
  t.is(reads, 1);
});

test('live scopes adopt new sources while captured proxies and bindings stay snapshots', async t => {
  const { replace_input, notes, note } = await create_scopes();
  const previous = notes.actions;
  const bound = note.actions.local;
  t.is(previous.local(), 'collection 1');
  replace_input(config_for(2));
  t.is(run_action_entry(notes, 'local'), 'collection 2');
  t.is(run_action_entry(note, 'local'), 'item 2');
  t.is(previous.local(), 'collection 1');
  t.is(previous.ping(), 1);
  t.is(bound(), 'item 1');
  replace_input({});
  t.is(notes.actions.local, undefined);
  t.is(note.actions.ping, undefined);
});

test('only explicit writes survive refresh and deletion restores current lookup', async t => {
  const { replace_input, env, notes, note } = await create_scopes();
  const old = note.actions;
  const override = () => 'pinned';
  old.ping = override;
  Object.defineProperty(notes.actions, 'ping', { value: override, configurable: true });
  t.is(notes.refresh_actions().ping, override);
  t.is(old.extra, undefined);
  const next = config_for(2);
  next.actions.extra = { action: () => 3 };
  replace_input(next);
  t.is(note.actions.extra(), 3);
  t.is(old.extra, undefined);
  t.is(notes.actions.ping, override);
  t.is(note.actions.ping, override);
  delete note.actions.ping;
  t.is(note.actions.ping(), 2);
  env.invalidate_config();
  t.is(note.actions.ping(), 2);
  t.is(old.ping, override);
});

test('refresh distinguishes inherited options from deliberate local sources', async t => {
  const { replace_input, env, notes } = await create_scopes();
  t.is(notes.actions.local(), 'collection 1');
  env.config.collections.notes.actions = { local: () => 'edited' };
  t.is(notes.actions.local(), 'collection 1');
  t.is(notes.refresh_actions().local(), 'edited');
  replace_input(config_for(2));
  t.is(notes.actions.local(), 'collection 2');
  notes.opts.actions = { local: () => 'custom' };
  env.invalidate_config();
  t.is(notes.actions.local(), 'custom');
});

test('failed builds leave both scopes retryable', async t => {
  const { replace_input, notes, note } = await create_scopes();
  const old = notes.actions;
  let fail = true;
  replace_input({
    get actions() {
      if (fail) throw new Error('bad config');
      return config_for(2).actions;
    },
  });
  t.throws(() => notes.actions, { message: 'bad config' });
  t.throws(() => note.actions, { message: 'bad config' });
  fail = false;
  t.is(note.actions.ping(), 2);
  t.is(notes.actions.ping(), 2);
  t.is(old.ping(), 1);
});

test('warm scopes skip config reads and remain local when another environment is created', async t => {
  const { env, notes, note } = await create_scopes();
  const actions = notes.actions;
  const ping = note.actions.ping;
  env.reads = 0;
  for (let i = 0; i < 100; i++) {
    t.is(notes.actions, actions);
    t.is(note.actions.ping, ping);
  }
  t.is(env.reads, 0);
  const other = await SmartEnv.create(new Main(), config_for(2));
  t.not(other, env);
  t.is(notes.env, env);
  t.is(note.env, env);
  t.is(notes.actions, actions);
  t.is(note.actions.ping, ping);
  t.is(ping(), 1);
});
