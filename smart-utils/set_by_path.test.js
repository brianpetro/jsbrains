import test from 'node:test';
import assert from 'node:assert/strict';
import { set_by_path } from './set_by_path.js';

 test('set_by_path creates nested structure', () => {
  const obj = {};
  set_by_path(obj, 'a.b.c', 5);
  assert.equal(obj.a.b.c, 5);
});

test('set_by_path with scope prefix', () => {
  const obj = { settings: {} };
  set_by_path(obj, 'd.e', 3, 'settings');
  assert.equal(obj.settings.d.e, 3);
});
