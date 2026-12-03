// Clock lines (C-c C-c), org-clock-report, dynamic blocks, effort strings and duration formats against Emacs 30.1 / Org 9.7.11
// (fixture emacs-clock-x9.json, conformance v0.1.113; clock reports ran on 2026-12-03 UTC).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { updateClockLine } from '../core/clock.js';
import { clockReport, updateAllBlocks, updateBlock } from '../core/clocktable.js';
import { effortMinutes } from '../core/effort.js';
import { parseFormat, fromMinutes, DEFAULT_FORMAT_TEXT } from '../core/duration.js';

const fx = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-clock-x9.json', import.meta.url), 'utf8'));
const NOW = new Date(Date.UTC(2026, 11, 3, 0, 30));
const norm = (s) => s.replace(/\/tmp\/c111\/FILE/g, '/tmp/FILE').replace(/[ ]+/g, ' ').replace(/-[-+]*/g, '-').replace(/\[\d{4}-\d\d-\d\d [A-Z][a-z]{2}( [\d:]+)?\]/g, '[DATE]').replace(/FILE/g, 'F').replace(/Clock summary at \S+/, 'Clock summary at D');

for (const c of fx.clockLine) {
  test(`clock line: ${c.id}`, () => {
    const r = updateClockLine(c.input, c.line);
    assert.equal(r ? r.text : null, c.want);
  });
}
for (const c of fx.report) {
  test(`clock report: ${c.id}`, () => {
    const ctx = { text: c.input, fileName: '/tmp/c111/FILE.org', now: NOW, files: new Map([['/tmp/c111/FILE.org', c.input]]), agenda: [], line: c.line };
    assert.equal(norm(clockReport(c.input, c.line, ctx).text), norm(c.want));
  });
}
for (const c of fx.dblock) {
  test(`dynamic block: ${c.id}`, () => {
    const ctx = { text: c.input, fileName: '/tmp/c111/FILE.org', now: NOW, files: new Map(), agenda: [] };
    let got = updateAllBlocks(c.input, ctx).text;
    if (c.tail) got = got.slice(-c.tail);
    assert.equal(norm(got), norm(c.want));
  });
}
test('effort strings agree with org-duration-to-minutes', () => {
  for (const c of fx.effort) assert.equal(effortMinutes(c.input), c.want, JSON.stringify(c.input));
});
for (const c of fx.format) {
  test(`clock table under a duration format: ${c.id}`, () => {
    const ctx = { text: c.input, fileName: '/tmp/c111/FILE.org', now: NOW, files: new Map(), agenda: [], line: c.line, durationFormat: parseFormat(c.format) };
    assert.equal(norm(updateBlock(c.input, c.line, ctx).text), norm(c.want));
  });
}
test('the default duration format shows days past 24 hours', () => {
  assert.equal(fromMinutes(1685), '1d 4:05');
  assert.equal(fromMinutes(90), '1:30');
  assert.equal(DEFAULT_FORMAT_TEXT, '(("d" . nil) (special . h:mm))');
});
