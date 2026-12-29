import test from 'node:test';
import assert from 'node:assert/strict';
import { get_by_path } from './get_by_path.js';

test('get_by_path retrieves nested value', () => {
  const obj = { a: { b: { c: 5 } } };
  assert.equal(get_by_path(obj, 'a.b.c'), 5);
});

test('get_by_path binds functions', () => {
  const obj = { a: { fn(){ return this; } } };
  const bound = get_by_path(obj, 'a.fn');
  assert.equal(bound(), obj.a);
});

test('get_by_path with scope prefix', () => {
  const obj = { settings: { val: 1 } };
  assert.equal(get_by_path(obj, 'val', 'settings'), 1);
});
