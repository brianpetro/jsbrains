import test from 'node:test';
import assert from 'node:assert/strict';
import { escape_html } from './escape_html.js';

test('escape_html converts special chars', () => {
  const html = '<div>Tom & "Jerry"</div>';
  const out = escape_html(html);
  assert.equal(out, '&lt;div&gt;Tom &amp; &quot;Jerry&quot;&lt;/div&gt;');
});
