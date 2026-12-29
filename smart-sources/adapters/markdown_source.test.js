import test from 'node:test';
import assert from 'node:assert/strict';
import { MarkdownSourceContentAdapter } from './markdown_source.js';

const create_adapter = () => new MarkdownSourceContentAdapter({
  data: {},
  env: { settings: { smart_sources: {} } },
  collection: { fs: {} },
  file: { stat: {} },
});

function add_block_interface(item) {
  Object.defineProperties(item, {
    blocks_initialized: {
      get() { return Boolean(this.data.blocks); },
    },
    block_keys: {
      get() { return Object.keys(this.data.blocks || {}); },
    },
  });
  item.get_block_lines = function get_block_lines(sub_key) {
    return this.data.blocks?.[sub_key];
  };
  return item;
}

test('get_metadata merges frontmatter and inline tags', async () => {
  const adapter = create_adapter();
  const content = `---\ntags: [front]\n---\nbody with #inline`;
  const metadata = await adapter.get_metadata(content);
  assert.deepEqual(metadata.tags.sort(), ['#front', '#inline']);
});

test('get_links keeps the literal embedded Bases link', async () => {
  const adapter = create_adapter();
  const links = await adapter.get_links('![[table.base#Current]]');

  assert.equal(links.length, 1);
  assert.equal(links[0].target, 'table.base#Current');
  assert.equal(links[0].embedded, true);
});

test('init queues Markdown sources missing the current outlink version', async () => {
  const stale_source = {
    file_type: 'md',
    data: {},
    queue_import() { this.import_queued = true; },
  };
  const current_source = {
    file_type: 'md',
    data: { outlinks_version: 2 },
    queue_import() { this.import_queued = true; },
  };
  const collection = {
    fs_items_initialized: Date.now(),
    items: { stale_source, current_source },
  };

  await MarkdownSourceContentAdapter.init_items(collection);

  assert.equal(stale_source.import_queued, true);
  assert.ok(!current_source.import_queued);
});

test('import rebuilds unchanged source outlinks when the migration version is missing', async () => {
  const content = '[[Current.md]]';
  const item = add_block_interface({
    data: {
      blocks: { '#': [1, 1] },
      outlinks: [{ target: 'STALE-CACHED-ROW.md' }],
      last_read: { hash: 'old', at: 1 },
      last_import: {
        hash: 'old',
        at: 2,
        mtime: 10,
        size: content.length,
      },
    },
    env: { settings: { smart_sources: {} } },
    collection: {
      fs: { read: async () => content },
    },
    file_path: 'Path/Note.md',
    file: { stat: { mtime: 10, size: content.length } },
    mtime: 10,
    size: content.length,
    vec: [1],
    blocks: [],
    block_collection: { get: () => ({ lines: [1, 1] }) },
    async parse_content() { this.block_parse_called = true; },
    queue_save() { this.save_queued = true; },
    queue_embed() { this.embed_queued = true; },
    should_embed: false,
  });
  const adapter = new MarkdownSourceContentAdapter(item);

  await adapter.import();

  assert.deepEqual(item.data.outlinks.map(link => link.target), ['Current.md']);
  assert.equal(item.data.outlinks_version, 2);
  assert.equal(item.block_parse_called, true);
  assert.equal(item.save_queued, true);
});

test('empty Markdown completes the outlink migration and removes stale blocks', async () => {
  const stale_block = {
    key: 'Path/Empty.md#',
    data: {
      lines: [1, 1],
      outlinks: [{ target: 'STALE-CACHED-ROW.md' }],
    },
    get lines() { return this.data.lines; },
    queue_save() { this.save_queued = true; },
  };
  const item = add_block_interface({
    data: {
      blocks: { '#': [1, 1] },
      outlinks: [{ target: 'STALE-CACHED-ROW.md' }],
      last_read: { hash: 'old', at: 1 },
      last_import: {
        hash: 'old',
        at: 2,
        mtime: 10,
        size: 1,
      },
    },
    env: { settings: { smart_sources: {} } },
    collection: {
      fs: { read: async () => '' },
    },
    file_path: 'Path/Empty.md',
    file: { stat: { mtime: 10, size: 0 } },
    mtime: 10,
    size: 0,
    vec: [1],
    block_collection: {
      get: () => stale_block,
    },
    get blocks() {
      return this.data.blocks ? [stale_block] : [];
    },
    async parse_content(content) {
      assert.equal(content, '');
      this.blocks.forEach(block => {
        block.deleted = true;
        block.queue_save();
      });
      this.data.blocks = {};
    },
    queue_save() { this.save_queued = true; },
    queue_embed() { this.embed_queued = true; },
    should_embed: false,
  });
  const adapter = new MarkdownSourceContentAdapter(item);

  await adapter.import();

  assert.deepEqual(item.data.outlinks, []);
  assert.deepEqual(item.data.metadata, {});
  assert.deepEqual(item.data.blocks, {});
  assert.equal(item.data.outlinks_version, 2);
  assert.equal(stale_block.deleted, true);
  assert.equal(stale_block.save_queued, true);
  assert.equal(item.save_queued, true);
});

test('import prepares source embed input from content already read', async () => {
  const content = '# Heading\nSource content';
  let read_count = 0;
  let received_embed_content;
  const item = add_block_interface({
    data: {},
    env: { settings: { smart_sources: {} } },
    collection: {
      fs: {
        async read() {
          read_count += 1;
          return content;
        },
      },
    },
    file_path: 'Path/Note.md',
    path: 'Path/Note.md',
    file: { stat: { mtime: 10, size: content.length } },
    mtime: 10,
    size: content.length,
    vec: null,
    blocks: [],
    block_collection: { get: () => null },
    async parse_content() {},
    queue_save() { this.save_queued = true; },
    queue_embed() { this._queue_embed = true; },
    async get_embed_input(next_content) {
      received_embed_content = next_content;
      this._embed_input = `Path > Note:\n${next_content}`;
      return this._embed_input;
    },
    should_embed: true,
  });
  const adapter = new MarkdownSourceContentAdapter(item);

  await adapter.import({ refresh: true });

  assert.equal(read_count, 1);
  assert.equal(received_embed_content, content);
  assert.equal(item._embed_input, `Path > Note:\n${content}`);
  assert.equal(item._queue_embed, true);
});
