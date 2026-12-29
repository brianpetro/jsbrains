import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartSettings } from './smart_settings.js';

class MockEvents {
  constructor({ freeze = false } = {}) {
    this.calls = [];
    this.freeze = freeze;
  }
  emit(event_key, payload) {
    const event = this.freeze ? Object.freeze({ ...payload }) : payload;
    this.calls.push({ event_key, payload: event });
  }
  last_call() { return this.calls[this.calls.length - 1]; }
}

class MockMain {
  constructor(initial = {}, { attach_events_to_main = true, events_freeze = false } = {}) {
    this._store = clone_value(initial);
    this._events = new MockEvents({ freeze: events_freeze });
    if (attach_events_to_main) this.events = this._events;
    this.env = { events: this._events };
  }
  async load_settings() { return clone_value(this._store); }
  async save_settings(settings) { this._store = settings; }
}

function clone_value(v) {
  if (typeof structuredClone === 'function') return structuredClone(v);
  return JSON.parse(JSON.stringify(v));
}

async function setup(initial = {}, opts = {}) {
  const main = new MockMain(initial, opts);
  const smart_settings = await SmartSettings.create(main, { save_delay_ms: 5 });
  return { main, smart_settings, events: main.env.events };
}

function clear_save_timer(instance) {
  if (instance.save_timeout) {
    clearTimeout(instance.save_timeout);
    instance.save_timeout = null;
  }
}

test('no event when setting equal primitive value', async () => {
  const { main, smart_settings, events } = await setup({ x: 1 });
  main.settings.x = 1;
  clear_save_timer(smart_settings);
  assert.equal(events.last_call(), undefined);
});

test('array index update emits precise path', async () => {
  const { main, smart_settings, events } = await setup({ list: [0, 1, 2] });
  main.settings.list[1] = 10;
  clear_save_timer(smart_settings);
  const c = events.last_call();
  assert.equal(c.event_key, 'settings:changed');
  assert.deepEqual(c.payload.path, ['list', '1']);
  assert.equal(c.payload.path_string, 'list.1');
  assert.equal(c.payload.value, 10);
  assert.equal(c.payload.type, 'set');
});

test('delete emits type delete and previous_value only', async () => {
  const { main, smart_settings, events } = await setup({ a: { b: 2 } });
  delete main.settings.a.b;
  clear_save_timer(smart_settings);
  const c = events.last_call();
  assert.equal(c.payload.type, 'delete');
  assert.deepEqual(c.payload.path, ['a', 'b']);
  assert.equal(c.payload.previous_value, 2);
  assert.equal(c.payload.value, undefined);
});

test('debounce collapses multiple writes into one save', async () => {
  const { main } = await setup({ count: 0 });
  for (let i = 0; i < 5; i++) main.settings.count = i;
  await new Promise(r => setTimeout(r, 15));
  assert.equal(main._store.count, 4);
});

test('opts.emit is respected when provided', async () => {
  const calls = [];
  const emit = (key, payload) => calls.push({ key, payload });
  const main = new MockMain({});
  const smart = await SmartSettings.create(main, { emit, save_delay_ms: 0 });
  main.settings.flag = true;
  clear_save_timer(smart);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].key, 'settings:changed');
  assert.equal(calls[0].payload.path_string, 'flag');
});

test('payload immutability when bus freezes', async () => {
  const { main, smart_settings } = await setup({}, { events_freeze: true });
  main.settings.user = { id: 1, name: 'A' };
  clear_save_timer(smart_settings);
  const event = main.env.events.last_call().payload;
  assert.throws(() => { event.foo = 'bar'; }, TypeError);
});

test('applying defaults fills missing keys and keeps user values and complete lists', () => {
  const saved = { view: { enabled: false, count: 0, label: '', empty: null, list: [] } };
  SmartSettings.apply_defaults(saved, {
    view: { enabled: true, count: 2, label: 'default', empty: {}, list: ['default'], mode: 'manual' },
  });
  SmartSettings.apply_defaults(saved, { view: { mode: 'auto', size: 5 } });
  assert.deepEqual(saved.view, { enabled: false, count: 0, label: '', empty: null, list: [], mode: 'manual', size: 5 });
});

test('reapplying defaults is silent and editing a nested default emits once', async () => {
  const { main, smart_settings, events } = await setup();
  const defaults = { view: { filters: [{ name: 'default' }] } };
  SmartSettings.apply_defaults(main.settings, defaults);
  SmartSettings.apply_defaults(main.settings, defaults);
  main.settings.view.filters[0].name = 'saved';
  clear_save_timer(smart_settings);
  assert.deepEqual(events.calls.map(({ payload }) => payload.path_string), ['view', 'view.filters.0.name']);
  assert.equal(defaults.view.filters[0].name, 'default');
});
