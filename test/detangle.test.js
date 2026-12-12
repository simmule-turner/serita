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
