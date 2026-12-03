import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { action } from '../core/footnote.js';

const cases = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-footnote.json', import.meta.url), 'utf8'));

for (const c of cases) {
  test(`footnote ${c.id} matches Emacs`, () => {
    const r = action(c.input, c.line, c.col, { prefix: c.prefix, choice: c.answer, label: c.answer, opts: c.opts });
    assert.equal(r.text ?? c.input, c.text);
    if (c.point) assert.deepEqual([r.line, r.col], c.point);
  });
}

// org-footnote-auto-label values, as Emacs 30.1 (conformance v0.1.117)
const FN = 'First paragraph.\n\nSecond paragraph here.\n';
test('footnote label anonymous makes [fn::] and defines nothing', () => {
  const r = action(FN, 0, 7, { opts: { autoLabel: 'anonymous' } });
  assert.equal(r.text, 'First p[fn::]aragraph.\n\nSecond paragraph here.\n');
});
test('footnote label random makes 15 hexadecimal digits', () => {
  const r = action(FN, 0, 7, { opts: { autoLabel: 'random' } });
  const m = /^First p\[fn:([0-9a-f]{15})\]aragraph\.\n\nSecond paragraph here\.\n\n\* Footnotes\n\n\[fn:([0-9a-f]{15})\] \n$/.exec(r.text);
  assert.ok(m && m[1] === m[2]);
});
test('footnote label confirm and nil ask; any other value numbers', () => {
  assert.deepEqual(action(FN, 0, 7, { opts: { autoLabel: 'confirm' } }), { need: 'label' });
  assert.deepEqual(action(FN, 0, 7, { opts: { autoLabel: 'nil' } }), { need: 'label' });
  assert.match(action(FN, 0, 7, { opts: { autoLabel: 'bogus' } }).text, /\[fn:1\]aragraph/);
});
