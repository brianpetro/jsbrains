import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartSource } from '../smart_source.js';

test('SmartSource.filter applies frontmatter include/exclude after base filter', () => {
  const source = {
    key: 'notes/demo.md',
    metadata: { status: 'open', tags: ['alpha'] },
  };

  assert.equal(SmartSource.prototype.filter.call(source, {
    key_includes: 'demo',
    frontmatter: {
      include: [{ key: 'status', value: 'open' }],
      exclude: [{ key: 'status', value: 'closed' }],
    },
  }), true);

  assert.equal(SmartSource.prototype.filter.call(source, {
    key_includes: 'demo',
    frontmatter: {
      include: [{ key: 'status', value: 'open' }],
      exclude: [{ key: 'status', value: 'open' }],
    },
  }), false);

  assert.equal(SmartSource.prototype.filter.call(source, {
    key_includes: 'missing',
    frontmatter: {
      include: [{ key: 'status', value: 'open' }],
    },
  }), false);
});
