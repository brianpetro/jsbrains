import test from 'node:test';
import assert from 'node:assert/strict';
import context_items from './context_items.js';
import {
  SmartContext,
  migrate_legacy_context_item_exclusions,
} from './smart_context.js';

function create_env() {
  const smart_contexts = {
    item_class_name: 'SmartContext',
    queue_save_calls: 0,
    queue_save() {
      this.queue_save_calls += 1;
    },
    emit_event() {},
  };
  const env = {
    smart_contexts,
    config: {
      actions: {},
    },
    opts: {
      items: {},
    },
    create_env_getter(target) {
      target.env = this;
    },
  };
  return env;
}

test('migrate_legacy_context_item_exclusions moves exact source, folder, block, and external rows', () => {
  const data = {
    context_items: {
      'notes/a.md': {
        key: 'notes/a.md',
        exclude: true,
        d: 2,
      },
      notes: {
        key: 'notes',
        folder: true,
        exclude: true,
      },
      'notes/a.md#Heading': {
        key: 'notes/a.md#Heading',
        exclude: true,
      },
      'external:../../cache/a.md': {
        key: 'external:../../cache/a.md',
        exclude: true,
      },
    },
  };

  assert.deepEqual(migrate_legacy_context_item_exclusions(data), [
    'notes/a.md',
    'notes',
    'notes/a.md#Heading',
    'external:../../cache/a.md',
  ]);
  assert.deepEqual(data.context_items, {});
  assert.partialDeepStrictEqual(data.exclusions['notes/a.md'], {
    key: 'notes/a.md',
    kind: 'source',
    source_path: 'notes/a.md',
    exclude: true,
    d: 2,
  });
  assert.partialDeepStrictEqual(data.exclusions.notes, {
    key: 'notes',
    kind: 'folder',
    source_path: 'notes',
    folder: true,
    exclude: true,
  });
  assert.partialDeepStrictEqual(data.exclusions['notes/a.md#Heading'], {
    key: 'notes/a.md#Heading',
    kind: 'block',
    source_path: 'notes/a.md',
    subpath: 'Heading',
    exclude: true,
  });
  assert.partialDeepStrictEqual(data.exclusions['external:../../cache/a.md'], {
    key: 'external:../../cache/a.md',
    kind: 'source',
    source_path: '../../cache/a.md',
    is_external: true,
    exclude: true,
  });
});

test('migrate_legacy_context_item_exclusions preserves legacy glob intent without broadening explicit identity', () => {
  const data = {
    context_items: {
      '**/*.test.js': {
        exclude: true,
      },
      '*.draft.js': {
        key: '*.draft.js',
        glob: true,
        kind: 'source',
        source_path: '*.draft.js',
        exclude: true,
      },
      '[draft].md': {
        key: '[draft].md',
        exclude: true,
      },
      'file?.md': {
        key: 'file?.md',
        exclude: true,
      },
    },
  };

  migrate_legacy_context_item_exclusions(data);

  assert.deepEqual(data.exclusions['**/*.test.js'], {
    key: '**/*.test.js',
    exclude: true,
    glob: true,
  });
  assert.deepEqual(data.exclusions['*.draft.js'], {
    key: '*.draft.js',
    exclude: true,
    glob: true,
  });
  assert.partialDeepStrictEqual(data.exclusions['[draft].md'], {
    key: '[draft].md',
    kind: 'source',
    source_path: '[draft].md',
    exclude: true,
  });
  assert.equal(data.exclusions['[draft].md'].glob === true, false);
  assert.partialDeepStrictEqual(data.exclusions['file?.md'], {
    key: 'file?.md',
    kind: 'source',
    source_path: 'file?.md',
    exclude: true,
  });
  assert.equal(data.exclusions['file?.md'].glob === true, false);
});

