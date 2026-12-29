import test from 'node:test';
import assert from 'node:assert/strict';
import { deep_equal } from './deep_equal.js';

test('deep_equal handles primitive values', () => {
  // Same values
  assert.equal(deep_equal(1, 1), true, 'numbers should be equal');
  assert.equal(deep_equal('hello', 'hello'), true, 'strings should be equal');
  assert.equal(deep_equal(true, true), true, 'booleans should be equal');
  assert.equal(deep_equal(null, null), true, 'null values should be equal');
  assert.equal(deep_equal(undefined, undefined), true, 'undefined values should be equal');

  // Different values
  assert.equal(deep_equal(1, 2), false, 'different numbers should not be equal');
  assert.equal(deep_equal('hello', 'world'), false, 'different strings should not be equal');
  assert.equal(deep_equal(true, false), false, 'different booleans should not be equal');
  assert.equal(deep_equal(null, undefined), false, 'null and undefined should not be equal');
});

test('deep_equal handles simple objects', () => {
  assert.equal(deep_equal({}, {}), true, 'empty objects should be equal');
  assert.equal(deep_equal(
    { a: 1, b: 2 },
    { a: 1, b: 2 }
  ), true, 'objects with same properties should be equal');
  
  assert.equal(deep_equal(
    { a: 1, b: 2 },
    { a: 1, b: 3 }
  ), false, 'objects with different values should not be equal');
  
  assert.equal(deep_equal(
    { a: 1, b: 2 },
    { a: 1 }
  ), false, 'objects with different number of properties should not be equal');
});

test('deep_equal handles nested objects', () => {
  assert.equal(deep_equal(
    { a: { b: 1 }, c: { d: 2 } },
    { a: { b: 1 }, c: { d: 2 } }
  ), true, 'nested objects with same structure should be equal');

  assert.equal(deep_equal(
    { a: { b: 1 }, c: { d: 2 } },
    { a: { b: 1 }, c: { d: 3 } }
  ), false, 'nested objects with different values should not be equal');
});

test('deep_equal handles arrays', () => {
  assert.equal(deep_equal([], []), true, 'empty arrays should be equal');
  assert.equal(deep_equal([1, 2, 3], [1, 2, 3]), true, 'arrays with same elements should be equal');
  assert.equal(deep_equal(
    [{ a: 1 }, { b: 2 }],
    [{ a: 1 }, { b: 2 }]
  ), true, 'arrays of objects with same structure should be equal');

  assert.equal(deep_equal([1, 2, 3], [1, 2, 4]), false, 'arrays with different elements should not be equal');
  assert.equal(deep_equal([1, 2], [1, 2, 3]), false, 'arrays with different lengths should not be equal');
});

test('deep_equal handles mixed nested structures', () => {
  assert.equal(deep_equal(
    { a: [1, { b: 2 }], c: { d: [3, 4] } },
    { a: [1, { b: 2 }], c: { d: [3, 4] } }
  ), true, 'complex nested structures should be equal');

  assert.equal(deep_equal(
    { a: [1, { b: 2 }], c: { d: [3, 4] } },
    { a: [1, { b: 2 }], c: { d: [3, 5] } }
  ), false, 'complex nested structures with different values should not be equal');
});

test('deep_equal handles edge cases', () => {
  assert.equal(deep_equal({}, null), false, 'object and null should not be equal');
  assert.equal(deep_equal(null, {}), false, 'null and object should not be equal');
  assert.equal(deep_equal(undefined, {}), false, 'undefined and object should not be equal');
  assert.equal(deep_equal({}, undefined), false, 'object and undefined should not be equal');
  assert.equal(deep_equal([], {}), false, 'array and empty object should not be equal');
  assert.equal(deep_equal({}, []), false, 'empty object and array should not be equal');
});

test('deep_equal handles circular references', () => {
  const obj1 = { a: 1 };
  const obj2 = { a: 1 };
  obj1.self = obj1;
  obj2.self = obj2;

  assert.equal(deep_equal(obj1, obj2), true, 'objects with circular references should be equal');
}); 