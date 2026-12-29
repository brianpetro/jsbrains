import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartEvents } from '../smart_events.js';
import { get_next_notification_status } from '../event_level_utils.js';

test('emits event with payload and timestamp', () => {
  const env = { create_env_getter(target) { target.env = env; } };
  SmartEvents.create(env);
  let captured;
  env.events.on('test:event', e => { captured = e; });
  env.events?.emit('test:event', { id: 'foo' });
  assert.equal(captured.id, 'foo');
  assert.ok(captured.at);
});

test('duplicate subscriptions of same function are independent; unsubscribe removes only one', () => {
  const env = { create_env_getter(target) { target.env = env; } };
  SmartEvents.create(env);
  let count = 0;
  const handler = () => { count++; };
  const unsub1 = env.events.on('ping', handler);
  const unsub2 = env.events.on('ping', handler);

  unsub1();
  env.events.emit('ping');
  assert.equal(count, 1);

  unsub2();
  env.events.emit('ping');
  assert.equal(count, 1);
});

test('off(key, fn) removes only the most recent matching registration (LIFO)', () => {
  const env = { create_env_getter(target) { target.env = env; } };
  SmartEvents.create(env);
  let count = 0;
  const handler = () => { count++; };
  env.events.on('k', handler);
  env.events.on('k', handler);
  env.events.off('k', handler);
  env.events.emit('k');
  assert.equal(count, 1);
});

test('callbacks with identical source but different closures are distinct', () => {
  const env = { create_env_getter(target) { target.env = env; } };
  SmartEvents.create(env);

  let a = 0;
  let b = 0;
  const h1 = (() => { const x = 1; return () => { a += x; }; })();
  const h2 = (() => { const x = 2; return () => { b += x; }; })();

  env.events.on('z', h1);
  env.events.on('z', h2);

  env.events.off('z', h1);
  env.events.emit('z');

  assert.equal(a, 0);
  assert.equal(b, 2);
});

test('once uses precise token and unsubscribes its exact entry', () => {
  const env = { create_env_getter(target) { target.env = env; } };
  SmartEvents.create(env);
  let count = 0;
  const unsub = env.events.once('q', () => { count++; });
  unsub();
  env.events.emit('q');
  assert.equal(count, 0);
});

test('get_next_notification_status handles milestone as attention-level event', () => {
  assert.equal(get_next_notification_status(null, 'notification:milestone'), 'attention');
  assert.equal(get_next_notification_status('warning', 'notification:milestone'), 'warning');
  assert.equal(get_next_notification_status('error', 'notification:milestone'), 'error');
});
