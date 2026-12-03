// org-clock-into-drawer (default, nil, a name, a count) and org-clock-out-remove-zero-time-clocks against Emacs 30.1 / Org 9.7.11
// (fixture emacs-clock-into-drawer.json, conformance v0.1.113, x9-ci-*; dates are masked).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { clockIn, clockOut, openClock, parseIntoDrawer } from '../core/clock.js';

const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-clock-into-drawer.json', import.meta.url), 'utf8'));
const at = (h, m) => new Date(Date.UTC(2026, 10, 26, h, m));
const mask = (s) => s.replace(/\[\d{4}-\d\d-\d\d [A-Za-z]{3}( \d\d:\d\d)?\]/g, '[DATE]');

for (const c of fx) {
  test(`clock into drawer: ${c.id}`, () => {
    let t = c.input;
    for (const [kind, h, m] of c.ops) {
      if (kind === 'in') t = clockIn(t, 0, at(h, m), c.drawer).text;
      else { const o = openClock(t); t = clockOut(t, o.clockLine, o.start, at(h, m), c.zero).text; }
    }
    assert.equal(mask(t), c.want);
  });
}

test('org-clock-into-drawer as a setting holds it', () => {
  assert.equal(parseIntoDrawer(''), 'LOGBOOK');
  assert.equal(parseIntoDrawer('nil'), null);
  assert.equal(parseIntoDrawer('3'), 3);
  assert.equal(parseIntoDrawer('CLOCKING'), 'CLOCKING');
});

test('a clock of no time that is removed says so', () => {
  const r = clockIn('* A\n', 0, at(9, 0));
  const o = openClock(r.text);
  const out = clockOut(r.text, o.clockLine, o.start, at(9, 0), true);
  assert.equal(out.removed, true);
  assert.equal(out.text, '* A\n');
});
