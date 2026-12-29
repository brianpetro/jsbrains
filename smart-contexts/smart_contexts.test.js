import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartContexts } from './smart_contexts.js';

test('process_load_queue migrates legacy rows merged into existing items', async () => {
  const item = {
    data: {
      context_items: {},
      exclusions: {},
    },
    queue_save_calls: 0,
    queue_save() {
      this.queue_save_calls += 1;
    },
  };
  const scope = {
    items: {
      Current: item,
    },
    data_adapter: {
      async process_load_queue() {
        item.data.context_items['notes/a.md'] = {
          key: 'notes/a.md',
          exclude: true,
        };
      },
    },
  };

  await SmartContexts.prototype.process_load_queue.call(scope);

  assert.equal('notes/a.md' in item.data.context_items, false);
  assert.partialDeepStrictEqual(item.data.exclusions['notes/a.md'], {
    key: 'notes/a.md',
    kind: 'source',
    source_path: 'notes/a.md',
    exclude: true,
  });
  assert.equal(item.queue_save_calls, 1);
});

test('process_load_queue does not queue unchanged contexts', async () => {
  const item = {
    data: {
      context_items: {
        'notes/a.md': {
          key: 'notes/a.md',
        },
      },
      exclusions: {},
    },
    queue_save_calls: 0,
    queue_save() {
      this.queue_save_calls += 1;
    },
  };
  const scope = {
    items: {
      Current: item,
    },
    data_adapter: {
      async process_load_queue() {},
    },
  };

  await SmartContexts.prototype.process_load_queue.call(scope);

  assert.equal(item.queue_save_calls, 0);
});
