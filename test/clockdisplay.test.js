import test from 'node:test';
import assert from 'node:assert/strict';
import { clockDisplay } from '../core/clockdisplay.js';

// The overlays Emacs 30.1 made for org-clock-display (conformance 0.1.138, window of 80 columns): the last character of each headline
// is shown as itself, dots, and the time clocked under the heading.
const TEXT = '* A\n** B\n   CLOCK: [2026-11-01 Sun 09:00]--[2026-11-01 Sun 10:30] =>  1:30\n** C\n   CLOCK: [2026-11-02 Mon 09:00]--[2026-11-02 Mon 09:45] =>  0:45\n* D\n';
test('clock display of three headings', () => {
  const r = clockDisplay(TEXT);
  assert.deepEqual(r.map((x) => [x.line, x.minutes]), [[0, 135], [1, 90], [3, 45]]);
  assert.equal(r[0].display, `A${'·'.repeat(57)}      2:15 `);
  assert.equal(r[1].display, `B${'·'.repeat(56)}      1:30 `);
  assert.equal(r[2].display, `C${'·'.repeat(56)}      0:45 `);
});
test('a heading with nothing clocked has no overlay', () => assert.equal(clockDisplay('* D\n').length, 0));
test('a time block counts only the clocks inside it', () => {
  const r = clockDisplay(TEXT, 71, { from: new Date(Date.UTC(2026, 10, 2)), to: new Date(Date.UTC(2026, 10, 3)) });
  assert.deepEqual(r.map((x) => [x.line, x.minutes]), [[0, 45], [3, 45]]);
});
