import test from 'node:test';
import assert from 'node:assert/strict';
import {
  is_action_scope_compatible,
  get_scope_env,
  resolve_action_scope,
  run_action_entry,
} from '../index.js';

function create_env(actions = {}) {
  return {
    config: {
      actions,
    },
  };
}

test('get_scope_env returns a Smart Environment scope', () => {
  const env = create_env();

  assert.equal(get_scope_env(env), env);
});

test('get_scope_env resolves collection and item scopes', () => {
  const env = create_env();
  const collection = { env };
  const item = { env };

  assert.equal(get_scope_env(collection), env);
  assert.equal(get_scope_env(item), env);
});

test('get_scope_env resolves an inherited environment getter', () => {
  const env = create_env();
  const scope = Object.create({
    get env() {
      return env;
    },
  });

  assert.equal(get_scope_env(scope), env);
});

test('get_scope_env rejects invalid scopes without falling back', () => {
  assert.throws(
    () => get_scope_env(null),
    error => error instanceof TypeError && error.message === 'Action scope must be an object.',
  );

  const scope = {
    env: undefined,
    config: {
      actions: {},
    },
  };

  assert.throws(
    () => get_scope_env(scope),
    error => error instanceof TypeError && error.message === 'Action scope must be a SmartEnv or expose one through scope.env.',
  );
});

test('resolve_action_scope resolves canonical environment, collection, and item scopes', () => {
  const env = create_env();
  const collection = {
    env,
    get(key) {
      return key === 'item-key'
        ? item
        : null
      ;
    },
  };
  const item = {
    env,
    collection,
  };
  env.smart_items = collection;

  assert.equal(
    resolve_action_scope(env, 'env_action', {
      action_scope: {
        type: 'env',
      },
    }),
    env,
  );
  assert.equal(
    resolve_action_scope(env, 'collection_action', {
      action_scope: {
        type: 'collection',
        collection_key: 'smart_items',
      },
    }),
    collection,
  );
  assert.equal(
    resolve_action_scope(env, 'item_action', {
      action_scope: {
        type: 'item',
        collection_key: 'smart_items',
        item_arg: 'item_key',
      },
    }, {
      item_key: 'item-key',
    }),
    item,
  );
  assert.equal(
    resolve_action_scope(env, 'missing_item', {
      action_scope: {
        type: 'item',
        collection_key: 'smart_items',
        item_arg: 'item_key',
      },
    }, {
      item_key: 'missing',
    }),
    null,
  );
});

test('resolve_action_scope defaults an undeclared scope to the environment', () => {
  const env = create_env();

  assert.equal(
    resolve_action_scope(env, 'default_action', {}),
    env,
  );
});

test('is_action_scope_compatible checks exact ownership and declared compatibility', () => {
  const env = create_env();
  const collection = {
    env,
  };
  const item = {
    env,
    collection,
  };
  const wrong_collection = {
    env,
  };
  const wrong_item = {
    env,
    collection: wrong_collection,
  };
  const foreign_env = create_env();
  env.smart_items = collection;

  assert.equal(is_action_scope_compatible(env, undefined, env), true);
  assert.equal(is_action_scope_compatible(env, undefined, collection), true);
  assert.equal(is_action_scope_compatible(env, {
    type: 'env',
  }, env), true);
  assert.equal(is_action_scope_compatible(env, {
    type: 'env',
  }, collection), false);
  assert.equal(is_action_scope_compatible(env, {
    type: 'collection',
    collection_key: 'smart_items',
  }, collection), true);
  assert.equal(is_action_scope_compatible(env, {
    type: 'collection',
    collection_key: 'smart_items',
  }, wrong_collection), false);
  assert.equal(is_action_scope_compatible(env, {
    type: 'item',
    collection_key: 'smart_items',
    item_arg: 'item_key',
  }, item), true);
  assert.equal(is_action_scope_compatible(env, {
    type: 'item',
    collection_key: 'smart_items',
    item_arg: 'item_key',
  }, wrong_item), false);
  assert.equal(is_action_scope_compatible(env, {
    type: 'item',
    collection_key: 'missing_items',
    item_arg: 'item_key',
  }, {
    env,
  }), false);
  assert.equal(is_action_scope_compatible(env, undefined, {
    env: foreign_env,
  }), false);
  assert.equal(is_action_scope_compatible(env, undefined, null), false);
});

