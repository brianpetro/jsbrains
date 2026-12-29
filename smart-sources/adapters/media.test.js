import test from 'node:test';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { MediaSourceContentAdapter, infer_mime_type, is_media_key } from './media.js';

const create_adapter = () => new MediaSourceContentAdapter({
  data: {},
  env: { settings: { smart_sources: {} } },
  collection: {
    fs: {
      read: async (path, encoding) => {
        assert.equal(path, 'image.png');
        assert.equal(encoding, 'base64');
        return Buffer.from('hi').toString('base64');
      }
    }
  },
  file: { name: 'image.png', stat: {} },
  file_path: 'image.png'
});

test('adapter marks media sources', () => {
  assert.equal(create_adapter().is_media, true);
});

test('read returns base64 media object', async () => {
  const adapter = create_adapter();
  const result = await adapter.read();
  assert.deepEqual(result, {
    name: 'image.png',
    mime_type: 'image/png',
    content: Buffer.from('hi').toString('base64')
  });
});

test('is_media_key detects media extensions', () => {
  assert.equal(is_media_key('photo.JPG'), true);
  assert.equal(is_media_key('sound.MP3'), true);
  assert.equal(is_media_key('note.txt'), false);
});

test('detect_type delegates to is_media_key', () => {
  assert.equal(MediaSourceContentAdapter.detect_type({ key: 'video.webm' }), true);
  assert.equal(MediaSourceContentAdapter.detect_type({ key: 'doc.md' }), false);
});

test('infer_mime_type resolves audio types', () => {
  assert.equal(infer_mime_type('track.mp3'), 'audio/mpeg');
  assert.equal(infer_mime_type('clip.wav'), 'audio/wav');
});
