import test from 'node:test';
import assert from 'node:assert/strict';
import { get_markdown_tags } from './get_markdown_tags.js';

test('extracts unique tags from markdown content', () => {
  const content = '#tag1 some text #tag2 #tag1';
  const tags = get_markdown_tags(content);
  assert.deepEqual(tags.sort(), ['#tag1', '#tag2']);
});

test('handles slashes and dashes in tags', () => {
  const content = '#parent/child text #multi-word';
  const tags = get_markdown_tags(content);
  assert.deepEqual(tags.sort(), ['#multi-word', '#parent/child']);
});
