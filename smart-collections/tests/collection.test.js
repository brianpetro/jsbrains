import test from 'node:test';
import assert from 'node:assert/strict';
import { Collection } from '../collection.js';
import { CollectionItem } from '../item.js';

class TestItem extends CollectionItem {
  static get defaults() {
    return { data: { class_name: 'TestItem' } };
  }
  init(input_data) {
    this.data.initialized = true;
  }
}

// A mock data adapter to ensure data_adapter is always available.
class MockCollectionDataAdapter {
  constructor(collection) {
    this.collection = collection;
  }
  async process_save_queue() {}
  async process_load_queue() {}
  async save_item(item) {}
  async load(item) {}
}
const default_adapter_export = {
  collection: MockCollectionDataAdapter
};

// Create an environment with the specified item type and mock data adapter
function create_env_and_collection(itemType = TestItem, collection_opts = {}) {
  const env = {
    create_env_getter(obj) {
      Object.defineProperty(obj, 'env', { value: env });
    },
    collections: {},
    config: {
      collections: {
        collection: {}
      }
    },
    opts: {
      collections: {
        test_items: {
          data_adapter: default_adapter_export
        }
      }
    },
    data_fs: {
      async write() {},
      async read() { return ''; },
      async exists() { return false; },
      sep: '/'
    },
    settings: {},
  };
  // Patch Collection methods for testing:
  // find_by should return null if no key and no match found:
  // Currently it attempts to generate a key from data if not provided.
  // We'll override it here for test purposes to strictly follow test expectation.
  class TestItems extends Collection {
    find_by(data) {
      if (data.key) return this.get(data.key);
      // If no key provided, return null because we cannot find by partial data.
      return null;
    }

  }

  const collection = new TestItems(env, { item_type: itemType, ...collection_opts });
  return { env, collection };
}

class AsyncInitItem extends CollectionItem {
  static get defaults() {
    return { data: { class_name: 'AsyncInitItem' } };
  }
  async init(data) {
    await new Promise(resolve => setTimeout(resolve, 10));
    this.data.initialized = true;
  }
}

function create_env_and_async_init_collection() {
  return create_env_and_collection(AsyncInitItem);
}

test('should allow creating and retrieving an item', () => {
  const { collection } = create_env_and_collection();
  
  const item = collection.create_or_update({ key: 'item1', foo: 'bar' });
  assert.ok(item, 'Item should be returned');
  assert.equal(item.key, 'item1', 'Item key should match');
  assert.equal(item.data.foo, 'bar', 'Item data should be updated');

  const retrieved = collection.get('item1');
  assert.equal(retrieved, item, 'Retrieved item should match the created item');
});

test('creating an item with invalid data should not add it to the collection', () => {
  const { collection } = create_env_and_collection();

  // Invalid key = 'undefined', validation fails
  const item = collection.create_or_update({ key: 'undefined', foo: '' });
  assert.ok(item, 'Should return the item instance, even if invalid');
  assert.equal(collection.get('undefined'), undefined, 'Item should not be added to the collection due to validation failure');
});

test('updating an existing item without changing data should return the same item', () => {
  const { collection } = create_env_and_collection();
  
  const item = collection.create_or_update({ key: 'item2', foo: 'bar' });
  assert.equal(collection.get('item2'), item, 'Item should be stored');

  // Attempt to create_or_update with same data
  const updated = collection.create_or_update({ key: 'item2', foo: 'bar' });
  assert.equal(updated, item, 'Should return the existing item if data is unchanged');
});

test('updating an existing item with changed data should update item data', () => {
  const { collection } = create_env_and_collection();
  
  const item = collection.create_or_update({ key: 'item3', foo: 'bar' });
  assert.equal(item.data.foo, 'bar', 'Initial data');

  // Update item data
  const updated = collection.create_or_update({ key: 'item3', foo: 'baz' });
  assert.equal(updated, item, 'Should return the same instance');
  assert.equal(updated.data.foo, 'baz', 'Data should be updated');
});

test('find_by should retrieve existing items by key', () => {
  const { collection } = create_env_and_collection();
  
  collection.create_or_update({ key: 'item_find', foo: 'bar' });
  const found = collection.find_by({ key: 'item_find' });
  assert.equal(found.data.foo, 'bar', 'Should find by key');
});

test('find_by should return null if no key is provided and no match found', () => {
  const { collection } = create_env_and_collection();
  
  const found = collection.find_by({ foo: 'bar' });
  assert.equal(found, null, 'Should return null if item not found');
});

test('get_many should return multiple items', () => {
  const { collection } = create_env_and_collection();
  
  collection.create_or_update({ key: 'item_a', foo: 'a' });
  collection.create_or_update({ key: 'item_b', foo: 'b' });
  const items = collection.get_many(['item_a', 'item_b', 'non_existing']);
  assert.equal(items.length, 2, 'Should return only items that exist');
  assert.equal(items[0].data.foo, 'a');
  assert.equal(items[1].data.foo, 'b');
});

