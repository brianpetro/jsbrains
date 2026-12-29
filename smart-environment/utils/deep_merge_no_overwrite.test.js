import test from 'node:test';
import assert from 'node:assert/strict';
import { deep_merge_no_overwrite } from './deep_merge_no_overwrite.js';
import { is_plain_object } from './is_plain_object.js';

test('deep_merge_no_overwrite merges new keys from source to target', () => {
  const target = { a: 1 };
  const source = { b: 2, c: 3 };
  deep_merge_no_overwrite(target, source);
  assert.deepEqual(target, { a: 1, b: 2, c: 3 }, 'New keys b, c merged onto target');
});

test('deep_merge_no_overwrite does not overwrite existing keys in target', () => {
  const target = { a: 1, b: 5 };
  const source = { b: 2, c: 3 };
  deep_merge_no_overwrite(target, source);
  assert.equal(target.a, 1, 'Key a remains');
  assert.equal(target.b, 5, 'Existing key b not overwritten');
  assert.equal(target.c, 3, 'New key c merged');
});

test('deep_merge_no_overwrite merges nested objects without overwriting existing subkeys', () => {
  const target = { nested: { existingKey: 'keepMe' } };
  const source = { nested: { existingKey: 'changeMe', newKey: 'added' } };
  deep_merge_no_overwrite(target, source);
  assert.equal(target.nested.existingKey, 'keepMe', 'existingKey remains intact');
  assert.equal(target.nested.newKey, 'added', 'New key merged');
});

test('deep_merge_no_overwrite handles repeated source objects for different target keys', () => {
  const sharedObj = { x: 10 };
  const target = { alpha: {}, beta: {} };
  const source = { alpha: sharedObj, beta: sharedObj };
  deep_merge_no_overwrite(target, source);
  assert.deepEqual(target.alpha, { x: 10 }, 'alpha merges sharedObj');
  assert.deepEqual(target.beta, { x: 10 }, 'beta merges sharedObj');
  assert.equal(target.alpha !== target.beta, true, 'They are separate sub-objects in target');
});

test('deep_merge_no_overwrite avoids infinite recursion when same (target, source) seen', () => {
  // cyc reference
  const objA = {};
  const objB = { refA: objA };
  objA.refB = objB;

  const target = {};
  const source = { cycRoot: objA };

  assert.doesNotThrow(() => {
    deep_merge_no_overwrite(target, source);
  }, 'Does not infinitely recurse');
  assert.ok(target.cycRoot, 'Merged cycRoot from source');
});

test('is_plain_object checks for simple object types', () => {
  assert.equal(is_plain_object({}), true, 'plain object returns true');
  assert.equal(is_plain_object([]), false, 'array returns false');
  assert.equal(is_plain_object(() => {}), false, 'function returns false');
  assert.equal(is_plain_object(null), false, 'null returns false');
  assert.equal(is_plain_object(new Date()), false, 'Date object returns false');
});

test('deep_merge_no_overwrite handles deeply nested objects', () => {
  const target = {
    a: {
      b: {
        c: {
          d: 'existing',
        },
      },
    },
  };
  const source = {
    a: {
      b: {
        c: {
          e: 'new',
        },
      },
    },
  };

  deep_merge_no_overwrite(target, source);
  assert.equal(target.a.b.c.d, 'existing', 'existing key d remains');
  assert.equal(target.a.b.c.e, 'new', 'new key e merged');
});

test('should handle merging array of functions', () => {
  const parse_links = () => {};
  const parse_blocks = () => {};
  const target = {
    a: {
      b: {
        content_parsers: [parse_links],
      },
    },
  };
  const source = {
    a: {
      b: {
        content_parsers: [parse_blocks],
      },
    },
  };
  deep_merge_no_overwrite(target, source);
  assert.deepEqual(target.a.b.content_parsers, [parse_links, parse_blocks], 'content_parsers merged');
});

test('merging array of functions prevents duplicates', () => {
  const parse_blocks = () => {};
  const target = {
    a: {
      b: {
        content_parsers: [parse_blocks],
      },
    },
  };
  const source = {
    a: {
      b: {
        content_parsers: [parse_blocks],
      },
    },
  };
  deep_merge_no_overwrite(target, source);
  assert.deepEqual(target.a.b.content_parsers, [parse_blocks], 'content_parsers merged');
});

// Prevent duplicate primitive values when merging arrays
test('merging array of primitives prevents duplicates', () => {
  const target = { arr: [1, 2, 3] };
  const source = { arr: [2, 3, 4, 5] };
  deep_merge_no_overwrite(target, source);
  assert.deepEqual(target.arr, [1, 2, 3, 4, 5], 'No duplicate primitives in merged array');
});