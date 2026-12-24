// The agenda's settings and log mode against the answers of Emacs 30.1 (conformance 0.1.244).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agenda, todoList, tagsView, searchView } from '../core/agenda.js';
import { agendaRules, weekStart, readRule, RULES } from '../core/agenda-rules.js';
import { logSpec } from '../core/agenda-log.js';
import { DEFAULT_FORMATS } from '../core/prefix.js';
import { readForms } from '../core/lisp-read.js';
import { printLisp } from '../core/init.js';

const at = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const doc = at('agenda-223.org');
const { log, cases } = JSON.parse(at('agenda-rules-244.json'));
const day = (s) => new Date(`${s}T00:00:00Z`);
const GRID = ['org-agenda-use-time-grid', 'org-agenda-show-current-time-in-grid'];

/** What the app shows for a case: the settings are given as the Lisp text they are kept as. */
function shown(c) {
  const vars = Object.fromEntries((readForms(`(${c.set})`, { integers: true })[0] ?? []).map((x) => [x[0].sym, x[1]]));
  for (const v of Object.keys(vars)) assert.ok(v in RULES || GRID.includes(v), v);
  const rules = agendaRules((n) => (n in vars ? printLisp(vars[n]?.quote !== undefined ? vars[n].quote : vars[n]) : null));
  // the probe set the clock to 26 November, but the ignore options and the start day read the date of the day it ran
  const today = day(/^(ign|honor)/.test(c.id) ? '2026-12-23' : '2026-11-26');
  const files = [{ category: c.cat ?? 'x', text: c.id.startsWith('log-') ? log : doc }];
  const o = { rules, today, prefix: { formats: DEFAULT_FORMATS, icons: [], rules } };
  if (c.view === 'todo') return todoList(files, o).text;
  if (c.view === 'tags') return tagsView(files, { ...o, match: 'work' }).text;
  if (c.view === 'tagstodo') return tagsView(files, { ...o, match: 'work|home', todoOnly: true }).text;
  if (c.view === 'search') return searchView(files, { ...o, words: 'TODO' }).text;
  const span = c.view === 'plain' ? rules['org-agenda-span'] : c.view;
  let start = day(c.view === 'month' ? '2026-11-01' : '2026-11-26');
  const from = rules['org-agenda-start-day'];
  if (from && from !== 'today') { const n = /^([+-]\d+)d$/.exec(from); start = n ? new Date(day('2026-12-23').getTime() + Number(n[1]) * 86400000) : day(from); }
  if (span === 'week' || span === 'fortnight') start = weekStart(start, rules);
  return agenda(files, { ...o, start, span, now: '23:59', timeGrid: vars[GRID[0]] !== null, nowShown: vars[GRID[1]] !== null, log: logSpec(rules['org-agenda-start-with-log-mode'], rules) }).text;
}

for (const c of cases) {
  test(`agenda settings: ${c.id} ${c.set}`, () => {
    if (c.error) { assert.throws(() => shown(c), { message: c.error }); return; }
    assert.equal(shown(c).trimEnd(), c.text.replaceAll('{CAT}', c.cat).trimEnd());
  });
}

test('a value a setting does not take is an error that says what it takes', () => {
  assert.throws(() => readRule('org-agenda-start-on-weekday', 9), /0 \(Sunday\) to 6/);
  assert.throws(() => readRule('org-agenda-span', { sym: 'decade' }), /day, week, fortnight/);
  assert.throws(() => readRule('org-agenda-entry-types', [{ sym: ':later' }]), /:scheduled/);
});
