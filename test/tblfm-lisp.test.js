process.env.TZ = 'UTC'; // the oracle ran in UTC; dates read as local time, so the expected answers hold in that zone
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
process.env.TZ = 'UTC'; // the oracle ran in UTC, and date-to-time reads local time
const { recalc } = await import('../core/tblfm.js');

// Each case is one '(...) formula in a one-field table (or the table of a bug report), recalculated by Emacs 30.1 / Org 9.7.11; the expected text is the whole table Emacs left.
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-tblfm-lisp.json', import.meta.url), 'utf8'));
for (const c of cases) {
  test(`table Lisp formula ${c.id}: ${c.question}`, () => {
    const got = recalc(c.input, c.input.split('\n').findIndex((l) => l.startsWith('#+TBLFM')));
    assert.equal(got.error, undefined);
    assert.equal(got.text.replace(/\n$/, ''), c.expect.replace(/\n$/, ''));
  });
}
