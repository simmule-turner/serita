// Timestamp editing against what Emacs 30.1 (Org 9.7.11) did in conformance round 0.1.218: S-up and S-down on every part of a timestamp, day shifts,
// number prefixes, changes by unit, the active and inactive toggle and the time of a range, on eighteen lines of timestamps and with three roundings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as TS from '../core/timestamp.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/stamp-oracle-218.json', import.meta.url), 'utf8'));
const lines = (t) => t.split('\n');
const offOf = (t, ln, col) => lines(t).slice(0, ln).reduce((n, x) => n + x.length + 1, 0) + Math.min(col, lines(t)[ln].length);
function mine(c) {
  const { cmd, line, col, text } = c;
  const off = offOf(text, line, col);
  const STEP = { r5: 5, r15: 15, r1: 1 }[c.set] ?? 5;
  const run = (dir, o = {}) => { const r = TS.shiftStamp(text, off, dir, { ...o, step: STEP }); if (!r) throw new Error('Not at a timestamp'); return r; };
  const chg = (n, u) => { const r = TS.changeStamp(text, off, n, u); if (!r) throw new Error('Not at a timestamp'); return r; };
  switch (cmd) {
    case 'up': return run(1);
    case 'down': return run(-1);
    case 'up3': return run(1, { count: 3 });
    case 'down3': return run(-1, { count: 3 });
    case 'chY': return chg(1, 'year'); case 'chM': return chg(1, 'month'); case 'chD': return chg(-1, 'day'); case 'chH': return chg(1, 'hour');
    case 'chN': return chg(5, 'minute'); case 'chN2': return chg(-7, 'minute'); case 'chW': return chg(1, 'week');
    case 'evalrange': { const r = TS.evaluateRange(text, off); if (!r) throw new Error('Not at a timestamp range'); return { text, pos: off, said: r.said }; }
    case 'toggle': { const r = TS.toggleStampType(text, off); if (!r) throw new Error('Not at a timestamp'); return r; }
    case 'upday': case 'sright': return run(1, { sideways: true });
    case 'downday': case 'sleft': return run(-1, { sideways: true });
  }
  return null;
}

test('timestamp commands agree with Emacs', () => {
  const bad = [];
  for (const [set, cmd, line, col, k] of fx.cases) {
    let got;
    try { got = mine({ set, cmd, line, col, text: fx.doc }).text; } catch { got = null; }
    const want = k === null ? null : fx.texts[k];
    if (got !== want && !(got === null && want === fx.doc)) bad.push(`${cmd} ${set} ${line} ${col}`);
  }
  assert.deepEqual(bad.slice(0, 10), []);
  assert.ok(fx.cases.length > 6000);
});
