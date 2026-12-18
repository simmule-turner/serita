// Clock in, out and cancel under the drawer settings, on seven kinds of entry, against what Emacs 30.1 (Org 9.7.11) did in conformance round 0.1.219.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cancelClock, clockIn, clockOut, openClock } from '../core/clock.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/clock-oracle-219.json', import.meta.url), 'utf8'));
const at = (h, m) => new Date(Date.UTC(2026, 10, 26, h, m));
const HEAD = { one: /^\* TODO Task one/, two: /^\* TODO Task two/, sub: /^\*\* TODO Sub of two/, done: /^\* DONE Done task/, plain: /^\* Plain heading/, log: /^\* TODO Task with log/, old: /^\* TODO Task with old clock/ };
const DRAWER = { s0: 'LOGBOOK', 'drawer-t': 'LOGBOOK', 'drawer-nil': null, 'drawer-name': 'CLOCKING', 'drawer-2': 2, logdrawer: null, 'zero-rm': 'LOGBOOK' };
const SEQ = { inout: [['in', 9, 30], ['out', 10, 0]], 'inout-long': [['in', 9, 30], ['out', 15, 47]], 'inout-odd': [['in', 9, 32], ['out', 10, 7]], zero: [['in', 9, 30], ['out', 9, 30]], cancel: [['in', 9, 30], ['cancel']], twice: [['in', 9, 30], ['out', 10, 0], ['in', 10, 15], ['out', 10, 45]] };

test('clocking agrees with Emacs', () => {
  const bad = [];
  for (const [seq, head, set, want] of fx.cases) {
    let t = fx.doc;
    const find = () => t.split('\n').findIndex((l) => HEAD[head].test(l));
    for (const op of SEQ[seq]) {
      if (op[0] === 'in') t = clockIn(t, find(), at(op[1], op[2]), DRAWER[set]).text;
      else { const k = openClock(t); t = op[0] === 'out' ? clockOut(t, k.clockLine, k.start, at(op[1], op[2]), set === 'zero-rm').text : cancelClock(t, k.clockLine).text; }
    }
    if (t !== want) bad.push(`${seq} ${head} ${set}`);
  }
  assert.deepEqual(bad, []);
  assert.ok(fx.cases.length >= 100);
});
