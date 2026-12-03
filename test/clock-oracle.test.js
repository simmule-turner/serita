// Clock in, out, cancel, the drawer and the update of a clock line against the Emacs oracle (conformance v0.1.126).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cancelClock, clockIn, clockOut, openClock, updateClockLine } from '../core/clock.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/oracle/clock-buffers.json', import.meta.url), 'utf8'));
const at = (h, m, day = 26) => new Date(Date.UTC(2026, 10, day, h, m));
const clean = (s) => s.replace(/\[\d{4}-\d\d-\d\d [A-Z][a-z][a-z]( [0-9:]+)?\]/g, '[DATE]').replace(/<\d{4}-\d\d-\d\d [A-Z][a-z][a-z]( [0-9:]+)?>/g, '<DATE>');

for (const c of cases) {
  test(`oracle: clock ${c.id}`, () => {
    let t = c.text;
    for (const op of c.ops) {
      if (op[0] === 'in') t = clockIn(t, op[1], at(op[2], op[3], op[5]), op[4] === undefined ? 'LOGBOOK' : op[4]).text;
      else if (op[0] === 'out') { const k = openClock(t); t = clockOut(t, k.clockLine, k.start, at(op[1], op[2], op[4]), op[3] ?? false).text; }
      else if (op[0] === 'cancel') t = cancelClock(t, openClock(t).clockLine).text;
      else if (op[0] === 'upd') t = updateClockLine(t, op[1])?.text ?? t;
    }
    assert.equal(clean(t), c.expect);
  });
}
