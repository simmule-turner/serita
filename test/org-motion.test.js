import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { orgBeginningOfDefun, orgEndOfDefun, orgDefunAt, orgMarkDefun } from '../core/defun.js';
import { backwardElement, forwardElement } from '../core/motionkeys.js';

// Emacs 30.1 (conformance 0.1.141): C-M-a, C-M-e, C-M-h, M-{ and M-} in an Org buffer with headings, a drawer, a nested list and a preamble.
// Conformance 0.1.149 and 0.1.150: the same keys at every line of about 50 small structures (lists, tables, headings, keywords, blocks, blank lines). Conformance 0.1.154 and 0.1.156 add C-M-a, C-M-e and C-M-h at every point of nested headings and preambles, and C-M-h with a count (C-u 1 to 3) and repeated.
const cases = [...JSON.parse(readFileSync(new URL('./fixtures/emacs-org-motion.json', import.meta.url), 'utf8')), ...JSON.parse(readFileSync(new URL('./fixtures/emacs-org-motion149.json', import.meta.url), 'utf8')), ...JSON.parse(readFileSync(new URL('./fixtures/emacs-org-motion150.json', import.meta.url), 'utf8')), ...JSON.parse(readFileSync(new URL('./fixtures/emacs-org-motion154.json', import.meta.url), 'utf8')), ...JSON.parse(readFileSync(new URL('./fixtures/emacs-org-motion156.json', import.meta.url), 'utf8'))];
for (const c of cases) {
  test(`org motion ${c.id}`, () => {
    const rep = /^C-M-h( C-M-h)+$/.test(c.keys);
    const m = /^(?:C-u (-?\d+) )?(C-M-[aeh]|M-[{}])$/.exec(rep ? 'C-M-h' : c.keys);
    const n = rep ? c.keys.split(' ').length : m[1] === undefined ? 1 : Number(m[1]);
    const key = m[2];
    let r;
    if (key === 'C-M-a') r = orgBeginningOfDefun(c.text, c.point, n);
    else if (key === 'C-M-e') r = orgEndOfDefun(c.text, c.point, n);
    else if (key === 'C-M-h') { const d = orgDefunAt(c.text, c.point); r = n === 1 || d.error ? d : orgMarkDefun(c.text, c.point, rep ? n - 1 : n, rep ? d : null); }
    else r = key === 'M-{' ? backwardElement(c.text, c.point) : forwardElement(c.text, c.point);
    if (c.err) { assert.equal(r.error, c.err); assert.equal(r.pos ?? c.point, c.expectPoint); return; }
    assert.equal(r.error, undefined);
    if (key === 'C-M-h') assert.deepEqual([r.begin, r.end], [c.expectPoint, c.expectMark]);
    else assert.equal(r.pos, c.expectPoint);
  });
}
