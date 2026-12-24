// The parts of the agenda's less common keys that need no screen, and the phases of the moon.
import test from 'node:test';
import assert from 'node:assert/strict';
import { entryTextLines, dragEntry, limitRange, diaryLine } from '../core/agenda-extra.js';
import { agenda, todoList } from '../core/agenda.js';
import { diaryEntries } from '../core/diary.js';
import { moonPhases } from '../core/moon.js';
import { suspectArgs, withHeaderArg, resultOf, namedResults } from '../core/babel.js';

test('entry text: no planning line, clocks, drawers or blank ends', () => {
  const t = '* A\nSCHEDULED: <2026-12-24 Thu>\n:PROPERTIES:\n:X: 1\n:END:\n\n  one\n    two\nCLOCK: [2026-12-24 Thu 08:00]\n  three\n\n* B\n';
  assert.deepEqual(entryTextLines(t, 0, 5), ['one', '  two', 'three']);
  assert.deepEqual(entryTextLines(t, 0, 1), ['one']);
  assert.deepEqual(entryTextLines(t, 11, 5), []);
});

test('a line moves among the entries of its day or list, and not past the end', () => {
  const view = todoList([{ category: 'x', text: '* TODO a\n* TODO b\n* TODO c\n' }]);
  const a = view.entries[0];
  assert.equal(dragEntry(view, a, 2), true);
  assert.deepEqual(view.entries.map((e) => e.title), ['b', 'c', 'a']);
  assert.equal(dragEntry(view, a, 1), false);
});

test('the agenda covers only the subtree it is limited to, wherever that has moved', () => {
  const text = '* Top\n** TODO In\n<2026-12-24 Thu>\n* TODO Out\n<2026-12-24 Thu>\n%%(diary-date 12 24 2026) sexp\n';
  const day = new Date('2026-12-24T00:00:00Z');
  const shown = (within) => agenda([{ category: 'x', text, within }], { start: day, span: 'day', today: day, timeGrid: false }).days[0].entries.map((e) => e.title);
  assert.deepEqual(shown(undefined).sort(), ['In', 'Out', 'sexp']);
  assert.deepEqual(shown(limitRange(text, { line: 0, title: 'Top' })), ['In']);
  assert.deepEqual(limitRange(`* New\n${text}`, { line: 0, title: 'Top' }), { from: 1, to: 4 });
  assert.equal(limitRange(text, { line: 0, title: 'Gone' }), null);
});

test('a new diary entry falls on the days it says, in every date style', () => {
  const at = { y: 2026, m: 12, d: 24 };
  const days = (kind, style, o = {}) => diaryEntries(`${diaryLine(kind, at, 'x', { style, ...o })}\n`, { y: 2026, m: 12, d: 20 }, 400, { style }).map((e) => `${e.y}-${e.m}-${e.d}`);
  for (const style of ['american', 'european', 'iso']) {
    assert.deepEqual(days('day', style), ['2026-12-24'], style);
    assert.deepEqual(days('yearly', style), ['2026-12-24', '2027-12-24'], style);
    assert.deepEqual(days('monthly', style).slice(0, 2), ['2026-12-24', '2027-1-24'], style);
    assert.deepEqual(days('weekly', style).slice(0, 2), ['2026-12-24', '2026-12-31'], style);
    assert.deepEqual(days('block', style, { end: { y: 2026, m: 12, d: 26 } }), ['2026-12-24', '2026-12-25', '2026-12-26'], style);
    assert.deepEqual(days('cyclic', style, { every: 10 }).slice(0, 2), ['2026-12-24', '2027-1-3'], style);
    assert.ok(days('anniversary', style).includes('2027-12-24'), style);
  }
});

test('the phases of the moon agree with the times of the US Naval Observatory to a minute', () => {
  // aa.usno.navy.mil, Phases of the Moon, universal time
  const known = ['2027-01-07T20:24', '2027-01-15T20:34', '2027-01-22T12:17', '2027-01-29T10:55', '2027-02-06T15:56', '2027-02-14T07:58', '2027-02-20T23:23', '2027-02-28T05:16'];
  const got = moonPhases(Date.UTC(2027, 0, 1), Date.UTC(2027, 2, 1));
  assert.deepEqual(got.map((p) => p.name).slice(0, 4), ['New Moon', 'First Quarter Moon', 'Full Moon', 'Last Quarter Moon']);
  assert.equal(got.length, known.length);
  got.forEach((p, i) => assert.ok(Math.abs(p.at - Date.parse(`${known[i]}Z`)) < 61000, `${known[i]} ${new Date(p.at).toISOString()}`));
});

test('source blocks: a misspelled header argument, a new one, and results', () => {
  const t = '#+name: a\n#+begin_src elisp :reslts value :mine 1\n1\n#+end_src\n\n#+RESULTS: a\n: 1\n: 2\n';
  assert.deepEqual(suspectArgs(t, 2), [[':reslts', ':results']]);
  assert.equal(withHeaderArg(t, 2, ':cache', 'yes').split('\n')[1], '#+begin_src elisp :reslts value :mine 1 :cache yes');
  assert.deepEqual(resultOf(t, 2), ['1', '2']);
  assert.deepEqual(namedResults(t), [['a', 5]]);
});
