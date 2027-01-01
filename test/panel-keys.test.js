// The keys of the Calendar, the agenda and Info against Emacs's own key tables, and what the ones added with them write and say (conformance 0.1.275).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { AGENDA_KEYS } from '../core/agenda-keys.js';
import { CALENDAR_KEYS, diaryDays, sayHolidays } from '../core/calendar-keys.js';
import { diaryLine } from '../core/agenda-extra.js';
import { INFO_KEYS } from '../core/info.js';
import { analyze } from '../core/outline.js';
import { todoTarget } from '../core/outline-edit.js';
import { cellPad, HEADING_PAD, itemPad, keysOfPad, LINE_PADS } from '../core/sheet-pads.js';
import { movedColumns } from '../core/table.js';
import { TEXT_KEYS } from '../app/ui/keys.js';

const emacs = JSON.parse(readFileSync(new URL('./fixtures/emacs-panel-keys-275.json', import.meta.url), 'utf8'));

test('no key of the Calendar, the agenda or Info is made up', () => {
  const same = (k) => k.replace('C-i', 'TAB');
  // v is one key in Emacs, which then asks for a letter; S-e is e; M-x, C-c a and C-x r belong to every buffer
  const wide = (k) => k === 'M-x' || k === 'C-c a' || k.startsWith('C-x r') || k === '1-9' || k === 'C-c C-x E' || k.startsWith('v ');
  for (const [name, table] of [['calendar', CALENDAR_KEYS], ['agenda', AGENDA_KEYS], ['info', INFO_KEYS]]) {
    const known = new Set(emacs.keys[name].map(same));
    assert.deepEqual(Object.keys(table).filter((k) => !wide(k) && !known.has(same(k)) && k !== 'C-l'), [], name);
  }
});
test('i and a letter in the Calendar write what Emacs writes', () => {
  const KIND = { d: 'day', w: 'weekly', m: 'monthly', y: 'yearly', a: 'anniversary', b: 'block', c: 'cyclic' };
  for (const [on, style, keys, every, want] of emacs.diary) {
    const [m, d] = on.split('-').map(Number);
    const at = { y: 2027, m, d };
    const step = /C-u 5 C-([fb])/.exec(keys)?.[1];
    const other = step ? ((x) => ({ y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() }))(new Date(Date.UTC(2027, m - 1, d + (step === 'f' ? 5 : -5)))) : null;
    const [from, end] = step === 'b' ? [other, at] : [at, other];
    const got = `${/C-u i/.test(keys) ? '&' : ''}${diaryLine(KIND[keys.at(-1)], from, '', { style, end, every: Number(every) || 1 })}`;
    assert.equal(got, want, `${on} ${style} ${keys}`);
  }
});
test('C-S-right and C-S-left go through the sets of keywords', () => {
  const { todo } = analyze('#+TODO: TODO NEXT | DONE\n#+TODO: BUG KNOWN | FIXED\n#+TODO: | CANCELED\n* A\n');
  const START = { 'Main task': 'TODO', 'Second task': 'BUG', 'Meeting without': null, 'Finished one': 'DONE' };
  for (const [head, keys, want] of emacs.sets) {
    let now = START[head];
    for (const k of keys.replace('C-u 2 ', '').split(' ')) now = todoTarget({ list: 16 }, todo, now, k.includes('left') ? 'previous' : 'next');
    assert.equal(now, want, `${head} ${keys}`);
  }
});
test('what h and d say of a day', () => {
  const DAY = { both: [17, 3], unmarked: [20, 3], diary: [15, 3], easter: [28, 3], july: [4, 7], none: [18, 3], april: [2, 4], dec: [25, 12] };
  for (const [name, want] of emacs.holidays) {
    const at = { y: 2027, m: DAY[name][1], d: DAY[name][0] };
    const names = want.startsWith('No ') ? [] : want.split(':  ').slice(1).join(':  ').split(';  ');
    assert.equal(sayHolidays(at, names), want);
    const none = emacs.none.find(([n]) => n === name);
    if (none) assert.equal(diaryDays([{ at, holidays: names, entries: [] }]).none, none[1]);
  }
  assert.equal(diaryDays([{ at: { y: 2027, m: 3, d: 17 }, holidays: ["St. Patrick's Day"], entries: ['9:30 Dentist'] }]).text, "Wednesday, March 17, 2027: St. Patrick's Day\n  9:30 Dentist");
});
test('the buttons of the sheets show keys the text has, four to a row, each once', () => {
  for (const pad of [HEADING_PAD, itemPad(true), cellPad(), ...Object.values(LINE_PADS)]) {
    const all = pad.flat(2);
    assert.ok(pad.flat().every((row) => row.length <= 4));
    assert.equal(new Set(all.map((x) => x.value)).size, all.length);
    assert.deepEqual(Object.keys(keysOfPad(pad)).filter((k) => !TEXT_KEYS[k]), []);
    assert.equal(Object.keys(keysOfPad(pad)).length, all.filter((x) => !x.tap).length);
  }
});
test('a shrunk column stays with its text when columns move', () => {
  const after = (what, j) => [...movedColumns(new Set([1]), what, j, 3)];
  assert.deepEqual([after('column-left', 1), after('column-left', 2), after('column-right', 0), after('column-right', 1)], [[2], [1], [2], [1]]);
  assert.deepEqual([after('column-delete', 0), after('column-delete', 1), after('column-delete', 2)], [[0], [], [1]]);
  assert.deepEqual([after('column-back', 1), after('column-back', 2), after('column-back', 0), after('column-on', 1), after('column-on', 0), after('column-on', 2)], [[0], [2], [1], [2], [0], [1]]);
});
