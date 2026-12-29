import test from 'node:test';
import assert from 'node:assert/strict';
import { to_pascal_case } from './to_pascal_case.js';

test('to_pascal_case converts hyphenated words', () => {
  assert.equal(to_pascal_case('my-file-name'), 'MyFileName');
});

test('to_pascal_case converts camelCase', () => {
  assert.equal(to_pascal_case('myFileName'), 'MyFileName');
});