test('migrate_legacy_context_item_exclusions keeps existing durable exclusions authoritative', () => {
  const existing_exclusion = {
    key: 'notes/a.md',
    kind: 'folder',
    folder: true,
    custom: true,
    exclude: true,
  };
  const data = {
    context_items: {
      'notes/a.md': {
        key: 'notes/a.md',
        exclude: true,
      },
    },
    exclusions: {
      'notes/a.md': existing_exclusion,
    },
  };

  migrate_legacy_context_item_exclusions(data);

  assert.equal('notes/a.md' in data.context_items, false);
  assert.equal(data.exclusions['notes/a.md'], existing_exclusion);
});

test('migrate_legacy_context_item_exclusions strips false markers and drops disabled named-context or empty rows', () => {
  const included_item = {
    key: 'notes/a.md',
    exclude: false,
  };
  const data = {
    context_items: {
      'notes/a.md': included_item,
      Shared: {
        key: 'Shared',
        named_context: true,
        exclude: true,
      },
      '': {
        key: '',
        exclude: true,
      },
    },
  };

  assert.deepEqual(migrate_legacy_context_item_exclusions(data), [
    'notes/a.md',
    'Shared',
    '',
  ]);
  assert.equal(data.context_items['notes/a.md'], included_item);
  assert.equal(Object.prototype.hasOwnProperty.call(included_item, 'exclude'), false);
  assert.equal('Shared' in data.context_items, false);
  assert.equal('' in data.context_items, false);
  assert.deepEqual(data.exclusions || {}, {});
});

test('migrate_legacy_context_item_exclusions is idempotent', () => {
  const data = {
    context_items: {
      'notes/a.md': {
        key: 'notes/a.md',
        exclude: true,
      },
    },
  };

  assert.deepEqual(migrate_legacy_context_item_exclusions(data), ['notes/a.md']);
  const migrated_data = JSON.parse(JSON.stringify(data));

  assert.deepEqual(migrate_legacy_context_item_exclusions(data), []);
  assert.deepEqual(data, migrated_data);
});

test('SmartContext construction and init migrate legacy rows and queue persistence', () => {
  const env = create_env();
  const ctx = new SmartContext(env, {
    key: 'Current',
    context_items: {
      'notes/a.md': {
        key: 'notes/a.md',
        exclude: true,
      },
    },
  });

  assert.equal('notes/a.md' in ctx.data.context_items, false);
  assert.equal('notes/a.md' in ctx.data.exclusions, true);
  assert.equal(ctx._queue_save, true);
  assert.equal(env.smart_contexts.queue_save_calls, 1);

  ctx.data.context_items['notes/b.md'] = {
    key: 'notes/b.md',
    exclude: true,
  };
  ctx._queue_save = false;
  ctx.init();

  assert.equal('notes/b.md' in ctx.data.context_items, false);
  assert.equal('notes/b.md' in ctx.data.exclusions, true);
  assert.equal(ctx._queue_save, true);
  assert.equal(env.smart_contexts.queue_save_calls, 2);
});

test('SmartContext add_item never persists legacy exclusion metadata', () => {
  const env = create_env();
  const ctx = new SmartContext(env, {
    key: 'Current',
    context_items: {},
  });

  ctx.add_item({
    key: 'notes/a.md',
    exclude: true,
  }, {
    emit_updated: false,
  });

  assert.equal('notes/a.md' in ctx.data.context_items, true);
  assert.equal(Object.prototype.hasOwnProperty.call(
    ctx.data.context_items['notes/a.md'],
    'exclude',
  ), false);
});

test('SmartContext removal deletes grouped rows instead of writing legacy exclusions', () => {
  const env = create_env();
  const ctx = new SmartContext(env, {
    key: 'Current',
    context_items: {
      notes: {
        key: 'notes',
        folder: true,
      },
      'notes/a.md': {
        key: 'notes/a.md',
        from_named_context: 'Shared',
      },
    },
  });

  ctx.remove_items(['notes', 'notes/a.md'], {
    emit_updated: false,
  });

  assert.deepEqual(ctx.data.context_items, {});
  assert.deepEqual(ctx.data.exclusions, {});
});

