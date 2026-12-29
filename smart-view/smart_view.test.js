import test from 'node:test';
import assert from 'node:assert/strict';

import { get_style_sheet_id } from './smart_view.js';

test('get_style_sheet_id returns a stable id for the same input', () => {
  const first_id = get_style_sheet_id('body { color: red; }');
  const second_id = get_style_sheet_id('body { color: red; }');

  assert.ok(first_id);
  assert.equal(first_id, second_id);
  assert.equal(first_id.startsWith('style-sheet-'), true);
});

test('get_style_sheet_id changes when css text changes', () => {
  const base_id = get_style_sheet_id('body { color: red; }');
  const other_id = get_style_sheet_id('body { color: blue; }');

  assert.notEqual(base_id, other_id);
});
