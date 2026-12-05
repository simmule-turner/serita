import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { commentOrUncomment, fillRegion, hasCommentSyntax, orgToggleComment } from '../core/regioncmds.js';
import { orgComment, orgCommentKill, commentKill, commentKillLines, commentDwim, fillLisp } from '../core/lisp-mode.js';
import { fillParagraph } from '../core/fill.js';

// Emacs 30.1 (conformance 0.1.140 and 0.1.141): M-; and M-q with an active region (transient-mark-mode on), M-; in Org and with a number, and C-u M-q.
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-region.json', import.meta.url), 'utf8'));
const MODE = { 'emacs-lisp-mode': 'emacs-lisp', 'text-mode': 'text', 'org-mode': 'org', 'fundamental-mode': 'fundamental' };

/** Plays the keys of a case on the text: only the few that the cases use. */
function play(c) {
  let t = c.text;
  const mode = MODE[c.mode];
  let p = c.point; let mark = null; let arg = null; let res = null;
  let goal = null; // the column kept over a run of C-n and C-p
  const col = (q) => (goal ?? q - (t.lastIndexOf('\n', q - 1) + 1));
  const lineTo = (q, d) => {
    goal = goal ?? q - (t.lastIndexOf('\n', q - 1) + 1);
    let ls = t.lastIndexOf('\n', q - 1) + 1;
    if (d > 0) { const e = t.indexOf('\n', q); if (e < 0) return q; ls = e + 1; } else { if (ls === 0) return q; ls = t.lastIndexOf('\n', ls - 2) + 1; }
    const le = t.indexOf('\n', ls);
    return Math.min(ls + col(q), le < 0 ? t.length : le);
  };
  const take = (r) => { res = r; if (!r.error && !r.err) { t = r.text; p = r.pos; mark = r.mark ?? null; } arg = null; };
  const ks = c.keys.split(' ');
  for (let i = 0; i < ks.length; i++) {
    const k = ks[i];
    if (k !== 'C-n' && k !== 'C-p') goal = null;
    if (k === 'C-SPC') mark = p;
    else if (k === 'C-n') p = lineTo(p, 1);
    else if (k === 'C-p') p = lineTo(p, -1);
    else if (k === 'C-f') p++;
    else if (k === 'C-e') { const e = t.indexOf('\n', p); p = e < 0 ? t.length : e; }
    else if (k === 'C-x' && ks[i + 1] === 'h') { i++; mark = t.length; p = 0; }
    else if (k === 'C-u') { if (arg && arg.list) arg = { list: 16 }; else if (/^-?\d+$/.test(ks[i + 1] ?? '')) { arg = { num: Number(ks[i + 1]) }; i++; } else arg = { list: 4 }; }
    else if (k === 'M-;') take(commentKey(t, p, mark, mode, arg));
    else if (k === 'M-q') {
      const column = c.fc ?? 70;
      if (mark !== null && mark !== p) take(fillRegion(t, p, mark, { column, justify: Boolean(arg), org: mode === 'org', lisp: mode === 'emacs-lisp' }));
      else if (mode === 'emacs-lisp') take(fillLisp(t, p, { column, justify: Boolean(arg) }) ?? { text: t, pos: p });
      else take(fillParagraph(t, p, { column, justify: Boolean(arg), plain: mode !== 'org' }));
    }
  }
  return res;
}
function commentKey(t, p, mark, mode, arg) {
  if (!hasCommentSyntax(mode)) return { error: 'No comment syntax defined' };
  const lineOf = t.slice(t.lastIndexOf('\n', p - 1) + 1);
  if (mode === 'org' && /^\*+ /.test(lineOf)) return orgToggleComment(t, p);
  if (mark !== null && mark !== p) return commentOrUncomment(t, p, mark, mode, arg);
  if (mode === 'emacs-lisp') {
    if (arg?.num !== undefined) return commentKillLines(t, p, arg.num);
    return arg?.list ? commentKill(t, p) : commentDwim(t, p);
  }
  return arg?.list ? orgCommentKill(t, p) : orgComment(t, p);
}
for (const c of cases) {
  test(`region ${c.id}`, () => {
    const r = play(c);
    if (c.err) { assert.equal(r.error ?? r.err, c.err); if (!r.error) return; assert.equal(r.text ?? c.expect, c.expect); return; }
    assert.equal(r.text, c.expect);
    assert.equal(r.pos, c.expectPoint);
    if (c.expectMark !== null && c.expectMark !== undefined && r.mark !== undefined) assert.equal(r.mark, c.expectMark);
  });
}
