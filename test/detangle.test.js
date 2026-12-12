// org-babel-detangle against the Emacs oracle (run 0.1.176): the code between the link comments goes back into the blocks the comments name.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeLisp } from '../core/elisp.js';
import { detangle, tangle } from '../core/babel.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/oracle/detangle.json', import.meta.url), 'utf8'));
const ctx = () => ({ lisp: makeLisp([]), ask: async () => true, confirm: true, buffer: { name: 'dtsrc.org', file: 'dtsrc.org', modified: false } });

for (const c of cases) {
  test(`oracle: detangle ${c.id}`, async () => {
    const r = await detangle(c.tangled, 'dtout.el', async () => c.before);
    assert.equal(r.files[0].text, c.after);
  });
}

test('the number in a link comment counts every block of the heading, tangled or not', async () => {
  const src = '* Code\n#+begin_src emacs-lisp :tangle no\n(a)\n#+end_src\n#+begin_src emacs-lisp :tangle yes :comments link\n(b)\n#+end_src\n';
  const [[, text]] = await tangle(src, 'dtsrc.org', ctx());
  assert.match(text, /\[Code:2\]/);
});

test('the count is the number of blocks written back', async () => {
  const c = cases[0];
  assert.equal((await detangle(c.tangled, 'dtout.el', async () => c.before)).count, 2);
});

test('a source file that cannot be read is an error', async () => {
  await assert.rejects(detangle(cases[0].tangled, 'x.el', async () => null), /Cannot read/);
});

test('an emptied block is an error (run 0.1.181)', async () => {
  await assert.rejects(detangle(';; [[file:dtsrc.org::*Code][Code:1]]\n;; Code:1 ends here\n', 'dtout.el', async () => '* Code\n#+begin_src emacs-lisp\n(a)\n#+end_src\n'), /Not in tangled code/);
});

test('a renamed source heading is an error (run 0.1.182)', async () => {
  await assert.rejects(detangle(';; [[file:dtsrc.org::*Code][Code:1]]\n(a)\n;; Code:1 ends here\n', 'dtout.el', async () => '* Renamed\n#+begin_src emacs-lisp\n(a)\n#+end_src\n'), /No match for fuzzy expression: \*Code/);
});

test('a heading with fewer blocks than the comment says is skipped and still counted (run 0.1.183)', async () => {
  const tangled = ';; [[file:dtsrc.org::*Code][Code:1]]\n(a-changed)\n;; Code:1 ends here\n;; [[file:dtsrc.org::*Code][Code:2]]\n(b)\n;; Code:2 ends here\n';
  const r = await detangle(tangled, 'dtout.el', async () => '* Code\n#+begin_src emacs-lisp\n(b)\n#+end_src\n');
  assert.equal(r.count, 2);
  assert.match(r.files[0].text, /\(a-changed\)/);
});
