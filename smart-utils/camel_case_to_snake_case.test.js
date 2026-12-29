import test from 'node:test';
import assert from 'node:assert/strict';
import { camel_case_to_snake_case } from './camel_case_to_snake_case.js';

test('camel_case_to_snake_case converts classes', () => {
  assert.equal(camel_case_to_snake_case('CamelCase'), 'camel_case');
  assert.equal(camel_case_to_snake_case('MyClass2'), 'my_class');
});
