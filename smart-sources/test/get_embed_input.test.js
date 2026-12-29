import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartBlock } from 'smart-blocks/smart_block.js';
import { parse_markdown_blocks } from 'smart-blocks/parsers/markdown.js';
import { create_actions_proxy } from 'smart-collections/utils/create_actions_proxy.js';
import { DataContentAdapter } from '../adapters/data_content.js';
import { MarkdownSourceContentAdapter } from '../adapters/markdown_source.js';
import { TextSourceContentAdapter } from '../adapters/text.js';
import { source_data_get_embed_input } from '../actions/get_embed_input/data.js';
import { source_markdown_get_embed_input } from '../actions/get_embed_input/markdown.js';
import { source_text_get_embed_input } from '../actions/get_embed_input/text.js';
import smart_source_config, { SmartSource } from '../smart_source.js';

test('get_embed_input delegates to the adapter-selected action', async () => {
  const action_key = 'source_markdown_get_embed_input';
  const source_adapter = { embed_input_action_key: action_key };
  const content = 'staged content';
  let received_params;
  const source = {
    key: 'Notes/Example.md',
    source_adapter,
  };
  source.actions = create_actions_proxy(source, [{
    [action_key]: {
      async action(params) {
        assert.equal(this, source);
        assert.equal(this.source_adapter, source_adapter);
        received_params = params;
        return 'embed input';
      },
    },
  }]);

  const result = await SmartSource.prototype.get_embed_input.call(source, content);

  assert.equal(result, 'embed input');
  assert.deepEqual(received_params, { content });
});

test('get_embed_input rejects a missing adapter action key', async () => {
  await assert.rejects(
    SmartSource.prototype.get_embed_input.call({
      key: 'Notes/Example.md',
      source_adapter: {},
      actions: {},
    }),
    { message: 'SmartSource.get_embed_input: missing embed_input_action_key for Notes/Example.md' },
  );
});

test('get_embed_input rejects a missing configured action', async () => {
  await assert.rejects(
    SmartSource.prototype.get_embed_input.call({
      key: 'Notes/Example.md',
      source_adapter: {
        embed_input_action_key: 'source_markdown_get_embed_input',
      },
      actions: {},
    }),
    { message: 'SmartSource.get_embed_input: missing action "source_markdown_get_embed_input" for Notes/Example.md' },
  );
});

test('get_embed_input preserves action errors and intentionally empty output', async () => {
  const action_error = new Error('action failed');
  const source_adapter = {
    embed_input_action_key: 'source_markdown_get_embed_input',
  };
  const failing_source = {
    key: 'Notes/Failing.md',
    source_adapter,
    actions: {
      async source_markdown_get_embed_input() {
        throw action_error;
      },
    },
  };

  await assert.rejects(
    SmartSource.prototype.get_embed_input.call(failing_source),
    error => error === action_error,
  );

  const empty_source = {
    key: 'Bases/Projects.base',
    source_adapter,
    actions: {
      async source_markdown_get_embed_input() {
        return '';
      },
    },
  };
  assert.equal(await SmartSource.prototype.get_embed_input.call(empty_source), '');
});

test('text and data source actions delegate through the action registry', async () => {
  for (const action of [source_text_get_embed_input, source_data_get_embed_input]) {
    const params = { content: 'content' };
    let received_params;
    const source = {};
    source.actions = create_actions_proxy(source, [{
      source_markdown_get_embed_input: {
        async action(next_params) {
          assert.equal(this, source);
          received_params = next_params;
          return 'registry override';
        },
      },
    }]);

    const result = await action.call(source, params);

    assert.equal(result, 'registry override');
    assert.equal(received_params, params);
  }
});

test('markdown source action consumes inclusive one-based exclusion ranges', async () => {
  const source = {
    _embed_input: null,
    path: 'Folder/Note.md',
    excluded_lines: [[2, 2]],
    collection: {
      embed_model: {
        model: {
          data: { max_tokens: 100 },
        },
      },
    },
    async read() {
      return 'keep\nremove\nkeep too';
    },
  };

  const result = await source_markdown_get_embed_input.call(source);

  assert.equal(result, 'Folder > Note:\nkeep\nkeep too');
  assert.equal(source._embed_input, result);
});

test('source adapter keys resolve to registered type-specific actions', () => {
  assert.equal(
    MarkdownSourceContentAdapter.embed_input_action_key,
    'source_markdown_get_embed_input',
  );
  assert.equal(
    TextSourceContentAdapter.embed_input_action_key,
    'source_text_get_embed_input',
  );
  assert.equal(
    DataContentAdapter.embed_input_action_key,
    'source_data_get_embed_input',
  );
  assert.equal(
    smart_source_config.actions.source_markdown_get_embed_input,
    source_markdown_get_embed_input,
  );
  assert.equal(
    smart_source_config.actions.source_text_get_embed_input,
    source_text_get_embed_input,
  );
  assert.equal(
    smart_source_config.actions.source_data_get_embed_input,
    source_data_get_embed_input,
  );
});

