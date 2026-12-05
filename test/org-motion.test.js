import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { orgBeginningOfDefun, orgEndOfDefun, orgDefunAt } from '../core/defun.js';
import { backwardElement, forwardElement } from '../core/motionkeys.js';

// Emacs 30.1 (conformance 0.1.141): C-M-a, C-M-e, C-M-h, M-{ and M-} in an Org buffer with headings, a drawer, a nested list and a preamble.
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-org-motion.json', import.meta.url), 'utf8'));
for (const c of cases) {
  test(`org motion ${c.id}`, () => {
    const m = /^(?:C-u (-?\d+) )?(C-M-[aeh]|M-[{}])$/.exec(c.keys);
    const n = m[1] === undefined ? 1 : Number(m[1]);
    const key = m[2];
    let r;
    if (key === 'C-M-a') r = orgBeginningOfDefun(c.text, c.point, n);
    else if (key === 'C-M-e') r = orgEndOfDefun(c.text, c.point, n);
    else if (key === 'C-M-h') r = orgDefunAt(c.text, c.point);
    else r = key === 'M-{' ? backwardElement(c.text, c.point) : forwardElement(c.text, c.point);
    if (c.err) { assert.equal(r.error, c.err); assert.equal(r.pos ?? c.point, c.expectPoint); return; }
    assert.equal(r.error, undefined);
    if (key === 'C-M-h') assert.deepEqual([r.begin, r.end], [c.expectPoint, c.expectMark]);
    else assert.equal(r.pos, c.expectPoint);
  });
}
