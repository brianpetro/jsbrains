import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartSource } from '../smart_source.js';

test('V2 block interface remains backed by data.blocks', () => {
  const source = Object.create(SmartSource.prototype);
  source.data = {
    key: 'Notes/Test.md',
    blocks: {
      '#Heading': [1, 3],
    },
  };

  assert.equal(source.blocks_initialized, true);
  assert.deepEqual(source.block_keys, ['#Heading']);
  assert.equal(source.has_block('#Heading'), true);
  assert.deepEqual(source.get_block_lines('#Heading'), [1, 3]);

  source.replace_blocks({
    '#Next': [4, 5],
  });

  assert.deepEqual(source.data.blocks, {
    '#Next': [4, 5],
  });
});
