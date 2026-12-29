import test from 'node:test';
import assert from 'node:assert/strict';
import { SmartEnv } from './smart_env.js';

const comma_file_path = 'Cases/Lastname, Firstname/Doe v. X, 193 S.W.3d 727, 727 (Tex. App. 2006).md';

function create_env_with_saved_settings(saved_settings, auto_excluded_files = []) {
  const env = Object.create(SmartEnv.prototype);

  Object.defineProperty(env, 'config', {
    value: {
      default_settings: {
        smart_sources: {
          file_exclusions: 'Untitled',
          folder_exclusions: '',
        },
      },
    },
  });
  Object.defineProperty(env, 'data_fs', {
    value: {
      async exists(path) {
        return path === 'smart_env.json';
      },
      async read() {
        return JSON.stringify(saved_settings);
      },
    },
  });
  Object.defineProperty(env, 'fs', {
    value: { auto_excluded_files },
  });

  return env;
}

test('load_settings rejects non-object roots before installing or writing settings', async () => {
  for (const saved of [[], false, null]) {
    const env = create_env_with_saved_settings(saved);
    await assert.rejects(env.load_settings(), { message: /smart_env\.json/ });
  }
});

test('loading defaults without a settings file does not schedule a save', async () => {
  const env = create_env_with_saved_settings({});
  env.state = 'init';
  env.fs.load_files = async () => {};
  env.data_fs.exists = async path => path === '';
  env.data_fs.write = () => assert.fail('unexpected write');
  await env.load();
  assert.equal(env.settings.smart_sources.file_exclusions, 'Untitled');
  assert.equal(env.smart_settings.save_timeout, null);
});

test('load_settings repairs short-lived array values without persisting runtime exclusions', async () => {
  const auto_excluded_path = 'Generated, overlong source.md';
  const env = create_env_with_saved_settings({
    smart_sources: {
      file_exclusions: [comma_file_path, 'safe.md', '/', '**'],
      folder_exclusions: ['Cases/Lastname, Firstname/**', 'SafeFolder/**', '/**'],
    },
  }, [auto_excluded_path]);

  const settings = await env.load_settings();

  assert.equal(settings.smart_sources.file_exclusions, 'safe.md');
  assert.deepEqual(settings.smart_sources.file_exclusions_list, [comma_file_path, 'safe.md']);
  assert.equal(settings.smart_sources.folder_exclusions, 'SafeFolder/**');
  assert.deepEqual(settings.smart_sources.folder_exclusions_list, [
    'Cases/Lastname, Firstname/**',
    'SafeFolder/**',
  ]);
  assert.equal(settings.smart_sources.file_exclusions_list.includes(auto_excluded_path), false);
});

test('load_settings leaves legacy CSV exclusions parseable for older clients', async () => {
  const env = create_env_with_saved_settings({
    smart_sources: {
      file_exclusions: 'alpha, beta, /, **',
      folder_exclusions: 'Folder, Archive/**, /**',
    },
  });

  const settings = await env.load_settings();

  assert.equal(settings.smart_sources.file_exclusions, 'alpha, beta, /, **');
  assert.equal(settings.smart_sources.folder_exclusions, 'Folder, Archive/**, /**');
  assert.equal('file_exclusions_list' in settings.smart_sources, false);
  assert.equal('folder_exclusions_list' in settings.smart_sources, false);
});
