// Archived trees and the whole-buffer visibility commands against Emacs 30.1 / Org 9.7.11 (conformance v0.1.92: ar-st-*, ar-gn*, ar-content*):
// #+STARTUP keywords fold archived trees again when org-cycle-open-archived-trees is nil; S-TAB with a number and org-content do not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { analyze, contents, hiddenLines, startupFolds } from '../core/outline.js';

const F = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-archived-startup.json', import.meta.url)));
const T = '* A\n** B :ARCHIVE:\n*** B1\nbody b1\n** C\n*** C1\nbody c1\n* D :ARCHIVE:\n** D1\nbody d1\n* E\n';
const visibleOf = (text, folds) => { const a = analyze(text); const hid = hiddenLines(a.foldables, folds); return text.split('\n').map((_, i) => i + 1).filter((n) => n <= text.split('\n').length - 1 && !hid.has(n - 1)); };

for (const [id, c] of Object.entries(F)) {
  const st = /^ar-st-(\w+)-(nil|t)$/.exec(id);
  const gn = /^ar-gn(\d)-(nil|t)$/.exec(id);
  const ct = /^ar-content(\d?)-(nil|t)$/.exec(id);
  test(`Emacs ${id}`, () => {
    if (st) {
      const text = `#+STARTUP: ${st[1]}\n${T}`;
      assert.deepEqual(visibleOf(text, startupFolds(text, { openArchived: st[2] === 't' })), c.visible);
    } else {
      const n = gn ? Number(gn[1]) : ct[1] ? Number(ct[1]) : undefined;
      const folds = n === 1 ? contents(analyze(T).heads, 1) : contents(analyze(T).heads, n);
      assert.deepEqual(visibleOf(T, folds), c.visible);
    }
  });
}
