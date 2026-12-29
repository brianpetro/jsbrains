import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartModel } from '../smart_model.js';

// Mock Adapter
class MockAdapter {
  constructor(model) {
    this.model = model;
    this.loaded = false;
  }
  async load() {
    this.loaded = true;
  }
  get is_loaded() { return this.loaded; }
  async unload() {
    this.loaded = false;
  }
  async mock_method(arg) {
    return `Processed: ${arg}`;
  }
}

// Another Mock Adapter for Testing Switching
class AnotherMockAdapter {
  constructor(model) {
    this.model = model;
    this.loaded = false;
  }
  async load() {
    this.loaded = true;
  }
  get is_loaded() { return this.loaded; }
  async unload() {
    this.loaded = false;
  }
  async another_mock_method(arg) {
    return `Another processed: ${arg}`;
  }
}

// Extended SmartModel for Tests
class TestSmartModel extends SmartModel {
  get default_model_key() {
    return 'mock_model';
  }

  get models() {
    return {
      mock_model: {
        adapter: 'mock',
        description: 'Mock model for testing',
      },
      another_mock_model: {
        adapter: 'another_mock',
        description: 'Another mock model for testing',
      },
    };
  }
}

let default_opts;
test.beforeEach(() => {
  default_opts = {
    adapters: {
      mock: MockAdapter,
      another_mock: AnotherMockAdapter,
    },
    settings: {
      model_key: 'mock_model',
    },
  };
});


test('Model is in unloaded state upon instantiation', () => {
  const model = new TestSmartModel(default_opts);
  assert.equal(model.is_unloaded, true);
  assert.equal(model.is_loading, false);
  assert.equal(model.is_loaded, false);
  assert.equal(model.is_unloading, false);
});

test('Initialize loads the adapter and sets state to loaded', async () => {
  const model = new TestSmartModel(default_opts);
  await model.initialize();
  assert.equal(model.adapter.loaded, true);
  assert.equal(model.is_loaded, true);
  assert.equal(model.is_loading, false);
  assert.equal(model.is_unloading, false);
  assert.equal(model.is_unloaded, false);
});

test('Load method loads the adapter and sets state to loaded', async () => {
  const model = new TestSmartModel(default_opts);
  await model.load();
  assert.equal(model.adapter.loaded, true);
  assert.equal(model.is_loaded, true);
});

test('Unload method unloads the adapter and sets state to unloaded', async () => {
  const model = new TestSmartModel(default_opts);
  await model.initialize();
  await model.unload();
  assert.equal(model.adapter.loaded, false);
  assert.equal(model.is_unloaded, true);
  assert.equal(model.is_loaded, false);
});

test('Switching to a different adapter unloads the current and loads the new adapter', async () => {
  const model = new TestSmartModel(default_opts);
  await model.initialize();
  assert.equal(model.adapter.loaded, true);
  assert.equal(model.adapter.constructor.name, 'MockAdapter');

  // Switch to another adapter
  await model.load_adapter('another_mock');
  assert.equal(model.adapter.loaded, true);
  assert.equal(model.adapter.constructor.name, 'AnotherMockAdapter');
  assert.equal(model.is_loaded, true);
});

test('Switching to the same adapter does not reload and maintains loaded state', async () => {
  const model = new TestSmartModel(default_opts);
  await model.initialize();
  const initialLoadState = model.adapter.loaded;
  await model.load_adapter('mock');
  assert.equal(model.adapter.loaded, true);
  assert.equal(model.state, 'loaded');
  assert.equal(model.adapter.loaded, initialLoadState);
});

test('Delegating method calls to adapter works correctly', async () => {
  const model = new TestSmartModel(default_opts);
  await model.initialize();
  const result = await model.invoke_adapter_method('mock_method', 'test input');
  assert.equal(result, 'Processed: test input');
});

test('Delegating method calls to another adapter works correctly after switching', async () => {
  const model = new TestSmartModel(default_opts);
  await model.initialize();
  await model.load_adapter('another_mock');
  const result = await model.invoke_adapter_method('another_mock_method', 'another test input');
  assert.equal(result, 'Another processed: another test input');
});

test('Invoking a non-existent adapter method throws an error', async () => {
  const model = new TestSmartModel(default_opts);
  await model.initialize();
  await assert.rejects(() => model.invoke_adapter_method('non_existent_method'), { message: 'Adapter does not implement method: non_existent_method' });
});

test('Loading an invalid adapter name throws an error', async () => {
  const model = new TestSmartModel(default_opts);
  await assert.rejects(() => model.load_adapter('invalid_adapter'), { message: 'Adapter "invalid_adapter" not found.' });
});

function create_settings_model() {
  class SettingsModel extends SmartModel {
    get default_model_key() {
      return 'conditional_model';
    }

    get models() {
      return {
        conditional_model: {
          adapter: 'mock',
          description: 'Model with two settings',
        },
      };
    }

    get settings_config() {
      return this.process_settings_config({
        setting_one: {
          type: 'string',
        },
        setting_two: {
          type: 'number',
        },
      });
    }
  }

  const opts = {
    adapters: {
      mock: MockAdapter,
    },
    settings: {
      model_key: 'conditional_model',
    },
  };

  return new SettingsModel(opts);
}

test('Processing settings_config retains both declared settings before loading', () => {
  const model = create_settings_model();

  // Both settings are unconditional.
  const config_before = model.settings_config;
  assert.equal(config_before.hasOwnProperty('setting_one'), true);
  assert.equal(config_before.hasOwnProperty('setting_two'), true);
});

test('Processing settings_config retains both declared settings after loading', async () => {
  const model = create_settings_model();
  await model.initialize();

  const config_after = model.settings_config;
  assert.equal(config_after.hasOwnProperty('setting_one'), true);
  assert.equal(config_after.hasOwnProperty('setting_two'), true);
});