import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartSource } from '../smart_source.js';

test('read preserves default swallowed-error behavior', async () => {
  const read_error = new Error('read failed');
  const source = {
    key: 'Notes/Failure.md',
    async use_source_adapter(method, opts) {
      assert.equal(method, 'read');
      assert.deepEqual(opts, {});
      throw read_error;
    },
  };

  assert.equal(await SmartSource.prototype.read.call(source), '');
});

test('read preserves default nullish-to-empty behavior', async () => {
  for (const result of [null, undefined]) {
    const source = {
      key: 'Notes/Nullish.md',
      async use_source_adapter() {
        return result;
      },
    };

    assert.equal(await SmartSource.prototype.read.call(source), '');
  }
});

test('read throw_on_error preserves empty content and consumes the control option', async () => {
  let received_opts;
  const source = {
    key: 'Notes/Empty.md',
    async use_source_adapter(method, opts) {
      assert.equal(method, 'read');
      received_opts = opts;
      return '';
    },
  };

  const result = await SmartSource.prototype.read.call(source, {
    throw_on_error: true,
    render_output: true,
  });

  assert.equal(result, '');
  assert.deepEqual(received_opts, { render_output: true });
});

test('read throw_on_error rethrows adapter failures', async () => {
  const read_error = new Error('read failed');
  const source = {
    key: 'Notes/Failure.md',
    async use_source_adapter() {
      throw read_error;
    },
  };

  await assert.rejects(() => {
    return SmartSource.prototype.read.call(source, {
      throw_on_error: true,
    });
  }, err => err === read_error);
});

test('read throw_on_error treats nullish adapter results as failures', async () => {
  for (const result of [null, undefined]) {
    const source = {
      key: 'Notes/Nullish.md',
      async use_source_adapter() {
        return result;
      },
    };

    await assert.rejects(
      () => SmartSource.prototype.read.call(source, {
        throw_on_error: true,
      }),
      { message: 'No content returned while reading Notes/Nullish.md.' },
    );
  }
});
