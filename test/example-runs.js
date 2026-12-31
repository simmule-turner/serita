// What Serita writes for the Before texts of the example files: the examples hold the texts, the test (examples-results.test.js) compares them
// with these runs. Each run takes the Before text of a section and returns the After text.
import { changeTodoState } from '../core/todo-state.js';
import { updateStatisticsAt, changeLevel, moveSubtree, toggleCheckbox } from '../core/outline-edit.js';
import { exportVcard } from '../core/vcard.js';
import { holidayList } from '../core/holidays.js';
import { sortList } from '../core/lists.js';
import { align } from '../core/table.js';
import { updateBlock } from '../core/clocktable.js';
import { exportIcs } from '../core/export-ics.js';
import { analyze } from '../core/outline.js';
import { matcher } from '../core/sparse.js';
import { ensureDay } from '../core/datetree.js';
import { archiveSubtree } from '../core/refile.js';

/** A line that starts with * or #+ carries a comma inside an example, as Org requires. */
export const escapeLines = (t) => t.replace(/^(\*|#\+)/gm, ',$1');
export const unescapeLines = (t) => t.replace(/^,(\*|#\+)/gm, '$1');

/** The Before and After texts of a section: its first two org source blocks. */
export function sectionTexts(file, heading) {
  const at = file.indexOf(`\n* ${heading}\n`);
  if (at < 0) throw new Error(`no section ${heading}`);
  const next = file.indexOf('\n* ', at + 3);
  const body = file.slice(at, next < 0 ? undefined : next);
  const blocks = [...body.matchAll(/#\+begin_src org\n([\s\S]*?)#\+end_src/g)].map((m) => unescapeLines(m[1]));
  // a section with one block uses the file shared by all its sections: the first block of the file
  if (blocks.length === 1) return { before: unescapeLines(/#\+begin_src org\n([\s\S]*?)#\+end_src/.exec(file)[1]), after: blocks[0], blocks };
  return { before: blocks[0], after: blocks[1], blocks };
}

const NOW = new Date(Date.UTC(2026, 9, 11, 16, 30)); // the clock of the TODO examples: Sunday 2026-10-11 16:30
const todoCtx = (o) => ({ ring: true, shift: false, tagsColumn: -77, logDone: 'off', logRepeat: 'time', drawer: () => null, now: NOW, headings: {}, target: 'DONE', ...o });
const nl = (t) => (t.endsWith('\n') ? t : `${t}\n`);
const done = (o = {}, notes = {}) => (text) => nl(changeTodoState(text, 0, 1, todoCtx(o), notes).text);

const CLOCK_NOW = new Date(Date.UTC(2026, 10, 27, 17, 0)); // Friday 2026-11-27 17:00
const clocktable = (extra = {}) => (text) => {
  const line = text.split('\n').findIndex((l) => l.startsWith('#+BEGIN:'));
  return updateBlock(text, line, { fileName: 'website.org', now: CLOCK_NOW, durationFormat: 'h:mm', ...extra }).text;
};

const cookies = (text) => { const r = updateStatisticsAt(text, 0); return typeof r === 'string' ? r : r.text; };

const ics = (opts = {}) => (text) => exportIcs(text, { now: new Date(Date.UTC(2026, 10, 27, 17, 0)), ...opts }).replace(/\r\n/g, '\n');

const columns = (text) => {
  const line = text.split('\n').findIndex((l) => l.startsWith('#+BEGIN:'));
  return updateBlock(text, line, { fileName: 'x.org', now: CLOCK_NOW }).text;
};

/** The headings a match expression finds, one title per line. */
const match = (expr) => (text) => {
  const a = analyze(text);
  const hit = matcher(expr, a);
  const lines = text.split('\n');
  return `${a.heads.filter((h) => hit(h, text, 'file')).map((h) => lines[h.line]).join('\n')}\n`;
};

const archive = (part) => (text) => {
  const line = text.split('\n').findIndex((l) => /^\*+ DONE /.test(l));
  const r = archiveSubtree(text, line, { fileName: 'refile-archive.org', category: 'refile-archive', location: '%s_archive::', now: new Date(Date.UTC(2026, 10, 23, 9, 0)), archiveText: null });
  return part === 'archive' ? r.archive.text : r.text;
};

const textOf = (r) => nl(typeof r === 'string' ? r : r.text);
const vcard = (style) => (text) => exportVcard(text, { style }).replace(/\r\n/g, '\n');
const holidays = (which) => (text) => {
  const [y, m] = text.trim().split('-').map(Number);
  return `${holidayList(y, m, { which }).filter((h) => h.y === y && h.m === m).map((h) => `${y}-${String(h.m).padStart(2, '0')}-${String(h.d).padStart(2, '0')} ${h.name}`).join('\n')}\n`;
};

const datetree = (opts, date) => (text) => ensureDay(text, date, opts).text;

/** Sections that are typed key by key in a browser instead (test/browser/editing-keys.mjs). */
export const TYPED = 'typed in the browser';

export const RUNS = {
  'todo-states.org': {
    'A repeating task': done(),
    'Closing time': done({ logDone: 'time' }),
    'A repeater that catches up': done(),
    'A repeater from today': done(),
    'Repeats in a drawer': done({ drawer: () => 'LOGBOOK' }),
    'A note when done': done({ logDone: 'note' }, { note: 'Sent to Ada' }),
    'Several sets of keywords': (text) => nl(changeTodoState(text, 2, 1, todoCtx({ ring: false, target: undefined, a: { list: 16 } })).text),
  },
  'cookies.org': {
    'Counting items': cookies,
    'Counting as a percentage': cookies,
    'Nested lists': cookies,
    'Counting headings': cookies,
  },
  'clock-tables.org': {
    'The default table': clocktable(),
    'Only the top level': clocktable(),
    'One day': clocktable(),
  },
  'icalendar.org': { 'An appointment': ics(), 'A task with a deadline': ics({ includeTodo: true }) },
  'column-view.org': { 'A table of efforts': columns },
  'match-queries.org': {
    'One tag': match('home'),
    'Both tags': match('home+shop'),
    'Either tag': match('home|work'),
    'A tag without another': match('home-shop'),
    'A property': match('Effort="1:00"'),
    'A keyword': match('/NEXT'),
  },
  'editing.org': {
    'Copy a column of text': TYPED,
    'Put the same text on several lines': TYPED,
    'Repeat an edit with a keyboard macro': TYPED,
    'Search in a macro': TYPED,
    'Count with a macro': TYPED,
    'Keep text in a register': TYPED,
    'Come back to a place': TYPED,
    'Let a macro ask before each change': TYPED,
    'Undo in one place': TYPED,
    'Give a new item its level with TAB': TYPED,
    'Correct a macro step by step': TYPED,
    'Collect pieces in one register': TYPED,
    'Put lines in a drawer': TYPED,
    'Mark words': TYPED,
    'List the lines that match': TYPED,
    'Promote a heading': (t) => textOf(changeLevel(t, 2, -1, true)),
    'Demote a heading': (t) => textOf(changeLevel(t, 2, 1, true)),
    'Move a subtree up': (t) => textOf(moveSubtree(t, 2, -1)),
    'Tick a checkbox': (t) => textOf(toggleCheckbox(t, 0)),
    'Sort a list': (t) => textOf(sortList(t, 0, 'a')),
    'Align a table': (t) => textOf(align(t, 0, 0)),
  },
  'vcards.org': { 'A contact in the flat layout': vcard('flat'), 'A contact in the tree layout': vcard('tree') },
  'holidays.org': { 'A month with the general and Christian holidays': holidays(['general', 'christian']), 'General holidays only': holidays(['general']) },
  'archiving.org': {
    'What the archive file holds': archive('archive'),
    'What stays in the file': archive('file'),
  },
  'capture-datetree.org': {
    'A day': datetree({}, new Date(Date.UTC(2026, 10, 27))),
    'Headings that exist are reused': datetree({}, new Date(Date.UTC(2026, 10, 27))),
    'A week tree': datetree({ week: true }, new Date(Date.UTC(2026, 10, 27))),
  },
};