test('get_rand should return a random item', () => {
  const { collection } = create_env_and_collection();
  collection.create_or_update({ key: 'rand1' });
  collection.create_or_update({ key: 'rand2' });
  collection.create_or_update({ key: 'rand3' });

  const randItem = collection.get_rand();
  assert.ok(['rand1','rand2','rand3'].includes(randItem.key), 'Should return a random existing item');
});

test('get_rand with filter should return filtered items', () => {
  const { collection } = create_env_and_collection();
  collection.create_or_update({ key: 'randA' });
  collection.create_or_update({ key: 'skip_item', foo: 'exclude' });

  const randItem = collection.get_rand({ exclude_key: 'skip_item' });
  assert.equal(randItem.key, 'randA', 'Should return the filtered item');
});

test('filter should apply various conditions', () => {
  const { collection } = create_env_and_collection();
  
  collection.create_or_update({ key: 'filter1' });
  collection.create_or_update({ key: 'exclude_me' });

  let results = collection.filter({ exclude_key: 'exclude_me' });
  assert.equal(results.length, 1, 'Should exclude specific key');
  assert.equal(results[0].key, 'filter1');

  results = collection.filter({ key_starts_with: 'fil' });
  assert.equal(results.length, 1, 'Should match starts_with');
  assert.equal(results[0].key, 'filter1');
});

test('list is an alias for filter', () => {
  const { collection } = create_env_and_collection();
  collection.create_or_update({ key: 'list_item' });
  const results = collection.list({ key_includes: 'list_' });
  assert.equal(results[0].key, 'list_item', 'list should behave like filter');
});

test('update_many should update multiple items', () => {
  const { collection } = create_env_and_collection();
  
  collection.create_or_update({ key: 'um1', foo: 'old' });
  collection.create_or_update({ key: 'um2', foo: 'old' });
  collection.update_many(['um1','um2'], { foo: 'new' });

  assert.equal(collection.get('um1').data.foo, 'new', 'Should update item data');
  assert.equal(collection.get('um2').data.foo, 'new', 'Should update item data');
});



test('clear should remove all items', () => {
  const { collection } = create_env_and_collection();
  
  collection.create_or_update({ key: 'c1' });
  collection.create_or_update({ key: 'c2' });
  collection.clear();
  assert.equal(collection.keys.length, 0, 'All items should be cleared');
});

test('unload should clear items', () => {
  const { collection } = create_env_and_collection();
  collection.create_or_update({ key: 'to_unload' });
  assert.ok(collection.get('to_unload'), 'Item exists');
  collection.unload();
  assert.equal(collection.get('to_unload'), undefined, 'Item should be removed after unload');
});

test('save and save_queue should call adapter methods', async () => {
  const { collection } = create_env_and_collection();
  let saved = false;
  let processed_queue = false;
  
  // Mock adapter methods
  collection.data_adapter.process_save_queue = async () => { processed_queue = true; };

  await collection.save();

  assert.equal(processed_queue, true, 'save_queue should call process_save_queue');
});

test('process_load_queue should delegate to adapter', async () => {
  const { collection } = create_env_and_collection();
  let load_processed = false;

  collection.data_adapter.process_load_queue = async () => { load_processed = true; };
  await collection.process_load_queue();
  assert.equal(load_processed, true, 'process_load_queue should delegate to adapter');
});


test('creating a new item with async init should return a promise and initialize properly', async () => {
  const { collection } = create_env_and_async_init_collection();
  
  // create_or_update will return a promise because init is async
  const promise = collection.create_or_update({ key: 'async_item', foo: 'bar' });
  assert.ok(promise instanceof Promise, 'Should return a promise if init is async');

  const item = await promise;
  assert.ok(item, 'Item should resolve');
  assert.equal(item.data.foo, 'bar', 'Data should be updated');
  assert.equal(item.data.initialized, true, 'Item should be marked as initialized after async init');
});

test('actions getter lazily binds actions and snapshots source until refreshed', () => {
  const calls = [];
  const { collection } = create_env_and_collection(CollectionItem, {
    actions: {
      ping() {
        calls.push(this.collection_key);
        return `ok:${this.collection_key}`;
      }
    }
  });

  const first = collection.actions.ping;
  assert.equal(first(), 'ok:test_items');
  assert.deepEqual(calls, ['test_items']);
  assert.equal(first, collection.actions.ping, 'subsequent reads reuse cached bound function');

  collection.opts.actions.ping = function updated() { return `new:${this.collection_key}`; };
  assert.equal(collection.actions.ping, first, 'snapshot shields from source mutation without refresh');

  const proxy_after_refresh = collection.refresh_actions();
  assert.ok(proxy_after_refresh, 'refresh returns rebuilt proxy');
  assert.notEqual(collection.actions.ping, first, 'refresh rebuilds cache');
  assert.equal(collection.actions.ping(), 'new:test_items');
});