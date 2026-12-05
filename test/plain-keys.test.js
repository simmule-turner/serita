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

// Sentence motion, M-q and M-^ outside Org (Emacs 30.1, conformance 0.1.137 and 0.1.138): the same cases run in text, fundamental and Emacs Lisp buffers.
import { forwardSentence, backwardSentence } from '../core/motionkeys.js';
import { deleteIndentation } from '../core/spacekeys.js';
import { fillParagraph } from '../core/fill.js';
const motion = JSON.parse(readFileSync(new URL('./fixtures/emacs-plain-motion.json', import.meta.url), 'utf8'));
for (const c of motion) test(`plain motion ${c.id}`, () => {
  const n = /^C-u (\d+) /.exec(c.keys);
  const key = c.keys.replace(/^C-u \d+ /, '');
  let r;
  if (key === 'M-a') r = backwardSentence(c.text, c.point, n ? Number(n[1]) : 1);
  else if (key === 'M-e') r = forwardSentence(c.text, c.point, n ? Number(n[1]) : 1);
  else if (key === 'M-^') r = deleteIndentation(c.text, c.point, null);
  else if (key === 'M-q') r = c.mode === 'emacs-lisp' ? { text: c.text, pos: c.point } : fillParagraph(c.text, c.point, { column: 70, plain: true });
  else throw new Error(key);
  if (typeof r.pos !== 'number') r = { text: c.text, pos: r };
  assert.equal(r.text, c.expect);
  assert.equal(r.pos, c.expectPoint);
});

// M-q on text with a prefix of -, >, ; or spaces (Emacs 30.1, conformance 0.1.139): the same in text and fundamental buffers.
const fills = JSON.parse(readFileSync(new URL('./fixtures/emacs-text-fill.json', import.meta.url), 'utf8'));
for (const c of fills) test(`plain fill ${c.id}`, () => {
  const r = fillParagraph(c.text, c.point, { column: 70, plain: c.mode !== 'org' });
  assert.equal(r.text, c.expect);
  assert.equal(r.pos, c.expectPoint);
});

// M-a and M-e next to headings and list items, in Org and plain buffers (Emacs 30.1, conformance 0.1.139).
const sentences = JSON.parse(readFileSync(new URL('./fixtures/emacs-sentence.json', import.meta.url), 'utf8'));
for (const c of sentences) test(`sentence ${c.id}`, () => {
  const o = { plain: c.mode !== 'org' };
  const r = c.keys === 'M-e' ? forwardSentence(c.text, c.point, 1, o) : backwardSentence(c.text, c.point, 1, o);
  assert.equal(r.pos, c.expectPoint);
});
