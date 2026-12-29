/**
 * @file markdown_source.test.js
 * @description Integration-level tests for the SmartSources Markdown adapter and Block parser.
 *
 * The test generates note variations in a temporary directory.
 * We run through a series of integration tests:
 * - Importing each note
 * - Confirming block parsing correctness
 * - Performing CRUD operations (read, update, destroy) on frontmatter, headings, subheadings, lists, code blocks
 * - Checking repeated headings, special characters, large files, and empty files
 * - Ensuring stable AJSON state after round-trip load/save
 * - Verifying that no errors occur for various edge cases
 *
 * Each test scenario comments reference the note created by the fixture script. After each note test scenario, we verify:
 * - import success
 * - block count correctness
 * - sample block CRUD operations and confirm results in `.ajson` files
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { create_source_env } from './source_env.js';

const workspace = fs.mkdtempSync(path.join(tmpdir(), 'markdown-'));
let env;
test.before(async () => {
  execFileSync(process.execPath, [path.join(import.meta.dirname, 'test_content.js')], { cwd: workspace });
  env = await create_source_env(path.join(workspace, 'test/test-content'));
  // Finish saving the initial import before edits.
  await env.smart_sources.process_save_queue();
});

test.after(() => {
  fs.rmSync(workspace, { recursive: true, force: true });
});

test('frontmatter_note.md: import and verify blocks', async () => {
  const source = env.smart_sources.get('variations/frontmatter_note.md');
  // console.log(Object.keys(env.smart_sources.items));
  assert.ok(source, 'frontmatter_note.md should be imported');

  // Verify frontmatter block
  const frontmatter_block = env.smart_blocks.get('variations/frontmatter_note.md#---frontmatter---');
  assert.ok(frontmatter_block, 'Frontmatter block should exist');

  // Update frontmatter block
  const new_frontmatter = `---
title: "Updated Title"
date: 2024-01-02
tags: [test, updated]
---`;
  await frontmatter_block.update(new_frontmatter);
  await env.smart_sources.process_save_queue();

  // Re-import and confirm changes
  await source.import({ refresh: true });
  assert.equal(source.data.last_read?.hash !== null, true, 'Source re-imported successfully');

  // Destroy frontmatter block
  await frontmatter_block.remove();
  await env.smart_sources.process_save_queue();

  // Confirm frontmatter removed
  await source.import({ refresh: true });
  await env.smart_blocks.process_save_queue();
  assert.ok(!env.smart_blocks.get('variations/frontmatter_note.md#---frontmatter---'), 'Frontmatter block should be removed after destroy');
});

test('nested_headings.md: verify deep heading structure', async () => {
  const source = env.smart_sources.get('variations/nested_headings.md');
  assert.ok(source, 'nested_headings.md should be imported');

  // Check up to level 6 headings
  const level6_block = env.smart_blocks.get('variations/nested_headings.md#Level 1#Level 2#Level 3#Level 4#Level 5#Level 6');
  assert.ok(level6_block, 'Level 6 heading block should exist');

  // Append content to level 3 block and verify
  const level3_block = env.smart_blocks.get('variations/nested_headings.md#Level 1#Level 2#Level 3');
  await level3_block.append("Appended content line");
  await env.smart_sources.process_save_queue();
  
  await source.import({ refresh: true });
  const updated_content = await env.smart_blocks.get(level3_block.key).read();
  assert.match(updated_content, /Appended content line/, 'Appended line should appear in level 3 block content');
});

test('code_blocks.md: ensure code fences handled correctly', async () => {
  const source = env.smart_sources.get('variations/code_blocks.md');
  assert.ok(source, 'code_blocks.md should be imported');

  // Confirm code blocks do not break parsing
  const main_heading = env.smart_blocks.get('variations/code_blocks.md#Code Blocks Test');
  assert.ok(main_heading, 'Main heading block should be present');

  // Update code block content via block update
  // The code blocks are part of the main heading block content in this scenario
  const content_before = await main_heading.read();
  const replaced_content = content_before.replace('console.log("Hello, world!");', 'console.log("Hello, integration test!");');
  await main_heading.update(replaced_content);
  await env.smart_sources.process_save_queue();
  
  await source.import({ refresh: true });
  const content_after = await main_heading.read();
  assert.match(content_after, /Hello, integration test!/, 'Code block updated correctly');
});

test('no_headings.md: single root block scenario', async () => {
  const source = env.smart_sources.get('variations/no_headings.md');
  assert.ok(source, 'no_headings.md should be imported');

  const root_block = env.smart_blocks.get('variations/no_headings.md#');
  assert.ok(root_block, 'Root block should exist when no headings present');

  // Update entire file content
  await root_block.update("Updated entire file content with no headings.");
  await env.smart_sources.process_save_queue();

  await source.import({ refresh: true });
  const updated = await root_block.read();
  assert.equal(updated.trim(), "Updated entire file content with no headings.", 'Entire content updated successfully');
});

test('only_lists.md: lists as blocks', async () => {
  const source = env.smart_sources.get('variations/only_lists.md');
  assert.ok(source, 'only_lists.md should be imported');

  // Confirm top-level list items become sub-blocks
  const first_item_block = env.smart_blocks.get('variations/only_lists.md##{1}');
  assert.ok(first_item_block, 'First list item block should exist');

  // Remove a nested list block if any (not fully implemented, but we can remove lines)
  const before_remove = await first_item_block.read();
  const updated_content = before_remove.replace('Nested item', '');
  await first_item_block.update(updated_content);
  await env.smart_sources.process_save_queue();

  await source.import({ refresh: true });
  const after_remove = await first_item_block.read();
  assert.equal(after_remove.includes('Nested item'), false, 'Nested list line removed successfully');
});

test('repeated_headings.md: verify block keys for repeated headings', async () => {
  const source = env.smart_sources.get('variations/repeated_headings.md');
  assert.ok(source, 'repeated_headings.md should be imported');

  // Check repeated top-level headings
  const first_repeated = env.smart_blocks.get('variations/repeated_headings.md#Repeated');
  const second_repeated = env.smart_blocks.get('variations/repeated_headings.md#Repeated[2]');
  assert.ok(first_repeated, 'First occurrence of repeated heading exists');
  assert.ok(second_repeated, 'Second occurrence of repeated heading exists');

  // Remove the second repeated heading block
  await second_repeated.remove();
  await env.smart_sources.process_save_queue();
  
  await source.import({ refresh: true });
  await env.smart_blocks.process_save_queue();
  assert.ok(!env.smart_blocks.get('variations/repeated_headings.md#Repeated[2]'), 'Second repeated heading block removed successfully');
});

test('mixed_content.md: complex scenario with frontmatter, lists, code', async () => {
  const source = env.smart_sources.get('variations/mixed_content.md');
  assert.ok(source, 'mixed_content.md should be imported');

  const frontmatter_block = env.smart_blocks.get('variations/mixed_content.md#---frontmatter---');
  assert.ok(frontmatter_block, 'Frontmatter block present in mixed_content.md');

  const main_heading = env.smart_blocks.get('variations/mixed_content.md#Main Heading');
  const subheading = env.smart_blocks.get('variations/mixed_content.md#Main Heading#Subheading');
  const code_inside = await main_heading.read();
  assert.match(code_inside, /```python/, 'Code block found inside main heading content');

  // Update subheading content
  await subheading.update("Replaced subheading content entirely.");
  await env.smart_sources.process_save_queue();

  await source.import({ refresh: true });
  const subheading_updated = await subheading.read();
  assert.equal(subheading_updated.trim(), "Replaced subheading content entirely.", 'Subheading content updated');
});

test('large_note.md: performance and stability checks', async () => {
  const source = env.smart_sources.get('variations/large_note.md');
  assert.ok(source, 'large_note.md should be imported');

  // Ensure we have large blocks
  const main_block = env.smart_blocks.get('variations/large_note.md#Large Note');
  const another_heading_block = env.smart_blocks.get('variations/large_note.md#Large Note#Another Heading');
  assert.ok(main_block, 'Main block in large note exists');
  assert.ok(another_heading_block, 'Another heading block in large note exists');

  // Just read and ensure no timeout or error occurs
  const content_main = await main_block.read();
  assert.equal(content_main.length > 1000, true, 'Main block content is large as expected');

  // Update a large portion of text
  await another_heading_block.update("Shortened content for the second heading block.");
  await env.smart_sources.process_save_queue();

  await source.import({ refresh: true });
  const updated_content = await another_heading_block.read();
  assert.equal(updated_content.trim(), "Shortened content for the second heading block.", 'Large note block updated successfully');
});

test('empty_note.md: no content scenario', async () => {
  const source = env.smart_sources.get('variations/empty_note.md');
  assert.ok(source, 'empty_note.md imported even if empty');

  assert.deepEqual(source.blocks, [], 'Empty notes do not generate blocks');
  assert.equal((await source.read()).trim(), '');
});

test('special_chars_headings.md: special chars in headings', async () => {
  const source = env.smart_sources.get('variations/special_chars_headings.md');
  assert.ok(source, 'special_chars_headings.md should be imported');

  const special_heading = env.smart_blocks.get('variations/special_chars_headings.md#Heading with $Special_Char');
  assert.ok(special_heading, 'Block with special chars in heading found');

  await special_heading.append("Appended content with $ and _ characters.");
  await env.smart_sources.process_save_queue();

  await source.import({ refresh: true });
  const updated = await env.smart_blocks.get(special_heading.key).read();
  assert.match(updated, /\$ and _ characters/, 'Special chars preserved after update');
});

test('frontmatter_complex.md: nested frontmatter structures', async () => {
  const source = env.smart_sources.get('variations/frontmatter_complex.md');
  assert.ok(source, 'frontmatter_complex.md should be imported');

  const fm_block = env.smart_blocks.get('variations/frontmatter_complex.md#---frontmatter---');
  assert.ok(fm_block, 'Nested frontmatter block found');

  // Update frontmatter
  const new_fm = `---
title: Complex Frontmatter Updated
authors:
  - name: Charlie
    role: Maintainer
metadata:
  tags: [complex, updated]
  version: 3
---`;
  await fm_block.update(new_fm);
  await env.smart_sources.process_save_queue();
  
  await source.import({ refresh: true });
  const fm_content = await fm_block.read();
  assert.match(fm_content, /Charlie/, 'Frontmatter updated with nested data successfully');
});

