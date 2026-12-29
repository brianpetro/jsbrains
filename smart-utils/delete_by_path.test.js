import test from 'node:test';
import assert from 'node:assert/strict';
import { delete_by_path } from './delete_by_path.js';

 test('delete_by_path removes value', () => {
  const obj = { a: { b: 4 } };
  delete_by_path(obj, 'a.b');
  assert.deepEqual(obj, { a: {} });
});

test('delete_by_path with scope prefix', () => {
  const obj = { settings: { x: 2 } };
  delete_by_path(obj, 'x', 'settings');
  assert.deepEqual(obj.settings, {});
});
