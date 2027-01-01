// The smaller Org commands of core/org-moves.js against the recorded answers of Emacs 30.1 (test/fixtures/emacs-org-moves-276.json, conformance 0.1.276).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analyze } from '../core/outline.js';
import * as M from '../core/org-moves.js';

const F = JSON.parse(readFileSync(new URL('./fixtures/emacs-org-moves-276.json', import.meta.url), 'utf8'));
const offset = (t, line, col) => { const ls = t.split('\n'); let o = 0; for (let i = 1; i < line; i++) o += ls[i - 1].length + 1; return o + Math.min(col, ls[line - 1]?.length ?? 0); };
const place = (t, p) => { const b = t.slice(0, p).split('\n'); return [b.length, b.at(-1).length]; };
const lineOf = (t, p) => place(t, p)[0] - 1;
const downBy = (t, p, n) => offset(t, Math.min(place(t, p)[0] + n, t.split('\n').length), 0);

/** One command of a case: {text, pos, error, said}. */
function act(kind, chord, t, p, n, region, st) {
  if (kind === 'up') return M.upElement(t, p);
  if (kind === 'down') return M.downElement(t, p);
  if (kind === 'nextlink' || kind === 'prevlink') {
    const dir = kind === 'nextlink' ? 1 : -1;
    const hit = M.linkFrom(t, st.failed ? (dir > 0 ? -1 : t.length) : p, dir);
    st.failed = hit === null;
    return hit === null ? {} : { pos: hit };
  }
  if (kind === 'fixed') return M.toggleFixedWidth(t, p, region);
  if (kind === 'ordered') { const h = analyze(t).heads.findLast((x) => x.line <= lineOf(t, p)); return h ? M.toggleOrdered(t, h.line) : { error: 'Before first headline' }; }
  if (kind === 'tree') return M.listToSubtree(t, lineOf(t, p));
  if (kind === 'clock') return M.shiftClock(t, p, chord.endsWith('up>') ? 1 : -1, n);
  return M.changeNumber(t, p, (n ?? 1) * (chord.endsWith('left>') ? -1 : 1));
}

/** Where Serita differs on purpose, or the recorded answer is an error of Emacs itself. */
const SKIP = (c, t, p) => {
  if (c.kind === 'tree') return !/C-\*$/.test(c.keys);
  if (c.kind !== 'clock') return false;
  if (!/C-S-<(up|down)>$/.test(c.keys)) return true;
  const line = t.split('\n')[c.line - 1];
  if (!/^CLOCK/.test(line)) return false;
  return /number-or-marker/.test(c.error ?? '') || !/--/.test(line); // on a bracket Emacs stops with a Lisp error; on a clock that runs it also moves the next date in the file
};

for (const kind of ['up', 'down', 'nextlink', 'prevlink', 'fixed', 'ordered', 'tree', 'clock', 'num']) {
  test(`${kind} as Emacs 30.1`, () => {
    let n = 0;
    const bad = [];
    for (const c of F.cases.filter((x) => x.kind === kind)) {
      let t = F.docs[c.doc];
      let p = offset(t, c.line, c.col);
      if (SKIP(c, t, p)) continue;
      n++;
      let count = null; let mark = null; let error; const st = {};
      const keys = c.keys.split(' ');
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (k === 'C-u') { count = /^-?\d+$/.test(keys[i + 1] ?? '') ? Number(keys[++i]) : 4; continue; }
        if (k === 'C-SPC') { mark = p; continue; }
        if (k === 'C-n') { p = downBy(t, p, 1); continue; }
        if (k === 'C-e') { const e = t.indexOf('\n', p); p = e < 0 ? t.length : e; continue; }
        if (k === 'C-c') { i++; if (keys[i] === 'C-x') i++; }
        const r = act(kind, keys[i], t, p, count, mark === null ? null : [Math.min(mark, p), Math.max(mark, p)], st);
        count = null;
        if (r.error) { error = r.error; continue; }
        if (r.remap) { let l = lineOf(t, p); while (r.remap(l) === null) l++; p = offset(r.text, r.remap(l) + 1, 0); } // the cursor goes with its line
        t = r.text ?? t; p = r.pos ?? p;
      }
      const want = c.text === undefined ? F.docs[c.doc] : F.texts[c.text];
      const at = place(t, p);
      if (t !== want) bad.push([c.id, 'text', t, want]);
      else if (!['ordered'].includes(kind) && !c.error && at.join() !== c.to.join()) bad.push([c.id, 'cursor', at.join(), c.to.join()]);
      else if (c.error && !error && !/buffer/i.test(c.error)) bad.push([c.id, 'error', '-', c.error]);
      else if (error && !c.error) bad.push([c.id, 'error', error, '-']);
    }
    assert.ok(n > 0);
    assert.equal(bad.map((b) => JSON.stringify(b)).join('\n'), '', `${bad.length} of ${n}: ${bad.map((b) => b[0]).join(', ')}`);
  });
}

test('C-x n e and C-x n b narrow from the line Emacs does', () => {
  const bad = [];
  for (const c of F.cases.filter((x) => ['element', 'block'].includes(x.kind) && !/n [eb] /.test(x.keys))) {
    const t = F.docs[c.doc];
    const p = offset(t, c.line, c.col);
    const r = c.kind === 'element' ? M.elementLines(t, p) : M.blockLines(t, c.line - 1);
    const got = r ? r.from + 1 : null;
    const want = c.narrowed ? c.top ?? 1 : null;
    if (got !== want) bad.push([c.id, got, want]);
  }
  assert.deepEqual(bad, []);
});
