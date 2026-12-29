import test from 'node:test';
import assert from 'node:assert/strict';
import { LmStudioEmbeddingModelAdapter } from '../adapters/embedding/lm_studio.js';
import { OllamaEmbeddingModelAdapter } from '../adapters/embedding/ollama.js';
import { EmbeddingModel } from '../items/embedding_model.js';
import { EmbeddingModels } from './embedding_models.js';

class TestModel {
  constructor(env, data = {}) {
    this.env = env;
    this.data = {
      provider_key: 'transformers',
      model_key: 'TaylorAI/bge-micro-v3',
      ...data,
    };
    this.provider_key = this.data.provider_key;
    this.key = `${this.provider_key}#test`;
  }

  queue_save() {
    this.queued_save = true;
  }
}

function create_collection(providers) {
  return {
    env: {},
    env_config: { providers },
    item_type: TestModel,
    filter() {
      return [];
    },
    set(item) {
      this.item = item;
    },
    emit_event() {},
  };
}

function create_model_collection(providers, HttpAdapterClass = class {}) {
  const env = {
    config: {
      actions: {},
      collections: {
        embedding_models: { providers },
      },
      modules: {
        http_adapter: { class: HttpAdapterClass },
      },
    },
    opts: { items: {}, collections: {} },
    settings: {},
    collections: {},
    events: {
      emit() {},
      once() {},
    },
    create_env_getter(target) {
      Object.defineProperty(target, 'env', {
        value: env,
        configurable: true,
      });
    },
  };
  const collection = new EmbeddingModels(env, {
    collection_key: 'embedding_models',
    item_type: EmbeddingModel,
  });
  collection.emit_event = () => {};
  collection.process_save_queue = async () => {};
  return { env, collection };
}

// Generic credential tests do not depend on any cloud provider implementation.
class TestProvider {
  load() {}
}

test('new LM Studio embedding models do not inherit the Transformers model key', () => {
  const collection = create_collection({
    lm_studio: { class: LmStudioEmbeddingModelAdapter },
  });

  const model = EmbeddingModels.prototype.new_model.call(collection, {
    provider_key: 'lm_studio',
  });

  assert.equal(model.data.model_key, '');
});

test('new Ollama embedding models do not inherit the Transformers model key', () => {
  const collection = create_collection({
    ollama: { class: OllamaEmbeddingModelAdapter },
  });

  const model = EmbeddingModels.prototype.new_model.call(collection, {
    provider_key: 'ollama',
  });

  assert.equal(model.data.model_key, '');
});

test('new embedding models use the selected provider default model key', () => {
  class TransformersAdapter {
    static defaults = {
      default_model: 'TaylorAI/bge-micro-v3',
    };
  }

  const collection = create_collection({
    transformers: { class: TransformersAdapter },
  });

  const model = EmbeddingModels.prototype.new_model.call(collection, {
    provider_key: 'transformers',
  });

  assert.equal(model.data.model_key, 'TaylorAI/bge-micro-v3');
});

