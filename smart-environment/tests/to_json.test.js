import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartEnv } from '../smart_env.js';
import { Collection } from 'smart-collections/collection.js';

class TempCollection extends Collection {}

test('to_json serializes collection item data', () => {
  const env = new SmartEnv();
  const col = new TempCollection(env, { collection_key: 'temp_collection' });
  col.items = { first: { data: { foo: 'bar' } } };
  const json = env.to_json();
  assert.deepEqual(json, { temp_collection: { items: { first: { foo: 'bar' } } } });
});

test('to_json output serializes as plain JSON', () => {
  const env = new SmartEnv();
  const col = new TempCollection(env, { collection_key: 'temp_collection' });
  col.items = { one: { data: { hello: 'world' } } };
  const json_str = JSON.stringify(env.to_json(), null, 2);
  assert.equal(json_str, JSON.stringify({ temp_collection: { items: { one: { hello: 'world' } } } }, null, 2));
});
