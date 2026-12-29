import test from 'node:test';
import assert from 'node:assert/strict';
import { create_actions_proxy } from 'smart-collections/utils/create_actions_proxy.js';
import { BlockContentAdapter } from './adapters/_adapter.js';
import { MarkdownBlockContentAdapter } from './adapters/markdown_block.js';
import { block_markdown_get_embed_input } from './actions/get_embed_input/markdown.js';
import smart_block_config, { SmartBlock } from './smart_block.js';

test('read forwards params to the block adapter', async () => {
  const params = { this_file: 'Notes/Current.md' };
  let received_params;
  const block = {
    block_adapter: {
      async read(next_params) {
        received_params = next_params;
        return 'content';
      },
    },
  };

  const content = await SmartBlock.prototype.read.call(block, params);

  assert.equal(content, 'content');
  assert.equal(received_params, params);
});

test('block adapter requests source outlinks for the persisted line range', () => {
  let received_lines;
  const item = {
    data: { lines: [2, 4] },
    source: {
      source_adapter: {
        get_outlinks(lines) {
          received_lines = lines;
          return [{ target: 'Scoped.md', line: 3 }];
        },
      },
    },
  };
  const adapter = new BlockContentAdapter(item);

  assert.deepEqual(adapter.get_outlinks(), [{ target: 'Scoped.md', line: 3 }]);
  assert.deepEqual(received_lines, [2, 4]);
});

test('block adapter returns empty when block lines are missing', () => {
  const adapter = new BlockContentAdapter({ data: {} });

  assert.deepEqual(adapter.get_outlinks(), []);
});

test('block outlinks delegate to the active block adapter', () => {
  const expected = [{ target: 'Delegated.md' }];
  const block = {
    block_adapter: {
      get_outlinks() {
        return expected;
      },
    },
  };
  const get_outlinks = Object.getOwnPropertyDescriptor(SmartBlock.prototype, 'outlinks').get;

  assert.equal(get_outlinks.call(block), expected);
});


test('get_embed_input delegates to the adapter-selected action', async () => {
  const action_key = 'block_markdown_get_embed_input';
  const block_adapter = { embed_input_action_key: action_key };
  const content = 'staged content';
  let received_params;
  const block = {
    key: 'Notes/Example.md#Heading',
    block_adapter,
  };
  block.actions = create_actions_proxy(block, [{
    [action_key]: {
      async action(params) {
        assert.equal(this, block);
        assert.equal(this.block_adapter, block_adapter);
        received_params = params;
        return 'embed input';
      },
    },
  }]);

  const result = await SmartBlock.prototype.get_embed_input.call(block, content);

  assert.equal(result, 'embed input');
  assert.deepEqual(received_params, { content });
});

test('get_embed_input rejects a missing adapter action key', async () => {
  await assert.rejects(
    SmartBlock.prototype.get_embed_input.call({
      key: 'Notes/Example.md#Heading',
      block_adapter: {},
      actions: {},
    }),
    { message: 'SmartBlock.get_embed_input: missing embed_input_action_key for Notes/Example.md#Heading' },
  );
});

test('get_embed_input rejects a missing configured action', async () => {
  await assert.rejects(
    SmartBlock.prototype.get_embed_input.call({
      key: 'Notes/Example.md#Heading',
      block_adapter: {
        embed_input_action_key: 'block_markdown_get_embed_input',
      },
      actions: {},
    }),
    { message: 'SmartBlock.get_embed_input: missing action "block_markdown_get_embed_input" for Notes/Example.md#Heading' },
  );
});

test('get_embed_input preserves action errors and intentionally empty output', async () => {
  const action_error = new Error('action failed');
  const block_adapter = {
    embed_input_action_key: 'block_markdown_get_embed_input',
  };
  const failing_block = {
    key: 'Notes/Failing.md#Heading',
    block_adapter,
    actions: {
      async block_markdown_get_embed_input() {
        throw action_error;
      },
    },
  };

  await assert.rejects(
    SmartBlock.prototype.get_embed_input.call(failing_block),
    error => error === action_error,
  );

  const empty_block = {
    key: 'Bases/Projects.base#view/Empty',
    block_adapter,
    actions: {
      async block_markdown_get_embed_input() {
        return '';
      },
    },
  };
  assert.equal(await SmartBlock.prototype.get_embed_input.call(empty_block), '');
});

test('Markdown block adapter key resolves to the registered core action', () => {
  assert.equal(
    MarkdownBlockContentAdapter.embed_input_action_key,
    'block_markdown_get_embed_input',
  );
  assert.equal(
    smart_block_config.actions.block_markdown_get_embed_input,
    block_markdown_get_embed_input,
  );
});

test('staged block content is consumed only for the matching read hash', () => {
  const block = {
    _embed_input: 'old input',
    read_hash: 'hash-1',
    clear_staged_embed_content: SmartBlock.prototype.clear_staged_embed_content,
  };

  SmartBlock.prototype.stage_embed_content.call(block, 'Block content', 'hash-1');

  assert.equal(block._embed_input, '');
  assert.equal(
    SmartBlock.prototype.consume_staged_embed_content.call(block),
    'Block content',
  );
  assert.equal(block._staged_embed_content, null);

  SmartBlock.prototype.stage_embed_content.call(block, 'Stale content', 'hash-1');
  block.read_hash = 'hash-2';

  assert.equal(SmartBlock.prototype.consume_staged_embed_content.call(block), null);
  assert.equal(block._staged_embed_content, null);
});

test('strict attachment reads reject missing blocks while legacy callers retain their diagnostic', async () => {
  const block = { block_adapter: { read: async () => { throw new Error('BLOCK NOT FOUND: deleted'); } } };
  assert.equal(await SmartBlock.prototype.read.call(block), 'BLOCK NOT FOUND (run "Prune" to remove)');
  await assert.rejects(() => SmartBlock.prototype.read.call(block, { throw_on_error: true }), { message: 'BLOCK NOT FOUND: deleted' });
});

test('strict Markdown block reads preserve scope and propagate source read errors', async () => {
  const options = [];
  const adapter = new MarkdownBlockContentAdapter({
    key: 'Plan.md#Scope', line_start: 2, line_end: 3,
    source: { read: async params => { options.push(params); return 'outside\n# Scope\nselected\nSECRET'; } },
  });
  adapter.update_last_read = () => {};
  assert.equal(await adapter.read({ throw_on_error: true }), '# Scope\nselected');
  assert.deepEqual(options, [{ throw_on_error: true }]);
  adapter.item.source.read = async () => null;
  await assert.rejects(() => adapter.read({ throw_on_error: true }), { message: /BLOCK NOT FOUND/ });
  adapter.item.source.read = async () => { throw new Error('Source failed'); };
  await assert.rejects(() => adapter.read({ throw_on_error: true }), { message: 'Source failed' });
});