test('SmartContext counts and clears included items and durable exclusions separately', () => {
  const env = create_env();
  const ctx = new SmartContext(env, {
    key: 'Current',
    context_items: {
      'notes/a.md': {
        key: 'notes/a.md',
      },
    },
    exclusions: {
      'notes/b.md': {
        key: 'notes/b.md',
        exclude: true,
      },
    },
  });
  ctx.emit_event = () => {};

  assert.deepEqual(ctx.context_item_keys, ['notes/a.md']);
  assert.deepEqual(ctx.excluded_context_item_keys, ['notes/b.md']);
  assert.equal(ctx.item_count, 1);
  assert.equal(ctx.excluded_item_count, 1);
  assert.equal(ctx.has_context_items, true);
  assert.equal(ctx.has_excluded_context_items, true);

  ctx.clear_all();

  assert.deepEqual(ctx.data.context_items, {});
  assert.deepEqual(ctx.data.exclusions, {});
});


test('get_text uses a supplied snapshot, preserves depth order and does not mutate its order', async () => {
  const reads = [];
  const items = [
    { key: 'late.md', data: { d: 2 }, get_text: async () => { reads.push('late'); return 'late'; } },
    { key: 'image.png', data: { d: 1 }, is_media: true, get_text: async () => { assert.fail('Media text read'); } },
    { key: 'early.md', data: { d: 0 }, get_text: async () => { reads.push('early'); return 'early'; } },
  ];
  const scope = {
    get context_items() { throw new Error('Snapshot must not rehydrate'); },
    actions: {
      context_merge_template(text, params) {
        assert.deepEqual(params.context_items.map(({ key }) => key), ['early.md', 'image.png', 'late.md']);
        return `<context>${text}</context>`;
      },
    },
  };
  assert.equal(await SmartContext.prototype.get_text.call(scope, { context_items: items }), '<context>early\nlate</context>');
  assert.deepEqual(reads, ['early', 'late']);
  assert.deepEqual(items.map(({ key }) => key), ['late.md', 'image.png', 'early.md']);
});

test('get_text applies function and item filters to a supplied snapshot, including an empty one', async () => {
  const items = ['a', 'b'].map((key) => ({
    key, data: { d: 0 },
    get_text: async () => key,
    filter: (params) => params.key === key,
  }));
  const scope = {
    get context_items() { throw new Error('Snapshot must not rehydrate'); },
    actions: {},
  };
  assert.equal(await SmartContext.prototype.get_text.call(scope, { context_items: items, filter: (item) => item.key === 'b' }), 'b');
  assert.equal(await SmartContext.prototype.get_text.call(scope, { context_items: items, filter: { key: 'a' } }), 'a');
  assert.equal(await SmartContext.prototype.get_text.call(scope, { context_items: [] }), '');
});

test('get_text still hydrates by default and preserves non-string read-error handling', async () => {
  const errors = [];
  const filter = () => true;
  const scope = {
    context_items: {
      filter(actual_filter) {
        assert.equal(actual_filter, filter);
        return [
          { key: 'empty.md', data: { d: 0 }, get_text: async () => '' },
          { key: 'missing.md', data: { d: 1 }, get_text: async () => ({ error: 'missing' }) },
        ];
      },
    },
    actions: {},
    emit_get_text_error(item, result) { errors.push({ key: item.key, result }); },
  };
  assert.equal(await SmartContext.prototype.get_text.call(scope, { filter }), '');
  assert.deepEqual(errors, [{ key: 'missing.md', result: { error: 'missing' } }]);
});

test('get_text preserves thrown read failures for supplied snapshots', async () => {
  const error = new Error('Read failed');
  const scope = { actions: {} };
  await assert.rejects(() => SmartContext.prototype.get_text.call(scope, {
    context_items: [{ key: 'broken.md', data: { d: 0 }, get_text: async () => { throw error; } }],
  }), err => err === error);
});


test('SmartContext initializes usage without inventing a prior use', () => {
  const ctx = new SmartContext(create_env(), { key: 'Named', name: 'Named' });
  assert.equal(ctx.data.usage_ct, 0);
  assert.equal('last_used_at' in ctx.data, false);
});

