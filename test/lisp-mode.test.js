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

import { fillComment } from '../core/lisp-mode.js';
// Emacs 30.1 (conformance 0.1.138): M-q on a long comment line wraps it at column 70 and repeats the prefix.
test('M-q fills a comment', () => {
  const r = fillComment(';; aaa bbb ccc ddd eee fff ggg hhh iii jjj kkk lll mmm nnn ooo ppp qqq rrr sss ttt uuu vvv www xxx yyy zzz\n', 5);
  assert.equal(r.text, ';; aaa bbb ccc ddd eee fff ggg hhh iii jjj kkk lll mmm nnn ooo ppp qqq\n;; rrr sss ttt uuu vvv www xxx yyy zzz\n');
  assert.equal(r.pos, 5);
});
test('M-q leaves a line that is not a comment alone', () => assert.equal(fillComment('(foo bar)\n', 2), null));
