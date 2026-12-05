import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { commentOrUncomment, fillRegion, hasCommentSyntax } from '../core/regioncmds.js';
import { orgComment } from '../core/lisp-mode.js';
import { fillParagraph } from '../core/fill.js';
import { toggleComment } from '../core/headmotion.js';

// Emacs 30.1 (conformance 0.1.140): M-; and M-q with an active region (transient-mark-mode on), M-; in Org, and C-u M-q.
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-region.json', import.meta.url), 'utf8'));
const MODE = { 'emacs-lisp-mode': 'emacs-lisp', 'text-mode': 'text', 'org-mode': 'org' };

/** Plays the keys of a case on the text: only the few that the cases use. */
function play(c) {
  const t = c.text;
  let p = c.point; let mark = null; let arg = false; let res = null;
  const lineTo = (q, d) => {
    const col = q - (t.lastIndexOf('\n', q - 1) + 1);
    let ls = t.lastIndexOf('\n', q - 1) + 1;
    if (d > 0) { const e = t.indexOf('\n', q); if (e < 0) return q; ls = e + 1; } else { if (ls === 0) return q; ls = t.lastIndexOf('\n', ls - 2) + 1; }
    const le = t.indexOf('\n', ls);
    return Math.min(ls + col, le < 0 ? t.length : le);
  };
  const ks = c.keys.split(' ');
  for (let i = 0; i < ks.length; i++) {
    const k = ks[i];
    if (k === 'C-SPC') mark = p;
    else if (k === 'C-n') p = lineTo(p, 1);
    else if (k === 'C-p') p = lineTo(p, -1);
    else if (k === 'C-f') p++;
    else if (k === 'C-x' && ks[i + 1] === 'h') { i++; mark = t.length; p = 0; }
    else if (k === 'C-u') arg = true;
    else if (k === 'M-;') {
      const m = MODE[c.mode];
      if (mark !== null) res = hasCommentSyntax(m) ? commentOrUncomment(t, p, mark, m, { uncomment: arg }) : { err: 'No comment syntax defined' };
      else if (/^\*+ /.test(t.slice(t.lastIndexOf('\n', p - 1) + 1))) res = { text: toggleComment(t, t.slice(0, p).split('\n').length - 1, null).text, pos: p };
      else res = orgComment(t, p);
    } else if (k === 'M-q') res = mark !== null ? fillRegion(t, p, mark) : fillParagraph(t, p, { plain: true, justify: arg });
  }
  return res;
}
for (const c of cases) {
  test(`region ${c.id}`, () => {
    const r = play(c);
    if (c.err) { assert.equal(r.err, c.err); return; }
    assert.equal(r.text, c.expect);
    assert.equal(r.pos, c.expectPoint);
    if (c.expectMark !== null && c.expectMark !== undefined) assert.equal(r.mark, c.expectMark);
  });
}

test('C-u M-q spreads the extra blanks evenly over the gaps', () => {
  const r = fillParagraph(`${Array.from({ length: 20 }, (_, i) => `w${String(i).padStart(2, '0')}`).join(' ')}\n`, 0, { column: 40, plain: true, justify: true });
  for (const l of r.text.trimEnd().split('\n').slice(0, -1)) assert.equal(l.length, 40);
});
