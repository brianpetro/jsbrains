import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartBlock } from './smart_block.js';

test('SmartBlock.filter uses source metadata for frontmatter include/exclude', () => {
  const block = {
    key: 'notes/demo.md#h1',
    source: { metadata: { type: 'Feature', labels: ['Core', 'Docs'] } },
  };

  assert.equal(SmartBlock.prototype.filter.call(block, {
    key_includes: '#h1',
    frontmatter: {
      include: [{ key: 'type', value: 'feature' }],
      exclude: [{ key: 'type', value: 'draft' }],
    },
  }), true);

  assert.equal(SmartBlock.prototype.filter.call(block, {
    frontmatter: {
      include: [{ key: 'labels', value: 'docs' }],
    },
  }), true);

  assert.equal(SmartBlock.prototype.filter.call(block, {
    frontmatter: {
      include: [{ key: 'labels', value: 'missing' }],
    },
  }), false);
});
