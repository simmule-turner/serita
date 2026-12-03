// Emacs Lisp indentation against the Emacs oracle (indent-region in emacs-lisp-mode; the oracle's tab characters are written as spaces,
// because Serita indents with spaces only), TAB in a source block, and the coloring of Lisp code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indentLisp } from '../core/lisp-indent.js';
import { fontify } from '../core/lisp-font.js';
import { tabLine } from '../core/babel.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/oracle/lisp-indent.json', import.meta.url), 'utf8'));
for (const c of cases) test(`oracle: ${c.id}`, () => assert.equal(indentLisp(c.input), c.expect));

test('TAB in an emacs-lisp block indents under the block and two spaces', () => {
  const t = '#+begin_src emacs-lisp\n(defun f (x)\n(let ((a 1))\n(+ a x)))\n#+end_src\n';
  const r = tabLine(t, 3);
  assert.equal(r.text.split('\n')[3], '      (+ a x)))');
  assert.equal(r.indent, 6);
  assert.equal(tabLine(t, 0), null);
  assert.equal(tabLine('#+begin_src python\nx\n#+end_src\n', 1), null);
});

test('TAB in an indented block keeps the block indentation', () => {
  const t = '- item\n  #+begin_src emacs-lisp\n  (if a\n  b)\n  #+end_src\n';
  assert.equal(tabLine(t, 3).indent, 8);
});

test('fontify finds comments, strings, keywords, names and constants', () => {
  const f = fontify(';; c\n(defun f (x)\n  "d"\n  (if x :k nil))');
  const cls = (n) => f[n].map((x) => x.cls);
  assert.deepEqual(cls(0), ['fl-comment']);
  assert.deepEqual(cls(1), ['fl-keyword', 'fl-function']);
  assert.deepEqual(cls(2), ['fl-string']);
  assert.deepEqual(cls(3), ['fl-keyword', 'fl-constant', 'fl-constant']);
});

test('fontify leaves quoted lists as data', () => {
  assert.deepEqual(fontify("'(if a b)")[0], []);
});
