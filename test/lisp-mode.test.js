import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { indentLisp } from '../core/lisp-indent.js';
import * as lisp from '../core/lisp-mode.js';
import { forwardSexp, backwardSexp, killSexp, downList, backwardUpList, forwardList } from '../core/sexpkeys.js';
import { fontify } from '../core/lisp-font.js';

const load = (name) => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const untab = (s) => s.split('\n').map((l) => { let o = ''; for (const ch of l) o += ch === '\t' ? ' '.repeat(8 - (o.length % 8)) : ch; return o; }).join('\n');

// Emacs 30.1 (conformance 0.1.138): indent-region on each form, compared with tabs counted as columns.
for (const c of load('emacs-lisp-indent.json')) test(`lisp indent ${c.id}`, () => assert.equal(indentLisp(c.text, { comments: true }), untab(c.expect)));

// The keys, with the text, point (0-based) and what Emacs left.
const RUN = {
  TAB: lisp.tab, RET: lisp.newline, 'C-j': lisp.newlineOnly, DEL: lisp.deleteBackward, 'C-M-q': lisp.indentSexp, 'M-;': lisp.commentDwim, 'C-M-t': lisp.transposeSexps,
  'C-M-f': (t, p) => ({ text: t, pos: forwardSexp(t, p, 1).pos }), 'C-M-b': (t, p) => ({ text: t, pos: backwardSexp(t, p, 1).pos }),
  'C-M-k': (t, p) => { const r = killSexp(t, p, 1); return { text: r.text, pos: r.pos }; },
  'C-M-d': (t, p) => ({ text: t, pos: downList(t, p, 1).pos }), 'C-M-u': (t, p) => ({ text: t, pos: backwardUpList(t, p, 1).pos }), 'C-M-n': (t, p) => ({ text: t, pos: forwardList(t, p, 1).pos }),
};
for (const c of load('emacs-lisp-keys.json')) {
  if (!RUN[c.keys]) continue;
  test(`lisp key ${c.id}`, () => {
    const r = RUN[c.keys](c.text, c.point);
    assert.equal(r.text, c.expect);
    assert.equal(r.pos, c.expectPoint);
  });
}

// Faces: every run of text after font-lock-ensure.
const FACE = { 'font-lock-keyword-face': 'fl-keyword', 'font-lock-function-name-face': 'fl-function', 'font-lock-variable-name-face': 'fl-variable', 'font-lock-constant-face': 'fl-constant', 'font-lock-builtin-face': 'fl-builtin', 'font-lock-type-face': 'fl-type', 'font-lock-warning-face': 'fl-warning', 'font-lock-string-face': 'fl-string', 'font-lock-doc-face': 'fl-string', 'font-lock-comment-face': 'fl-comment', 'font-lock-comment-delimiter-face': 'fl-comment' };
for (const c of load('emacs-lisp-font.json')) test(`lisp faces ${c.id}`, () => {
  const exp = new Array(c.text.length).fill(null);
  for (const [a, b, f] of c.runs) for (let i = a; i < b; i++) exp[i] = f.startsWith('(') ? 'fl-warning' : (FACE[f] ?? null);
  const got = new Array(c.text.length).fill(null);
  const lines = c.text.split('\n');
  let at = 0;
  fontify(c.text).forEach((spans, n) => { for (const s of spans) for (let i = s.from; i < s.to; i++) got[at + i] = s.cls; at += lines[n].length + 1; });
  for (let i = 0; i < c.text.length; i++) if (c.text[i] !== '\n') assert.equal(got[i], exp[i], `${JSON.stringify(c.text.slice(Math.max(0, i - 6), i + 6))} at ${i}`);
});

import { fillLisp } from '../core/lisp-mode.js';
// Emacs 30.1 (conformance 0.1.138): M-q on a long comment line wraps it at column 70 and repeats the prefix.
test('M-q fills a comment', () => {
  const r = fillLisp(';; aaa bbb ccc ddd eee fff ggg hhh iii jjj kkk lll mmm nnn ooo ppp qqq rrr sss ttt uuu vvv www xxx yyy zzz\n', 5);
  assert.equal(r.text, ';; aaa bbb ccc ddd eee fff ggg hhh iii jjj kkk lll mmm nnn ooo ppp qqq\n;; rrr sss ttt uuu vvv www xxx yyy zzz\n');
  assert.equal(r.pos, 5);
});
test('M-q leaves a line that is not a comment alone', () => assert.equal(fillLisp('(foo bar)\n', 2), null));

