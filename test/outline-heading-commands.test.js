// A command that acts on "the heading at the cursor" must use the heading that is current in god-mode in the Document view, where the text cursor does not move.
// This reads app/main.js: every command whose code (itself, or a function it calls directly) asks for the cursor's heading has to be in HEADING_NAMES or
// HEADING_IF_CURRENT, or be listed here with the reason it is right as it is. A new command that reads the cursor's heading fails this test until it is classified.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PALETTE } from '../app/ui/palette.js';

const src = readFileSync(new URL('../app/main.js', import.meta.url), 'utf8');
const lines = src.split('\n');

/** The source of each top-level function or constant. */
const bodies = new Map();
const starts = [];
lines.forEach((l, i) => { const m = l.match(/^(?:async )?function (\w+)|^(?:const|let) (\w+) = /); if (m) starts.push([i, m[1] ?? m[2]]); });
starts.forEach(([i, name], k) => bodies.set(name, lines.slice(i, k + 1 < starts.length ? starts[k + 1][0] : lines.length).join('\n')));

const READS_CURSOR = /\b(?:enclosingHead|kindAtCursor|withHeading|onEnclosingHeading)\(/;
const PRIMITIVES = new Set(['enclosingHead', 'kindAtCursor', 'withHeading', 'onEnclosingHeading']);
const reads = (name) => !PRIMITIVES.has(name) && bodies.has(name) && READS_CURSOR.test(bodies.get(name));

/** The COMMANDS entries: command id -> its source. */
const commandsSrc = bodies.get('COMMANDS');
const entries = new Map();
for (const m of commandsSrc.matchAll(/^  '?([\w-]+)'?: (.*)$/gm)) entries.set(m[1], m[2]);

const listed = (name) => new Set([...src.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`))[1].matchAll(/'([^']+)'/g)].map((x) => x[1]));
const sheetNames = new Set([...listed('HEADING_NAMES'), ...listed('ITEM_NAMES'), ...[...src.match(/const ROW_IF_CURRENT = byName\(\[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((x) => x[1]), ...[...src.match(/const HEADING_IF_CURRENT = byName\(\[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((x) => x[1])]);

/** Commands that read the cursor's heading and are right as they are, with why. */
const EXEMPT = {
  'cycle-global': 'only the Emacs view has the empty heading or item it moves; the rest is about the whole file',
  'next-visible-heading': 'moves the cursor',
  'previous-visible-heading': 'moves the cursor',
  'forward-heading-same-level': 'moves the cursor',
  'backward-heading-same-level': 'moves the cursor',
  'up-heading': 'moves the cursor',
  'next-block': 'moves the cursor', 'babel-next-src-block': 'moves the cursor', 'babel-goto-src-block-head': 'moves the cursor',
  'babel-mark-block': 'needs the cursor and a region, which only the Emacs view has',
  'narrow-to-block': 'a block at the cursor of the Emacs view',
  'list-make-subtree': 'the list at the cursor of the Emacs view',
  'refile-reverse': 'as refile',
  'timer-start': 'no heading',
  'table-next-row': 'in the Document view it is a table command; only RET in the Emacs view looks at the text around the cursor',
  'indent-region': 'needs a region, which only the Emacs view has',
  refile: 'its own code takes the current heading (the focus), and asks which one when there is none',
  shiftmetaup: 'in the Document view it is the table command Delete row, not a heading command',
  shiftmetadown: 'in the Document view it is the table command Insert row, not a heading command',
};

test('every command that reads the heading at the cursor uses the current heading of the Document view', () => {
  const found = [];
  for (const [command, code] of entries) {
    const direct = READS_CURSOR.test(code);
    const ids = new Set(code.match(/\b[A-Za-z_]\w*\b/g) ?? []);
    if (direct || [...ids].some(reads)) found.push(command);
  }
  const names = new Map();
  for (const e of PALETTE) { if (!names.has(e.command)) names.set(e.command, []); names.get(e.command).push(e.name); }
  const missing = found.filter((c) => !(c in EXEMPT) && !(names.get(c) ?? []).some((n) => sheetNames.has(n)));
  assert.deepEqual(missing, [], `these commands read the heading at the cursor, so in the Document view they ignore the heading that is current in god-mode; add them to HEADING_NAMES, HEADING_IF_CURRENT or ROW_IF_CURRENT in app/main.js, or to EXEMPT here with the reason: ${missing.join(', ')}`);
});

test('the exemptions are still needed', () => {
  for (const c of Object.keys(EXEMPT)) assert.ok(entries.has(c), `${c} is no longer a command`);
});
