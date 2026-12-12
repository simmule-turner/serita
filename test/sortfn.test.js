import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sortRows, sortFunctions } from '../core/table.js';
import { emacsSort } from '../core/sortfn.js';

// Sorting a table with the user's own functions, checked against what Emacs 30.1 gave (conformance 0.1.165: org-table-sort-lines with ?f and ?F).
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-sortfn.json', import.meta.url), 'utf8'));

for (const c of cases) {
  if (c.id === 'x65-s-region') continue; // a region set in batch Emacs leaves point outside the table; the app has no region sort
  test(`sort ${c.id}: ${c.kind} ${c.getkey} ${c.compare}`, () => {
    const lines = c.text.split('\n');
    const col = c.col;
    const line = c.line - 1;
    let r;
    try { r = sortRows(c.text, line, col, c.kind.slice(1), sortFunctions(c.getkey, c.compare === 'nil' ? '' : c.compare)); } catch (e) { r = { error: e.message, text: c.text }; }
    if (c.expect.ok) {
      assert.equal(r.error, undefined, r.error);
      assert.equal(r.text, c.expect.text);
    } else {
      assert.equal(r.error, c.expect.error);
      assert.equal(r.text, c.expect.text);
    }
    void lines;
  });
}

test('emacsSort is stable and asks first whether the second item goes before the first', () => {
  const asked = [];
  const out = emacsSort([{ k: 2, n: 'a' }, { k: 1, n: 'b' }, { k: 2, n: 'c' }, { k: 1, n: 'd' }], (x, y) => { asked.push([x.n, y.n]); return x.k < y.k; });
  assert.deepEqual(out.map((x) => x.n), ['b', 'd', 'a', 'c']);
  assert.deepEqual(asked[0], ['b', 'a']);
});
