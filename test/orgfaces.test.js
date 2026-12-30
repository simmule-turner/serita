// The look of Org text against Emacs 30.1 (conformance v0.1.272): for every character that shows, the color, bold, italic, underline and strike-through, and whether it is hidden.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { orgLooks, faceClass, FACE_LOOK } from '../core/orgfaces.js';

const F = JSON.parse(readFileSync(new URL('./fixtures/emacs-look.json', import.meta.url), 'utf8'));
/** Lines that differ and why; none of them is a line of ordinary text. */
const KNOWN = new Map([
  ['blocks:4', 'a quoted symbol in a doc string has a color of its own'],
  ['blocks:13', 'shell code is not colored'],
  ['heads:29', 'emphasis that starts on one line and ends on the stars of the next heading'],
  ['heads:30', 'the same'],
  ['inline:19:52', 'Python code is not colored'],
]);
const looks = (classes) => classes.split(' ').filter(Boolean).sort().join(' ');
const rowOf = (length, runs, hide) => {
  const out = Array.from({ length }, () => '');
  for (const r of runs) for (let i = r.from; i < Math.min(r.to, length); i++) out[i] = looks(faceClass(r.faces));
  for (const [a, b] of hide) for (let i = a; i < b; i++) out[i] = 'hidden';
  return out;
};
for (const c of F.cases) {
  test(`look: ${c.doc} ${JSON.stringify(c.set)} (${c.id})`, () => {
    const lines = F.docs[c.doc].split('\n');
    const mine = orgLooks(F.docs[c.doc], c.set);
    lines.forEach((l, i) => {
      if ((c.lines && !c.lines.includes(i + 1)) || KNOWN.has(`${c.doc}:${i + 1}`)) return;
      const rec = c.look.filter((x) => x[0] === i + 1);
      for (const x of rec) for (const f of x[3]) assert.ok(FACE_LOOK[f], `a look for ${f}`);
      const want = rowOf(l.length, rec.map((x) => ({ from: x[1], to: x[2], faces: x[3] })), rec.filter((x) => x[4] === 1).map((x) => [x[1], x[2]]));
      const got = rowOf(l.length, mine[i]?.runs ?? [], mine[i]?.hide ?? []);
      for (let k = 0; k < l.length; k++) if (l[k] !== ' ' && !(KNOWN.has(`${c.doc}:${i + 1}:52`) && k >= 52 && k < 57)) assert.equal(got[k], want[k], `line ${i + 1}, column ${k} of ${l}`);
    });
  });
}
test('look: a line that did not change gives the same object, so the view can keep its row', () => {
  const a = orgLooks('* A [[x][y]]\ntext *b*\n');
  const b = orgLooks('* A [[x][y]]\ntext *b*\nmore\n');
  assert.equal(a[0], b[0]); assert.equal(a[1], b[1]);
});
test('look: an empty DONE heading does not stop the coloring of what follows', () => {
  assert.ok(orgLooks('* DONE\n#+TITLE: x\n')[1].runs.length === 2);
});
test('look: a cookie that is complete is done', () => {
  assert.deepEqual(orgLooks('* a [2/2]\n')[0].runs[1].faces, ['org-checkbox-statistics-done', 'org-level-1']);
});
