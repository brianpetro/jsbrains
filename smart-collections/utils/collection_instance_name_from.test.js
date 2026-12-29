import test from 'node:test';
import assert from 'node:assert/strict';
import { collection_instance_name_from } from './collection_instance_name_from.js';
// test CollectionItem -> collection
test('CollectionItem -> collection', () => {
  assert.equal(collection_instance_name_from('CollectionItem'), 'collection');
});

// test SmartSource -> smart_sources
test('SmartSource -> smart_sources', () => {
  assert.equal(collection_instance_name_from('SmartSource'), 'smart_sources');
});

// test SmartEntity -> smart_entities
test('SmartEntity -> smart_entities', () => {
  assert.equal(collection_instance_name_from('SmartEntity'), 'smart_entities');
});