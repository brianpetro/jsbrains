import test from 'node:test';
import assert from 'node:assert/strict';
import { ImageContextItemAdapter } from './image.js';
import { PdfContextItemAdapter } from './pdf.js';

for (const [adapter_class, source_path, mime_type, media_type] of [
  [ImageContextItemAdapter, 'Images/original.PNG', 'image/png', 'image_url'],
  [ImageContextItemAdapter, 'Images/original.jpg', 'image/jpg', 'image_url'],
  [ImageContextItemAdapter, 'Images/original.svg', 'image/svg', 'image_url'],
  [PdfContextItemAdapter, 'Documents/original.PDF', 'application/pdf', 'pdf_url'],
]) {
  test(`media adapter preserves source paths, bytes and existing MIME metadata: ${source_path}`, async () => {
    const calls = [];
    const bytes = new Uint8Array([0, 128, 255]).buffer;
    const item = {
      key: 'alias.data', data: { source_path },
      env: { fs: {
        async read_binary(path) { calls.push(['binary', path]); return bytes; },
        async read(path, encoding) { calls.push([encoding, path]); return 'AID/'; },
      } },
    };
    const adapter = new adapter_class(item);
    assert.equal(adapter.mime_type, mime_type);
    assert.equal(await adapter.get_binary(), bytes);
    assert.deepEqual(calls, [['binary', source_path]]);
    assert.deepEqual(await adapter.get_base64(), {
      type: media_type,
      key: item.key,
      name: source_path.split('/').pop(),
      url: `data:${mime_type};base64,AID/`,
    });
    assert.deepEqual(calls, [['binary', source_path], ['base64', source_path]]);
  });
}

for (const adapter_class of [ImageContextItemAdapter, PdfContextItemAdapter]) {
  test(`${adapter_class.name} binary reads preserve filesystem results and thrown errors`, async () => {
    const item = { key: 'original.png', env: { fs: {} } };
    const adapter = new adapter_class(item);
    for (const result of [
      new Uint8Array([99, 0, 128, 255, 88]).subarray(1, 4),
      Buffer.from([99, 0, 128, 255, 88]).subarray(1, 4),
      new ArrayBuffer(0), null, { error: 'Read failed' },
    ]) {
      item.env.fs.read_binary = async path => { assert.equal(path, item.key); return result; };
      assert.equal(await adapter.get_binary(), result);
    }
    const error = new Error('Read threw');
    item.env.fs.read_binary = async () => { throw error; };
    await assert.rejects(() => adapter.get_binary(), err => err === error);
  });
}