test('portable action scope helpers reject invalid declarations', () => {
  const env = create_env();

  assert.throws(
    () => resolve_action_scope(env, 'invalid', {
      action_scope: {
        type: 'item',
        collection_key: 'smart_items',
      },
    }),
    error => error instanceof TypeError && error.message === 'Invalid action_scope item_arg for action: invalid',
  );
  assert.throws(
    () => is_action_scope_compatible(env, {
      type: 'unknown',
    }, null),
    error => error instanceof TypeError && error.message === 'Invalid action_scope type',
  );
});

test('run_action_entry rejects an invalid action key', () => {
  const env = create_env();

  assert.throws(
    () => run_action_entry(env, null),
    error => error instanceof TypeError && error.message === 'Action key must be a non-empty string.',
  );
  assert.throws(
    () => run_action_entry(env, '   '),
    error => error instanceof TypeError && error.message === 'Action key must be a non-empty string.',
  );
});

test('run_action_entry rejects invalid params', () => {
  const env = create_env({
    test: {
      action() {},
    },
  });

  assert.throws(
    () => run_action_entry(env, 'test', []),
    error => error instanceof TypeError && error.message === 'Action params must be an object.',
  );
});

test('run_action_entry binds the configured action to the exact scope', async () => {
  let action_this;
  let action_params;
  const result = { ok: true };
  const env = create_env({
    test: {
      action(params) {
        action_this = this;
        action_params = params;
        return result;
      },
    },
  });
  const scope = { env };
  const params = {
    value: 1,
    event_source: 'caller',
  };

  const actual_result = await run_action_entry(
    scope,
    'test',
    params,
    {
      event_source: 'adapter',
    },
  );

  assert.equal(action_this, scope);
  assert.deepEqual(action_params, {
    value: 1,
    event_source: 'adapter',
  });
  assert.deepEqual(params, {
    value: 1,
    event_source: 'caller',
  });
  assert.equal(actual_result, result);
});

test('run_action_entry preserves synchronous return values', () => {
  const expected = { ok: true };
  const env = create_env({
    test: {
      action() {
        return expected;
      },
    },
  });

  const actual = run_action_entry(env, 'test');

  assert.equal(actual, expected);
  assert.equal(actual instanceof Promise, false);
});

test('run_action_entry preserves action promises without awaiting them', async () => {
  const expected = { ok: true };
  const env = create_env({
    test: {
      action() {
        return Promise.resolve(expected);
      },
    },
  });

  const actual = run_action_entry(env, 'test');

  assert.equal(actual instanceof Promise, true);
  assert.equal(await actual, expected);
});

test('run_action_entry prefers the scoped action proxy', async () => {
  let fallback_call_count = 0;
  let scoped_action_this;
  const scoped_result = { source: 'scope.actions' };
  const env = create_env({
    test: {
      action() {
        fallback_call_count += 1;
      },
    },
  });
  const scope = { env };
  scope.actions = {
    test: function test() {
      scoped_action_this = this;
      return scoped_result;
    }.bind(scope),
  };

  const actual_result = await run_action_entry(scope, 'test');

  assert.equal(fallback_call_count, 0);
  assert.equal(scoped_action_this, scope);
  assert.equal(actual_result, scoped_result);
});

test('run_action_entry reports missing and non-callable actions', () => {
  const env = create_env({
    invalid: {
      action: null,
    },
  });

  assert.throws(
    () => run_action_entry(env, 'missing'),
    {
      message: 'Action not found: missing',
    },
  );
  assert.throws(
    () => run_action_entry(env, 'invalid'),
    {
      message: 'Action is not callable: invalid',
    },
  );
});

test('run_action_entry preserves the original action error', () => {
  const expected_error = new Error('Action failed');
  const env = create_env({
    test: {
      action() {
        throw expected_error;
      },
    },
  });

  assert.throws(
    () => run_action_entry(env, 'test'),
    err => err === expected_error,
  );
});
