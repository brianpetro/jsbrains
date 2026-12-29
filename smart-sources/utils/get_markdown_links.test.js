import test from 'node:test';
import assert from 'node:assert/strict';
import { get_markdown_links } from './get_markdown_links.js';

test('decodes URL‑escaped spaces in local markdown links', () => {
  const md = '[Doc](Some%20File.md)';
  const [link] = get_markdown_links(md);
  assert.equal(link.target, 'Some File.md');
});

test('wiki‑links are returned unchanged', () => {
  const md = '[[Some File]]';
  const [link] = get_markdown_links(md);
  assert.equal(link.target, 'Some File');
});

test('external URLs are *not* decoded', () => {
  const md = '[ext](https://example.com/query%20param)';
  const [link] = get_markdown_links(md);
  assert.equal(link.target, 'https://example.com/query%20param');
});

test('standard markdown image links are marked as embedded', () => {
  const md = '![Alt text](images/picture.png)';
  const [link] = get_markdown_links(md);

  assert.equal(link.title, 'Alt text');
  assert.equal(link.target, 'images/picture.png');
  assert.equal(link.embedded, true);
});

test('embedded wiki-links are marked as embedded', () => {
  const md = '![[Some File]]';
  const [link] = get_markdown_links(md);

  assert.equal(link.title, 'Some File');
  assert.equal(link.target, 'Some File');
  assert.equal(link.embedded, true);
});

test('embedded wiki-links with alias are marked as embedded and preserve title', () => {
  const md = '![[Some File|Alias Title]]';
  const [link] = get_markdown_links(md);

  assert.equal(link.title, 'Alias Title');
  assert.equal(link.target, 'Some File');
  assert.equal(link.embedded, true);
});

test('non-embedded links are not marked as embedded', () => {
  const md = [
    '[Doc](Some%20File.md)',
    '[[Some File]]',
    'Text ! [Not embedded](file.md)'
  ].join('\n');

  const links = get_markdown_links(md);

  assert.equal(links.length, 3);
  links.forEach(link => {
    assert.equal(link.embedded, undefined);
  });
});

test('embedded detection is based on immediately preceding character only', () => {
  const md = [
    'Text! [Normal Link](file.md)',
    '!![Also Embedded](img.png)'
  ].join('\n');

  const links = get_markdown_links(md);

  assert.equal(links.length, 2);

  const normal = links.find(l => l.title === 'Normal Link');
  const embedded = links.find(l => l.title === 'Also Embedded');

  assert.ok(normal);
  assert.ok(embedded);

  assert.equal(normal.embedded, undefined);
  assert.equal(embedded.embedded, true);
});

test('handles sections in wiki-links', () => {
  const md = '[[Some File#Section|Alias Title]]';
  const [link] = get_markdown_links(md);
  assert.equal(link.title, 'Alias Title');
  assert.equal(link.target, 'Some File#Section');
  assert.equal(link.section, 'Section');
});