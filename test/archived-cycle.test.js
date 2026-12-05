// org-cycle-open-archived-trees against Emacs 30.1 / Org 9.7.11 (conformance v0.1.91: ar-*): which lines TAB and S-TAB leave visible, and what they say.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analyze, cycle, cycleGlobal, hiddenLines, overview } from '../core/outline.js';

const F = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-archived-cycle.json', import.meta.url)));
const TEXT = '* A\n** B :ARCHIVE:\n*** B1\nbody b1\n** C\n*** C1\nbody c1\n* D :ARCHIVE:\n** D1\nbody d1\n* E\n';
const a = analyze(TEXT);
const visible = (folds) => { const hid = hiddenLines(a.foldables, folds); return TEXT.split('\n').map((_, i) => i + 1).filter((n) => n <= 11 && !hid.has(n - 1)); };

for (const [id, c] of Object.entries(F)) {
  const [, kind, count, option] = /^ar-([adg])(\d)-(nil|t)$/.exec(id) ?? [];
  if (!kind) continue;
  test(`Emacs ${id}`, () => {
    const openArchived = option === 't';
    let folds = overview(a.heads);
    let last = null;
    const said = [];
    for (let i = 0; i < Number(count); i++) {
      if (kind === 'g') {
        const r = cycleGlobal(a.heads, i === 0 ? {} : folds, { openArchived, last });
        folds = r.folds;
        last = r.state;
        said.push(r.state === 'show all' ? 'SHOW ALL' : r.state.toUpperCase());
      } else {
        const r = cycle(a.foldables, folds, kind === 'a' ? 0 : 7, last, { openArchived });
        folds = r.folds;
        last = r.last ?? r.state;
        said.push(r.state.toUpperCase());
      }
    }
    assert.deepEqual(visible(folds), c.visible);
    if (kind !== 'g') assert.deepEqual(said, c.msgs);
  });
}
