import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toggleRadio } from '../core/lists.js';

// org-toggle-radio-button as Emacs 30.1 / Org 9.7.11 did it (conformance 0.1.138): the text, point (0-based), keys, and the answer.
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-radio.json', import.meta.url), 'utf8'));
for (const c of cases) test(`radio button ${c.id}`, () => {
  const before = c.text.slice(0, c.point).split('\n');
  const line = before.length - 1;
  const col = before[line].length;
  const prefix = (c.keys.match(/C-u/g) ?? []).length;
  const r = toggleRadio(c.text, line, col, { list: prefix === 0 ? null : prefix >= 2 ? 16 : 4 });
  if (c.error) { assert.equal(r.error, c.error); return; }
  // C-c C-x C-r twice is a second press on the same point
  const again = c.keys === 'C-c C-x C-r C-c C-x C-r';
  const r2 = again ? toggleRadio(r.text, r.line, r.col) : r;
  const lines = r2.text.split('\n');
  assert.equal(r2.text, c.expect);
  assert.equal(lines.slice(0, r2.line).reduce((a, l) => a + l.length + 1, 0) + r2.col, c.expectPoint);
});
