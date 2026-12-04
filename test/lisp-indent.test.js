// Emacs Lisp indentation against the Emacs oracle (indent-region in emacs-lisp-mode; the oracle's tab characters are written as spaces,
// because Serita indents with spaces only), TAB in a source block, and the coloring of Lisp code.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indentLisp } from '../core/lisp-indent.js';
import { fontify } from '../core/lisp-font.js';
import { tabLine } from '../core/babel.js';
import { readForms } from '../core/lisp-read.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/oracle/lisp-indent.json', import.meta.url), 'utf8'));
for (const c of cases) test(`oracle: ${c.id}`, () => assert.equal(indentLisp(c.input), c.expect));

const tabs = JSON.parse(readFileSync(new URL('./fixtures/oracle/lisp-tab.json', import.meta.url), 'utf8'));
for (const c of tabs) test(`oracle TAB: ${c.id}`, () => assert.equal(tabLine(c.input, c.line)?.text ?? c.input, c.expect));
test('TAB in a block of another language puts its code two spaces in, as Emacs does (conformance 0.1.132)', () => assert.equal(tabLine('#+begin_src python\nx\n#+end_src\n', 1).text, '#+begin_src python\n  x\n#+end_src\n'));

// font-lock: the faces as Emacs names them, string and doc faces counted as one, comment and comment-delimiter faces as one
const FACE = { 'fl-keyword': 'font-lock-keyword-face', 'fl-function': 'font-lock-function-name-face', 'fl-variable': 'font-lock-variable-name-face', 'fl-constant': 'font-lock-constant-face', 'fl-builtin': 'font-lock-builtin-face', 'fl-type': 'font-lock-type-face', 'fl-warning': 'font-lock-warning-face', 'fl-string': 'font-lock-string-face', 'fl-comment': 'font-lock-comment-face' };
const NORM = { 'font-lock-doc-face': 'font-lock-string-face', 'font-lock-comment-delimiter-face': 'font-lock-comment-face' };
const merge = (a) => { const r = []; for (const [t, f] of a) { const s = t.replace(/\s+/g, ''); if (!s) continue; if (r.length && r[r.length - 1][1] === f) r[r.length - 1][0] += s; else r.push([s, f]); } return r; };
const fonts = JSON.parse(readFileSync(new URL('./fixtures/oracle/lisp-font.json', import.meta.url), 'utf8'));
for (const c of fonts) {
  test(`oracle font-lock: ${c.id}`, () => {
    const want = merge((readForms(c.oracle, { floats: true })[0] ?? []).map(([t, f]) => [t, NORM[f.sym] ?? f.sym]));
    const lines = c.code.split('\n');
    const got = [];
    fontify(c.code).forEach((sp, i) => sp.slice().sort((a, b) => a.from - b.from).forEach((x) => got.push([lines[i].slice(x.from, x.to), FACE[x.cls]])));
    assert.deepEqual(merge(got), want);
  });
}
