import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filter_by_frontmatter,
  parse_frontmatter_filter_lines,
} from '../utils/frontmatter_filter.js';

test('parse_frontmatter_filter_lines supports key and key:value entries', () => {
  const parsed = parse_frontmatter_filter_lines('status\nType:Feature\n  Team : Platform  ');

  assert.deepEqual(parsed, [
    { key: 'status', value: null },
    { key: 'type', value: 'feature' },
    { key: 'team', value: 'platform' },
  ]);
});

test('filter_by_frontmatter matches keys and values case-insensitively', () => {
  const frontmatter_filter = {
    include: parse_frontmatter_filter_lines('status:open\ncategory'),
  };

  assert.equal(filter_by_frontmatter({ Status: 'OPEN' }, frontmatter_filter), true);
  assert.equal(filter_by_frontmatter({ CATEGORY: 'notes' }, frontmatter_filter), true);
  assert.equal(filter_by_frontmatter({ type: 'feature' }, frontmatter_filter), false);
});

test('filter_by_frontmatter matches list values', () => {
  const frontmatter_filter = {
    include: parse_frontmatter_filter_lines('tags:alpha'),
  };

  assert.equal(filter_by_frontmatter({ tags: ['beta', 'ALPHA'] }, frontmatter_filter), true);
  assert.equal(filter_by_frontmatter({ tags: ['beta'] }, frontmatter_filter), false);
});

test('filter_by_frontmatter applies excludes before includes', () => {
  const frontmatter_filter = {
    include: parse_frontmatter_filter_lines('status:open'),
    exclude: parse_frontmatter_filter_lines('status:open\npriority:low'),
  };

  assert.equal(filter_by_frontmatter({ status: 'open' }, frontmatter_filter), false);
  assert.equal(filter_by_frontmatter({ status: 'OPEN', priority: 'low' }, frontmatter_filter), false);
});

test('filter_by_frontmatter includes by default when include list empty', () => {
  const frontmatter_filter = {
    exclude: parse_frontmatter_filter_lines('status:closed'),
  };

  assert.equal(filter_by_frontmatter({}, frontmatter_filter), true);
  assert.equal(filter_by_frontmatter({ status: 'open' }, frontmatter_filter), true);
  assert.equal(filter_by_frontmatter({ status: 'closed' }, frontmatter_filter), false);
});
