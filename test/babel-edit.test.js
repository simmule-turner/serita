// Babel's expand (C-c C-v v) and demarcate (C-c C-v d) against the Emacs oracle, and removing every result.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeLisp } from '../core/elisp.js';
import { demarcate, expandBlock, removeAllResults } from '../core/babel.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/oracle/babel-edit.json', import.meta.url), 'utf8'));
const ctx = () => ({ lisp: makeLisp([]), ask: async () => true, confirm: false });

for (const c of cases) {
  test(`oracle: ${c.id}`, async () => {
    if (c.kind === 'expand') assert.equal((await expandBlock(c.input, c.line, ctx())).code, c.expect);
    else {
      const r = demarcate(c.input, c.at, { region: c.region ? { from: c.region[0], to: c.region[1] } : null });
      assert.equal(r.text, c.expect);
      assert.equal(r.point, c.point);
    }
  });
}

test('removing every result leaves the blocks', async () => {
  const t = '#+begin_src emacs-lisp\n1\n#+end_src\n\n#+RESULTS:\n: 1\n\n#+begin_src emacs-lisp\n2\n#+end_src\n\n#+RESULTS:\n: 2\n';
  assert.equal(removeAllResults(t), '#+begin_src emacs-lisp\n1\n#+end_src\n\n#+begin_src emacs-lisp\n2\n#+end_src\n');
});

test('prepareExport reports where each line of the copy came from', async () => {
  const { prepareExport } = await import('../core/babel.js');
  const t = '* A\n#+begin_src emacs-lisp :exports both\n(+ 1 2)\n#+end_src\n* B\ntext\n';
  const origin = [];
  const out = await prepareExport(t, ctx(), () => false, origin);
  assert.equal(out.split('\n').length, origin.length);
  assert.deepEqual(origin, [0, 1, 2, 3, null, null, 4, 5, 6]);
  assert.equal(out.split('\n')[origin.indexOf(4)], '* B');
});
