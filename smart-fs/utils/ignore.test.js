import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartFs } from '../smart_fs.js';
import { SmartFsTestAdapter } from '../adapters/_test.js';
import { load_ignore_patterns_smart, should_ignore, is_text_file } from './ignore.js';

test('should_ignore() returns true if path matches any pattern', () => {
  // Note the raw patterns – 'foo', 'bar', '*.log' – are deliberately unexpanded
  // to confirm that should_ignore() expands them.
  const patterns = ['foo', 'foo/**', 'bar', '*.log'];

  // direct match
  assert.equal(should_ignore('foo', patterns), true);
  // subfolder under "foo"
  assert.equal(should_ignore('foo/sub/path.md', patterns), true);
  // partial match for bar
  assert.equal(should_ignore('bar', patterns), true);
  // extension match
  assert.equal(should_ignore('notes/error.log', patterns), true);
  // not matched
  assert.equal(should_ignore('some_file.md', patterns), false);
  assert.equal(should_ignore('foo-bar', patterns), false);
});

test('load_ignore_patterns_smart should detect .gitignore and .scignore upward', async () => {
  const env = {};
  const smart_fs = new SmartFs(env, { adapter: SmartFsTestAdapter });

  // Setup in-memory structure
  await smart_fs.adapter.mkdir('.');
  await smart_fs.adapter.write('.gitignore', '# comment\nfoo\nbar/\n*.log');
  await smart_fs.adapter.mkdir('subfolder');
  await smart_fs.adapter.write('subfolder/.scignore', '# scignore comment\nbaz\n*.tmp');
  // In an even deeper folder
  await smart_fs.adapter.mkdir('subfolder/deeper');

  // Include parents = true so we actually load from '.' and 'subfolder'
  const patterns = await load_ignore_patterns_smart(smart_fs, 'subfolder/deeper', true);

  // .gitignore => [ "**/foo", "**/foo/**", "**/bar", "**/bar/**", "**/*.log" ]
  // .scignore => [ "**/baz", "**/baz/**", "**/*.tmp" ]

  assert.ok(patterns.includes('**/foo'));
  assert.ok(patterns.includes('**/foo/**'));
  assert.ok(patterns.includes('**/bar'));
  assert.ok(patterns.includes('**/bar/**'));
  assert.ok(patterns.includes('**/*.log'));
  assert.ok(patterns.includes('**/baz'));
  assert.ok(patterns.includes('**/baz/**'));
  assert.ok(patterns.includes('**/*.tmp'));
});

test('is_text_file() returns true for no extension known text files', () => {
  assert.equal(is_text_file('Dockerfile'), true);
  assert.equal(is_text_file('Appfile'), true);
  assert.equal(is_text_file('Matchfile'), true);
  assert.equal(is_text_file('Deliverfile'), true);
  assert.equal(is_text_file('Gymfile'), true);
});

test('should match absolute paths', () => {
  const patterns = ['**/community-actions/README.md'];
  assert.equal(should_ignore("C:/Users/brian/Documents/community-actions/README.md", patterns), true);
});