test('markdown source action refreshes cached input from supplied content', async () => {
  let read_count = 0;
  const source = {
    _embed_input: 'Folder > Note:\nOld content',
    path: 'Folder/Note.md',
    excluded_lines: [],
    collection: {
      embed_model: {
        model: {
          data: { max_tokens: 100 },
        },
      },
    },
    async read() {
      read_count += 1;
      return 'Read content';
    },
  };

  const result = await source_markdown_get_embed_input.call(source, {
    content: 'New content',
  });

  assert.equal(result, 'Folder > Note:\nNew content');
  assert.equal(read_count, 0);
});


function create_markdown_source(content, excluded_headings = []) {
  const source = Object.create(SmartSource.prototype);
  source.data = { key: 'Folder/Note.md' };
  source.read = async () => content;
  const source_collection = { excluded_headings };
  const blocks = Object.entries(parse_markdown_blocks(content).blocks).map(([sub_key, lines]) => {
    const block = Object.create(SmartBlock.prototype);
    block.data = { key: source.key + sub_key, lines };
    block.env = { smart_sources: source_collection };
    block._source_override = source;
    return block;
  });
  Object.defineProperties(source, {
    blocks: { value: blocks },
    excluded: { value: false },
    collection: {
      value: { embed_model: { model: { data: { max_tokens: 100 } } } },
    },
  });
  return source;
}

test('markdown source action filters parsed parent and child ranges without removing the next sibling', async () => {
  const content = 'Intro\n# Private\nSecret\n## Child\nChild secret\n# Public\nPublic text';
  const source = create_markdown_source(content, ['Private']);

  assert.deepEqual(source.excluded_lines, [[2, 5], [3, 3], [4, 5], [5, 5]]);
  assert.equal(await source_markdown_get_embed_input.call(source), 'Folder > Note:\nIntro\n# Public\nPublic text');
  assert.equal(await source.read(), content);
});

for (const { name, content, expected } of [
  {
    name: 'first-line',
    content: '# Private\nSecret\n# Public\nKeep',
    expected: '# Public\nKeep',
  },
  {
    name: 'last-line',
    content: '# Public\nKeep\n# Private\nSecret',
    expected: '# Public\nKeep',
  },
  {
    name: 'disjoint',
    content: '# Private\nSecret\n# Public\nKeep\n# Hidden\nSecret too',
    expected: '# Public\nKeep',
  },
]) {
  test(`markdown source action removes ${name} excluded ranges with inclusive endpoints`, async () => {
    const source = create_markdown_source(content, ['Private', 'Hidden']);

    assert.equal(await source_markdown_get_embed_input.call(source), `Folder > Note:\n${expected}`);
  });
}

test('markdown source action preserves content and blank lines when no headings match', async () => {
  const content = '\nIntro\n\n# Public\nKeep\n';
  for (const excluded_headings of [[], ['Missing']]) {
    const source = create_markdown_source(content, excluded_headings);

    assert.deepEqual(source.excluded_lines, []);
    assert.equal(await source_markdown_get_embed_input.call(source), `Folder > Note:\n${content}`);
  }
});

test('markdown source action filters explicit content while replacing cached input without reading', async () => {
  const content = '# Private\nSecret\n# Public\nKeep';
  const source = create_markdown_source(content, ['Private']);
  source._embed_input = 'cached unfiltered input';
  source.read = async () => {
    throw new Error('read should not be called');
  };

  const result = await source_markdown_get_embed_input.call(source, { content });

  assert.equal(result, 'Folder > Note:\n# Public\nKeep');
  assert.equal(source._embed_input, result);
});

test('markdown source action removes excluded content before applying the model budget', async () => {
  const content = `# Private\n${'secret '.repeat(100)}\n# Public\nUseful content`;
  const source = create_markdown_source(content, ['Private']);
  source.collection.embed_model.model.data.max_tokens = 20;

  assert.equal(await source_markdown_get_embed_input.call(source), 'Folder > Note:\n# Public\nUseful content');
});

test('markdown source action retains path-only input when every content line is excluded', async () => {
  const source = create_markdown_source('# Private\nSecret', ['Private']);

  assert.equal(await source_markdown_get_embed_input.call(source), 'Folder > Note:\n');
});
