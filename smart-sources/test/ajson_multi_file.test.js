import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { NodeFsSmartFsAdapter } from 'smart-file-system/adapters/node_fs.js';
import { create_source_env } from './source_env.js';

let env_path;
let env;
test.beforeEach(async () => {
  env_path = fs.mkdtempSync(path.join(tmpdir(), 'ajson-'));
  const fixtures = path.join(import.meta.dirname, 'test-content');
  for (const file of fs.readdirSync(fixtures).filter(name => name.endsWith('.md'))) {
    fs.copyFileSync(path.join(fixtures, file), path.join(env_path, file));
  }
  env = await create_source_env(env_path);
});

test.afterEach(() => {
  fs.rmSync(env_path, { recursive: true, force: true });
});

/**
 * Test Case 1: Import and Save Sources from Existing Markdown Files
 *
 * This test initializes the environment and imports markdown files from test-content.
 * It then processes import queue and save queue, verifying that `.ajson` files are created.
 */
test('Import and save sources from markdown files', async () => {
  const sources = env.smart_sources;
  const fs = sources.data_fs;

  const expected_sources = [
    'my_source.md',
    'append_source.md', 
    'source_to_delete.md',
    'source_with_blocks.md'
  ];

  for (const source_name of expected_sources) {
    assert.ok(sources.get(source_name), `${source_name} should be imported`);
  }

  Object.values(sources.items).forEach(item => item.queue_save());
  
  await sources.process_save_queue();

  const expected_files = expected_sources.map(name => name.replace('.md', '_md.ajson'));
  
  for (const file_name of expected_files) {
    const data_path = `${sources.data_dir}/${file_name}`;
    
    assert.ok(await fs.exists(data_path), `Data file ${file_name} should exist`);
    const content = await fs.read(data_path);
    assert.match(content, /"smart_sources:/, `AJSON content for ${file_name} should contain a SmartSource entry`);
  }
});

/**
 * Test Case 3: Update and Delete Sources, Verify AJSON Updates
 *
 * This test updates a source, queues a save, and checks that the .ajson file reflects the changes.
 * It also deletes a source and verifies its AJSON tombstone.
 */
test('Update and delete sources, verify AJSON updates', async () => {
  const sources = env.smart_sources;
  const fs = sources.data_fs;

  await sources.process_save_queue();

  // Update append_source.md by changing a data field
  const append_source = sources.get('append_source.md');
  assert.ok(append_source, 'append_source.md should exist before update');
  append_source.update_data({ updated_field: 'new_value' });
  append_source.queue_save();
  await sources.process_save_queue();

  const append_path = `${sources.data_dir}/append_source_md.ajson`;
  assert.equal(await fs.exists(append_path), true, 'append_source_md.ajson should still exist after update');
  const append_content = await fs.read(append_path);
  assert.match(append_content, /"updated_field":"new_value"/, 'AJSON should contain updated field for append_source.md');

  // Delete source_to_delete.md and verify removal
  const source_to_delete = sources.get('source_to_delete.md');
  assert.ok(source_to_delete, 'source_to_delete.md should exist before deletion');
  source_to_delete.delete();
  await sources.process_save_queue();

  const delete_path = `${sources.data_dir}/source_to_delete_md.ajson`;
  const deleted = await fs.read(delete_path);
  assert.match(deleted, /"smart_sources:source_to_delete\.md":\s*null,\s*$/, 'Deletion should append a tombstone');
  assert.ok(!sources.get('source_to_delete.md'));
});

/**
 * Test Case 4: Ensure Blocks Are Reflected in AJSON
 *
 * Verify that when blocks are imported and saved, the corresponding block entries appear
 * in the .ajson file. We will also check that removing a block updates the AJSON accordingly.
 */
test('Blocks reflect in AJSON and block removal updates AJSON', async () => {
  const sources = env.smart_sources;
  const blocks = env.smart_blocks;
  const fs = sources.data_fs;

  const source_with_blocks = sources.get('source_with_blocks.md');
  await source_with_blocks.import();
  
  assert.ok(source_with_blocks.data.blocks, 'source should have blocks');
  
  source_with_blocks.queue_save();
  await sources.process_save_queue();
  
  const swb_path = `${sources.data_dir}/source_with_blocks_md.ajson`;
  const file_content = await fs.read(swb_path);
  assert.ok(file_content, 'AJSON file should exist and be readable');
  assert.match(file_content, /"blocks":\s*({[\s\S]*?})/, 'AJSON content should contain blocks object');

  const swb_source = sources.get('source_with_blocks.md');
  const block_keys = Object.keys(swb_source.data.blocks);
  const block_to_delete_key = block_keys[0];
  const block_to_delete = blocks.get(`source_with_blocks.md${block_to_delete_key}`);

  assert.ok(block_to_delete, 'Block to delete should exist before removal');
  block_to_delete.delete();
  await blocks.process_save_queue();

  const updated_content = await fs.read(swb_path);
  const deleted_key = JSON.stringify('smart_blocks:' + block_to_delete.key);
  assert.ok(updated_content.includes(deleted_key + ': null,'), 'Deleted block entry should be null in AJSON');
});

/**
 * Test Case 5: Confirm No Re-Import Needed After Loading from AJSON
 *
 * This test ensures that after loading items from AJSON, we do not need to re-import from markdown.
 * If no changes have occurred, the items should remain loaded and stable.
 */
test('No re-import needed if no changes after loading from AJSON', async t => {
  const sources = env.smart_sources;

  await sources.process_save_queue();

  // Each source is checked on load. Unchanged files should use the persisted data.
  const read = t.mock.method(NodeFsSmartFsAdapter.prototype, 'read');
  const reloaded = await create_source_env(env_path);
  const paths = read.mock.calls.map(call => call.arguments[0]);
  assert.ok(paths.some(path => path.endsWith('.ajson')));
  assert.deepEqual(paths.filter(path => path.endsWith('.md')), []);
  const { smart_sources } = reloaded;
  assert.ok(smart_sources.get('my_source.md')?.data.last_import?.hash);
  assert.deepEqual(smart_sources.keys.filter(key => smart_sources.get(key)._queue_import), []);
});

/**
 * Test Case 6: Verify SmartBlock Format in AJSON Files
 * 
 * This test ensures that blocks are saved in the correct format in AJSON files,
 * with lines starting with "smart_blocks:" for block entries.
 */
test('Verify SmartBlock format in AJSON files', async () => {
  const sources = env.smart_sources;
  const fs = sources.data_fs;

  // Get source with blocks and ensure it's imported
  const source_with_blocks = sources.get('source_with_blocks.md');
  await source_with_blocks.import();
  
  // Queue save and process
  source_with_blocks.queue_save();
  await sources.process_save_queue();

  // Verify AJSON content and format
  const swb_path = `${sources.data_dir}/source_with_blocks_md.ajson`;
  assert.equal(await fs.exists(swb_path), true, 'source_with_blocks_md.ajson should exist');
  
  const ajson_content = await fs.read(swb_path);
  
  // Check for SmartBlock entries
  assert.match(ajson_content, /"smart_blocks:/, 'AJSON should contain SmartBlock entries');
  
  // Split content into lines and verify block format
  const lines = ajson_content.split('\n');
  const block_lines = lines.filter(line => line.includes('"smart_blocks:'));
  
  assert.equal(block_lines.length > 0, true, 'Should have at least one SmartBlock entry');
  
  // Verify each block line format
  block_lines.forEach(line => {
    assert.match(line, /^"smart_blocks:[^"]+":/, 'Each block entry should start with "smart_blocks:" followed by an identifier');
    assert.match(line, /"class_name":"SmartBlock"/, 'Each block entry should contain class_name field');
  });

  // Verify source references its blocks
  const source_line = lines.find(line => line.includes('"smart_sources:'));
  assert.match(source_line, /"blocks":\s*{/, 'Source should reference blocks in its data');
});

/**
 * Test Case 7: Load sources and blocks from existing AJSON files
 *
 * This test ensures that sources and blocks are correctly loaded from AJSON files.
 */
test('Load sources and blocks from existing AJSON files', async () => {
  const reloaded = await create_source_env(env_path, { prevent_import_on_load: true });
  const { smart_sources: sources, smart_blocks: blocks } = reloaded;

  // Verify sources are loaded
  const source_with_blocks = sources.get('source_with_blocks.md');
  assert.ok(source_with_blocks, 'source_with_blocks.md should be loaded');
  assert.ok(source_with_blocks.data.blocks['#Source With Blocks'], 'source_with_blocks.md should have correct block references');
  assert.ok(source_with_blocks.data.blocks['#Source With Blocks#{1}'], 'source_with_blocks.md should have correct block references');
  assert.ok(source_with_blocks.data.blocks['#Source With Blocks#Section 1'], 'source_with_blocks.md should have correct block references');
  assert.ok(source_with_blocks.data.blocks['#Source With Blocks#Section 2'], 'source_with_blocks.md should have correct block references');

  // Verify blocks are loaded
  const block1 = blocks.get('source_with_blocks.md#Source With Blocks#{1}');
  const block2 = blocks.get('source_with_blocks.md#Source With Blocks#Section 1');
  const block3 = blocks.get('source_with_blocks.md#Source With Blocks#Section 2');
  
  assert.ok(block1, 'block1 should be loaded');
  assert.ok(block2, 'block2 should be loaded');
  assert.ok(block3, 'block3 should be loaded');
});
