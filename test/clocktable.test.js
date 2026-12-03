// The clocktable, clock sums and durations against results recorded from Emacs 30.1 (oracle v0.1.111 x3-*).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { updateBlock, clockReport, clockSum, dynamicBlocks } from '../core/clocktable.js';
import { fromMinutes, parseFormat } from '../core/duration.js';
import { analyze } from '../core/outline.js';
import { updateClockLine } from '../core/clock.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/clocktable-oracle.json', import.meta.url), 'utf8'));
const now = new Date(fx.now);
const run = (begin, input = fx.input) => {
  const text = `${input}\n${begin}\n#+END:\n`;
  const line = text.split('\n').findIndex((l) => l.startsWith('#+BEGIN:'));
  const r = updateBlock(text, line, { fileName: '/tmp/FILE.org', now, durationFormat: 'h:mm' });
  return r.text.split('\n').slice(line).join('\n').replace(/\[2026-12-02 Wed 17:01\]/g, '[NOW]');
};

for (const c of fx.cases) {
  test(`clocktable: ${c.question} (${c.id})`, () => assert.equal(run(c.begin), c.expected));
}

test('clocktable: several files, and an unknown scope', () => {
  const files = new Map([['a.org', '* A\nCLOCK: [2026-11-26 Thu 08:00]--[2026-11-26 Thu 09:00] =>  1:00\n'], ['b.org', '* B\nCLOCK: [2026-11-26 Thu 09:00]--[2026-11-26 Thu 11:00] =>  2:00\n']]);
  const text = '#+BEGIN: clocktable :scope ("a.org" "b.org") :maxlevel 1\n#+END:\n';
  const r = updateBlock(text, 0, { fileName: 'x.org', now, files });
  assert.equal(r.text.split('\n').slice(2).join('\n'), [
    '| File  | Headline         | Time   |', '|-------+------------------+--------|', '|       | ALL *Total time* | *3:00* |', '|-------+------------------+--------|',
    '| a.org | *File time*      | *1:00* |', '|       | A                | 1:00   |', '|-------+------------------+--------|', '| b.org | *File time*      | *2:00* |', '|       | B                | 2:00   |', '#+END:', ''].join('\n'));
  assert.throws(() => updateBlock('#+BEGIN: clocktable :scope function\n#+END:\n', 0, { fileName: 'x.org', now }), /Unknown scope: function/);
});

test('clock sums: ranges clip the clocks, an open clock does not count', () => {
  const a = analyze(fx.input);
  const sums = (from, to) => { const { sub } = clockSum(fx.input, { from, to }); return a.heads.map((h) => sub.get(h.line) ?? null); };
  assert.deepEqual(sums(null, null), [395, 135, 260, 20, 180, 90, null]);
  assert.deepEqual(sums(new Date('2026-11-23T00:00Z'), new Date('2026-11-24T00:00Z')), [90, 90, null, null, null, null, null]);
  assert.deepEqual(sums(new Date('2026-10-31T00:00Z'), new Date('2026-10-31T00:30Z')), [null, null, null, null, 30, null, null]);
});

test('org-clock-report puts a block for the subtree at the line', () => {
  const r = clockReport('* Empty\n', 1, { fileName: 'x.org', now });
  assert.equal(r.text.split('\n').slice(0, 2).join('\n'), '* Empty\n#+BEGIN: clocktable :scope subtree :maxlevel 2');
  assert.equal(dynamicBlocks(r.text).length, 1);
});

test('C-c C-c on a CLOCK line writes the time between its stamps', () => {
  assert.equal(updateClockLine('* H\nCLOCK: [2026-11-26 Thu 08:00]--[2026-11-26 Thu 09:15]\n', 1).text, '* H\nCLOCK: [2026-11-26 Thu 08:00]--[2026-11-26 Thu 09:15] =>  1:15\n');
  assert.equal(updateClockLine('* H\nCLOCK: [2026-11-26 Thu 23:00]--[2026-11-27 Fri 02:30] =>  0:00\n', 1).text, '* H\nCLOCK: [2026-11-26 Thu 23:00]--[2026-11-27 Fri 02:30] =>  3:30\n');
  assert.equal(updateClockLine('* H\ntext\n', 1), null);
});

test('org-duration-from-minutes follows the format', () => {
  const at = (fmt, ...m) => m.map((x) => fromMinutes(x, parseFormat(fmt)));
  assert.deepEqual(at('h:mm', 0, 90, 119.5, 10080, 12.5, -90), ['0:00', '1:30', '1:59', '168:00', '0:12', '-1:30']);
  assert.deepEqual(at('h:mm:ss', 119.5, 12.5), ['1:59:30', '0:12:30']);
  assert.deepEqual(at('(("h" . nil) ("min" . t))', 0, 59, 60, 119.5), ['0min', '59min', '1h 0min', '1h 59min']);
  assert.deepEqual(at('(("d" . nil) ("h" . t) (special . h:mm))', 90, 1500, 100000), ['1:30', '1d 1:00', '69d 10:40']);
  assert.deepEqual(at('(("d" . nil) ("h" . t) ("min" . t))', 0, 1440, 100000), ['0h 0min', '1d 0h 0min', '69d 10h 40min']);
  assert.deepEqual(at('(("w" . nil) ("d" . nil) ("h" . t))', 10080, 100000), ['1w 0h', '9w 6d 10h']);
  assert.deepEqual(at('(("y" . nil) ("d" . nil) ("h" . nil) ("min" . nil))', 0, 60, 1440), ['0min', '1h', '1d']);
  assert.deepEqual(at('(("h" . nil))', 12.5, 100000), ['0h', '1666h']);
  assert.throws(() => parseFormat('(special . h:mm)'), /listp/);
});
