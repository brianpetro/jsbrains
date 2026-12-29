import test from 'node:test';
import assert from 'node:assert/strict';
import { insert_pdf } from './insert_pdf.js';

test('insert_pdf appends pdf file to last user message', async () => {
  const pdfPath = 'sample.pdf';
  const minimalPdf = '%PDF-1.1\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF';

  const request = { messages: [{ role: 'user', content: [] }] };
  const fs = { read(path, encoding) {
    assert.equal(path, pdfPath);
    return Buffer.from(minimalPdf).toString(encoding);
  } };

  await insert_pdf(request, pdfPath, fs);

  const msg = request.messages[0];
  assert.equal(msg.content[0].type, 'file');
  assert.equal(msg.content[0].file.filename, pdfPath);
  assert.equal(msg.content[0].file.file_data, 'data:application/pdf;base64,' + Buffer.from(minimalPdf).toString('base64'));
});
