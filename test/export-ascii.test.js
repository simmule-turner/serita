// Plain-text export against Emacs 30.1 / Org 9.7.11 output (fixture emacs-export-ascii.json, conformance v0.1.98).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { exportAscii } from '../core/export-ascii.js';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-export-ascii.json', import.meta.url), 'utf8'));
const options = (id, c) => {
  const o = { body: c.body, user: 'simmuleturner', email: 'simmuleturner@penguin', now: new Date('2026-11-28') };
  const cs = /:ascii-charset (\S+)\)?/.exec(c.opts);
  if (cs) o.charset = cs[1];
  if (c.width) o.width = c.width;
  if (c.files) o.readFile = (p) => c.files[p];
  if (id === 'af-visible') o.visible = new Set([0, 2]);
  if (id === 'd-visible-text') o.visible = new Set([0, 1, 2, 4]);
  if (c.sub) { const hs = c.input.split('\n').flatMap((l, k) => (/^\*/.test(l) ? [k] : [])); o.subtree = hs[Math.min(2, hs.length - 1)]; }
  if (c.vis && !o.visible) o.visible = new Set([0, 2]);
  return o;
};
// The line that names Emacs and its version is the creator line.
const plain = (s) => s.replace(/\t*[ ]*Emacs 30\.1 \(Org mode 9\.7\.11\)$/, '').replace(/\t*[ ]*Serita$/, '');

// The export names its text in the language of #+LANGUAGE; only English is known so far (the dictionary comes with the next round).
const LATER = new Set();

for (const [id, c] of Object.entries(fixture)) {
  if (LATER.has(id)) continue;
  test(`export ascii: ${id}`, () => {
    let got;
    try { got = exportAscii(c.input, options(id, c)); } catch (e) { got = `ERR:${e.message}`; }
    if (c.error) { assert.match(got, /^ERR:(Org export aborted\.  Unable to resolve link|Unable to resolve link|Definition not found|Cannot include file)/); return; }
    assert.equal(plain(got), plain(c.ascii));
  });
}

test('export ascii: the dictionary falls back to English', async () => {
  const { translate } = await import('../core/dictionary.js');
  assert.equal(translate('Footnotes', 'de', 'ascii'), 'Fußnoten');
  assert.equal(translate('Footnotes', 'xx', 'ascii'), 'Footnotes');
});