test('credential-free providers do not copy legacy API key data', () => {
  const local_providers = [
    ['lm_studio', LmStudioEmbeddingModelAdapter],
    ['ollama', OllamaEmbeddingModelAdapter],
  ];

  for (const [provider_key, AdapterClass] of local_providers) {
    const { env, collection } = create_model_collection({
      [provider_key]: { class: AdapterClass, settings_config: {} },
    });
    const legacy_model = new EmbeddingModel(env, {
      key: `${provider_key}#legacy`,
      provider_key,
      model_key: '',
      api_key: 'na',
      api_key_is_credential_id: true,
      secret_source_key: `${provider_key}#source`,
      created_at: 1,
    });
    collection.set(legacy_model);

    const next_model = collection.new_model({
      provider_key,
      api_key: 'ignored',
      api_key_is_credential_id: true,
      secret_source_key: legacy_model.key,
    });

    // LEGACY: existing placeholders are intentionally left for migration.
    assert.equal(legacy_model.data.api_key, 'na');
    assert.equal(Object.prototype.hasOwnProperty.call(next_model.data, 'api_key'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(next_model.data, 'api_key_is_credential_id'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(next_model.data, 'secret_source_key'), false);
    assert.equal(next_model.api_key, '');
  }
});

test('legacy non-credential models store raw API keys in model data', () => {
  const { collection } = create_model_collection({
    openai: {
      class: TestProvider,
      settings_config: {
        api_key: { type: 'password' },
      },
    },
  });

  const model = collection.new_model({
    provider_key: 'openai',
    api_key: 'legacy-key',
  });

  assert.equal('secrets' in model, false);
  assert.equal('secrets' in collection, false);
  assert.equal(model.data.api_key, 'legacy-key');
  assert.equal(model.api_key, 'legacy-key');

  model.api_key = 'updated-key';
  assert.equal(model.data.api_key, 'updated-key');
});

test('new credential-backed model reuses the latest selected credential ID', () => {
  const models = [
    new TestModel({}, {
      provider_key: 'openai',
      api_key: 'openai-personal',
      api_key_is_credential_id: true,
      created_at: 1,
    }),
    new TestModel({}, {
      provider_key: 'openai',
      api_key: '',
      api_key_is_credential_id: true,
      created_at: 2,
    }),
  ];
  const collection = {
    env: {},
    env_config: {
      api_key_is_credential_id: true,
      providers: {
        openai: {
          class: TestProvider,
          settings_config: {
            api_key: { type: 'password' },
          },
        },
      },
    },
    item_type: TestModel,
    filter(callback) {
      return models.filter(callback);
    },
    set(item) {
      models.push(item);
      this.item = item;
    },
    emit_event() {},
  };

  const model = EmbeddingModels.prototype.new_model.call(collection, {
    provider_key: 'openai',
  });

  assert.equal(model.data.api_key_is_credential_id, true);
  assert.equal(model.data.api_key, 'openai-personal');
});

test('explicit credential ID overrides same-provider reuse', () => {
  const existing_model = new TestModel({}, {
    provider_key: 'openai',
    api_key: 'openai-personal',
    api_key_is_credential_id: true,
    created_at: 1,
  });
  const collection = {
    env: {},
    env_config: {
      api_key_is_credential_id: true,
      providers: {
        openai: {
          class: TestProvider,
          settings_config: {
            api_key: { type: 'password' },
          },
        },
      },
    },
    item_type: TestModel,
    filter(callback) {
      return [existing_model].filter(callback);
    },
    set(item) {
      this.item = item;
    },
    emit_event() {},
  };
  const input = {
    provider_key: 'openai',
    api_key: 'openai-work',
  };

  const model = EmbeddingModels.prototype.new_model.call(collection, input);

  assert.equal(model.data.api_key, 'openai-work');
  assert.equal(model.data.api_key_is_credential_id, true);
  assert.deepEqual(input, {
    provider_key: 'openai',
    api_key: 'openai-work',
    model_key: '',
  });
});

test('credential-backed model resolves the selected ID and preserves provider settings', () => {
  const { env, collection } = create_model_collection({
    openai: {
      class: TestProvider,
      settings_config: {
        api_key: {
          name: 'API Key',
          type: 'secret',
          description: 'Configured by the platform.',
        },
      },
    },
  });
  env.config.collections.embedding_models.api_key_is_credential_id = true;
  env.get_secret_by_id = (credential_id) => {
    assert.equal(credential_id, 'openai-work');
    return 'resolved-key';
  };

  const model = collection.new_model({
    provider_key: 'openai',
    api_key: 'openai-work',
  });

  assert.equal(model.api_key, 'resolved-key');
  assert.equal(model.settings_config.api_key.type, 'secret');
  assert.equal(
    model.settings_config.api_key.description,
    'Configured by the platform.',
  );
  assert.equal(Object.prototype.hasOwnProperty.call(model.settings_config.api_key, 'secret'), false);
  assert.throws(
    () => {
      model.api_key = 'raw-key';
    },
    { message: 'Set the model credential ID through model settings.' },
  );
});

test('model settings do not infer a secret control from model data', () => {
  const { env, collection } = create_model_collection({
    openai: {
      class: TestProvider,
      settings_config: {
        api_key: {
          name: 'API Key',
          type: 'password',
        },
      },
    },
  });
  env.config.collections.embedding_models.api_key_is_credential_id = true;
  env.get_secret_by_id = () => 'resolved-key';

  const model = collection.new_model({
    provider_key: 'openai',
    api_key: 'openai-work',
  });

  assert.equal(model.settings_config.api_key.type, 'password');
});


test('unregistered providers are rejected before creating or saving a model', () => {
  const { collection } = create_model_collection({});
  let events = 0;
  collection.emit_event = () => { events += 1; };

  assert.throws(() => collection.new_model({ provider_key: 'openai' }), {
    message: 'Model provider unavailable: openai',
  });
  assert.deepEqual(collection.items, {});
  assert.equal(events, 0);
  assert.ok(!collection.settings.default_model_key);
});

test('an unavailable default fails without recursively creating models', () => {
  const { collection } = create_model_collection({});

  for (let attempt = 0; attempt < 2; attempt++) {
    assert.throws(() => collection.default, {
      message: 'Model provider unavailable: transformers',
    });
    assert.deepEqual(collection.items, {});
    assert.ok(!collection.settings.default_model_key);
  }
});

test('an unavailable saved default is preserved even when a local provider exists', () => {
  const { env, collection } = create_model_collection({
    transformers: { class: TestProvider },
  });
  const model = new EmbeddingModel(env, {
    key: 'openai#saved',
    provider_key: 'openai',
    model_key: 'text-embedding-3-small',
    dims: 512,
    api_key: 'openai-work',
    api_key_is_credential_id: true,
  });
  collection.set(model);
  collection.settings.default_model_key = model.key;
  const saved_data = structuredClone(model.data);
  let created = 0;
  collection.new_model = () => { created += 1; assert.fail('must not substitute a model'); };

  assert.equal(collection.default, model);
  assert.throws(() => collection.default.instance, {
    message: 'Model provider unavailable: openai',
  });
  assert.deepEqual(model.data, saved_data);
  assert.equal(collection.settings.default_model_key, 'openai#saved');
  assert.deepEqual(Object.keys(collection.items), ['openai#saved']);
  assert.equal(created, 0);

  // Registering Pro later must make the same saved item usable without a data migration.
  env.config.collections.embedding_models.providers.openai = { class: TestProvider };
  assert.equal(model.instance instanceof TestProvider, true);
  assert.deepEqual(model.data, saved_data);
});

test('a configured default provider can still create its first model', () => {
  const { collection } = create_model_collection({
    transformers: { class: TestProvider },
  });
  const model = collection.default;

  assert.equal(model.provider_key, 'transformers');
  assert.equal(collection.settings.default_model_key, model.key);
  assert.equal(collection.default, model);
  assert.equal(Object.keys(collection.items).length, 1);
});