test('record_usage saves the count and timestamp together without changing the definition', () => {
  const env = create_env();
  const ctx = new SmartContext(env, {
    key: 'Named', name: 'Named', usage_ct: 5, locked: true,
    context_items: { 'note.md': { key: 'note.md' } },
  });
  const before = JSON.parse(JSON.stringify(ctx.data));
  ctx.emit_event = () => assert.fail('Usage bookkeeping must not emit a definition update');
  const earliest = Date.now();
  ctx.record_usage();

  assert.equal(Number.isInteger(ctx.data.last_used_at), true);
  assert.equal(ctx.data.last_used_at >= earliest, true);
  assert.equal(ctx.data.last_used_at <= Date.now(), true);
  assert.deepEqual(ctx.data, { ...before, usage_ct: 6, last_used_at: ctx.data.last_used_at });
  assert.equal(ctx._queue_save, true);
  assert.equal(env.smart_contexts.queue_save_calls, 1);

  ctx.data.last_used_at = 1;
  ctx.record_usage();
  assert.equal(ctx.data.last_used_at >= earliest, true);
  assert.equal(ctx.data.usage_ct, 7);
  assert.equal(env.smart_contexts.queue_save_calls, 2);
});

test('record_usage tracks unnamed contexts and initializes an absent counter', () => {
  for (const name of [undefined, '', '   ']) {
    const env = create_env();
    const ctx = new SmartContext(env, { key: 'source.md', name });
    delete ctx.data.usage_ct;
    const earliest = Date.now();
    ctx.record_usage();

    assert.equal(ctx.data.usage_ct, 1);
    assert.equal(ctx.data.last_used_at >= earliest, true);
    assert.equal(ctx.data.last_used_at <= Date.now(), true);
    assert.equal(env.smart_contexts.queue_save_calls, 1);
    assert.equal(ctx._queue_save, true);
  }
});

test('vault and named references warn once per absence and recover independently', (t) => {
  const env = create_env();
  env.config.collections = { context_items };
  const sources = new Map();
  env.smart_sources = { get: (key) => sources.get(key) };
  const named = [];
  env.smart_contexts.filter = (callback) => named.filter(callback);
  const ctx = new SmartContext(env, {
    key: 'Review', context_items: { 'Note.md': {}, Shared: { named_context: true } },
  });
  const warnings = [];
  ctx.emit_warning_event = (event_key, payload) => warnings.push(payload);
  const log = t.mock.method(console, 'warn', () => {});
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const refresh = () => {
    ctx.get_context_items();
    t.mock.timers.tick(500);
  };

  ctx.get_context_items();
  sources.set('Note.md', {});
  refresh();
  refresh();
  assert.deepEqual(warnings.map(({ missing_key }) => missing_key), ['Shared']);
  assert.equal(warnings[0].btn_text, 'Remove missing named context');

  named.push({ data: { name: 'Shared', context_items: {} } });
  sources.clear();
  refresh();
  refresh();
  named.pop();
  refresh();
  assert.deepEqual(warnings.map(({ missing_key }) => missing_key), ['Shared', 'Note.md', 'Shared']);
  assert.equal(log.mock.callCount(), 0);
});

test('removal cancels a pending notice and re-adding a missing key starts fresh', (t) => {
  const ctx = new SmartContext(create_env(), { key: 'Review', context_items: { 'Note.md': {} } });
  const warnings = [];
  ctx.emit_warning_event = (event_key, payload) => warnings.push(payload);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const report = () => ctx.emit_missing_context_item_event('Note.md', 'Missing');
  report();
  ctx.remove_item('Note.md');
  ctx.add_item('Note.md');
  t.mock.timers.tick(500);
  assert.equal(warnings.length, 0);
  report();
  t.mock.timers.tick(500);
  ctx.remove_item('Note.md');
  ctx.add_item('Note.md');
  report();
  t.mock.timers.tick(500);
  assert.equal(warnings.length, 2);
});
