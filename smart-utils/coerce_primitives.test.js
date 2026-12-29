/**
 * @file coerce_primitives.test.js
 * Unit tests for coerce_primitives using node:test
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { coerce_primitives } from './coerce_primitives.js';

test('returns unchanged value for non-string primitives', () => {
  assert.equal(coerce_primitives(42), 42);
  assert.equal(coerce_primitives(true), true);
});

test('coerces numeric strings without leading zeros', () => {
  assert.equal(coerce_primitives('700'), 700);
  assert.equal(coerce_primitives('-5'), -5);
  assert.equal(coerce_primitives('0'), 0);
});

test('coerces float strings', () => {
  assert.equal(coerce_primitives('0.123'), 0.123);
  assert.equal(coerce_primitives('-0.5'), -0.5);
  assert.equal(coerce_primitives('3.14'), 3.14);
});

test('does not coerce strings with leading zeros', () => {
  assert.equal(coerce_primitives('007'), '007');
  assert.equal(coerce_primitives('001.23'), '001.23');
});

test('coerces boolean strings', () => {
  assert.equal(coerce_primitives('true'), true);
  assert.equal(coerce_primitives('false'), false);
});

test('returns original string when no coercion rule matches', () => {
  assert.equal(coerce_primitives('hello'), 'hello');
});