// Indentation of more forms, from Emacs 30.1 (conformance 0.1.139): indent-region on text that starts at column 0.
const MORE = JSON.parse(readFileSync(new URL('./fixtures/emacs-lisp-indent2.json', import.meta.url), 'utf8'));
const spaces = (s) => s.split('\n').map((l) => l.replace(/^(\t*)( *)/, (a, t, sp) => ' '.repeat(8 * t.length) + sp)).join('\n');
for (const c of MORE) test(`lisp indent ${c.id}`, () => {
  const r = indentLisp(c.text, { comments: true });
  assert.equal(spaces(typeof r === 'string' ? r : r.text), spaces(c.expect));
});

// M-q on docstrings and comments, from Emacs 30.1 (conformance 0.1.138 and 0.1.139).
const FILLS = JSON.parse(readFileSync(new URL('./fixtures/emacs-lisp-fill.json', import.meta.url), 'utf8'));
for (const c of FILLS) test(`lisp fill ${c.id}`, () => {
  const r = fillLisp(c.text, c.point, { column: 70, docColumn: 72 }) ?? { text: c.text, pos: c.point };
  assert.equal(r.text, c.expect);
  assert.equal(r.pos, c.expectPoint);
});

import { commentDwim, commentKill, commentRaw, orgComment } from '../core/lisp-mode.js';
// M-; and C-u M-; (Emacs 30.1, conformance 0.1.139; a batch Emacs has no active region, so these are the no-region answers).
const MC = [['2lines', '(foo a)\n(bar b)\n(baz c)\n', 8, '(foo a)\n(bar b)\t\t\t\t\t;\n(baz c)\n', 21], ['eol', '(foo a)\n(bar b)\n(baz c)\n', 7, '(foo a)\t\t\t\t\t;\n(bar b)\n(baz c)\n', 13], ['codecmt', '(foo a) ; note\n', 2, '(foo a)\t\t\t\t\t; note\n', 14], ['uncomment', ';; (foo a)\n', 3, ';; (foo a)\n', 3], ['blank', '(a\n    \n b)\n', 5, '(a\n ;; \n b)\n', 7]];
for (const [n, t, p, e, ep] of MC) test(`comment-dwim ${n}`, () => { const r = commentDwim(t, p); assert.equal(r.text, e); assert.equal(r.pos, ep); });
test('C-u M-; kills the comment', () => assert.deepEqual(commentKill('(foo a) ; note\n', 2), { text: '(foo a)\n', pos: 2 }));
test('M-; in an Org buffer opens a comment line above', () => assert.deepEqual(orgComment('abc\n', 1), { text: '# \nabc\n', pos: 2 }));

// Run 0.1.186 (Emacs 30.1): M-; and C-u M-; on single Lisp lines, with the cursor at the start of the line.
const LC = [
  ['', ';; ', 3, ';;;; ', 5], ['   ', ';; ', 3, ';;;; ', 5], ['(foo bar)', '(foo bar)\t\t\t\t;', 14, '(foo bar)', 0],
  ['; text', '\t\t\t\t\t; text', 7, '', 0], [';; text', ';; text', 3, '', 0], ['(foo) ; note', '(foo)\t\t\t\t\t; note', 12, '(foo)', 0],
];
for (const [t, d, dp, k, kp] of LC) {
  test(`M-; on ${JSON.stringify(t)} (run 0.1.186)`, () => { const r = commentDwim(`${t}\nnext\n`, 0); assert.equal(r.text, `${d}\nnext\n`); assert.equal(r.pos, dp); });
  test(`C-u M-; on ${JSON.stringify(t)} (run 0.1.186)`, () => { const r = commentRaw(`${t}\nnext\n`, 0); assert.equal(r.text, `${k}\nnext\n`); assert.equal(r.pos, kp); });
}
