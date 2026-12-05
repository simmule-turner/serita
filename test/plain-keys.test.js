import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tab, newline, newlineOnly } from '../core/plaintext.js';

// Cases from Emacs 30.1 (fundamental-mode and text-mode behave the same): the text, point, keys, and what Emacs left.
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-plain-keys.json', import.meta.url), 'utf8'));
const run = (c) => {
  let r = { text: c.text, pos: c.point };
  for (const k of c.keys.split(' ')) {
    if (k === 'TAB') r = tab(r.text, r.pos);
    else if (k === 'RET') r = newline(r.text, r.pos);
    else if (k === 'C-j') r = newlineOnly(r.text, r.pos);
    else if (k === 'C-o') r = { text: `${r.text.slice(0, r.pos)}\n${r.text.slice(r.pos)}`, pos: r.pos };
    else throw new Error(k);
  }
  return r;
};
for (const c of cases) test(`plain keys ${c.id}`, () => {
  const r = run(c);
  assert.equal(r.text, c.expect);
  assert.equal(r.pos, c.expectPoint);
});

// Paragraph motion in the plain modes (Emacs 30.1 conformance 0.1.137): text, point (0-based), and where Emacs left point or the region.
import { forwardParagraph, backwardParagraph, paragraphAt } from '../core/plaintext.js';
const P = 'a\n\nb\nc\n\nd\n';
test('M-} goes to the blank line after the paragraph', () => assert.equal(forwardParagraph(P, 4), 7));
test('M-{ goes to the blank line before the paragraph', () => assert.equal(backwardParagraph(P, 4), 2));
test('M-h marks the paragraph up to the blank line', () => assert.deepEqual(paragraphAt('para one\nstill one\n\npara two\n', 1), { begin: 0, end: 19 }));
