import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beginningOfDefun, endOfDefun, defunAt } from '../core/defun.js';

// Emacs 30.1 (conformance 0.1.138 and 0.1.139): the text, where point started (0-based), the keys, and where point and the mark ended.
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-defun.json', import.meta.url), 'utf8'));
for (const c of cases) test(`defun ${c.id}`, () => {
  const m = /^(?:C-u (-?\d+) )?(C-M-[aeh])$/.exec(c.keys);
  const n = m[1] === undefined ? 1 : Number(m[1]);
  if (m[2] === 'C-M-a') assert.deepEqual([beginningOfDefun(c.text, c.point, n), c.point], [c.expectPoint, c.expectMark]);
  else if (m[2] === 'C-M-e') assert.deepEqual([endOfDefun(c.text, c.point, n), c.point], [c.expectPoint, c.expectMark]);
  else { const r = defunAt(c.text, c.point); assert.deepEqual([r.begin, r.end], [c.expectPoint, c.expectMark]); }
});
