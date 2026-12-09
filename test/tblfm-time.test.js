process.env.TZ = 'UTC'; // the oracle ran in UTC; dates read as local time, so the expected answers hold in that zone
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recalc } from '../core/tblfm.js';
import { evalLisp } from '../core/tblisp.js';

// The lipid table of the bug report: column 2 is what Emacs 30.1 computed from the dates with date-to-time, time-subtract, float-time and format.
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-tblfm-time.json', import.meta.url), 'utf8'));
for (const c of cases) {
  test(`table formula ${c.id}`, () => {
    const got = recalc(c.input, c.line);
    assert.equal(got.error, undefined);
    const cells = (t) => t.split('\n').filter((l) => /^\| \d{4}/.test(l)).map((l) => l.split('|')[2].trim());
    assert.deepEqual(cells(got.text), cells(c.expect));
  });
}
test('time-subtract gives a time that float-time reads', () => {
  assert.equal(evalLisp('(float-time (time-subtract (date-to-time "2020-01-02") (date-to-time "2020-01-01")))'), '86400.0');
  assert.equal(evalLisp('(float-time 2.5)'), '2.5');
});
