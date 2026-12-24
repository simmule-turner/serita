// The agenda, todo list, tags and search views against the Emacs oracle (conformance v0.1.127): the day, week, fortnight, month and year spans,
// repeaters, delays, date ranges, warning periods, time ranges, priorities and prefix formats. The oracle's `now` line follows the real clock, so it is left out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agenda, searchView, tagsView, todoList } from '../core/agenda.js';
import { agendaRules } from '../core/agenda-rules.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/oracle/agenda-dates.json', import.meta.url), 'utf8'));
const date = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const today = date(2026, 11, 26);
const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
const unescape = (s) => s.replace(/\\(.)/g, '$1');
const strip = (s) => s.split('\n').filter((l) => !/now - - - /.test(l)).join('\n');
const DEFAULTS = { agenda: ' %i %-12:c%?-12t% s', todo: ' %i %-12:c', tags: ' %i %-12:c', search: ' %i %-12:c' };

for (const c of cases) {
  test(`oracle: ${c.id}`, () => {
    const files = c.files.map(([name, text]) => ({ name, category: name === 'ag.org' ? 'ag' : name.replace('.org', ''), text }));
    const formats = { ...DEFAULTS };
    const f = /org-agenda-prefix-format \(quote \(\((\w+) \. "((?:[^"\\]|\\.)*)"\)\)\)/.exec(c.binds);
    if (f) formats[f[1]] = unescape(f[2]);
    const prefix = { formats, icons: [] };
    let m;
    let text;
    if ((m = /^\(org-agenda-list nil nil (?:'(\w+)|(\d+))\)$/.exec(c.call)) || c.call === '(org-agenda-list)') {
      let span = c.call === '(org-agenda-list)' ? 'week' : (m[1] ?? Number(m[2]));
      if (span === 7) span = 'week'; else if (span === 14) span = 'fortnight'; else if (span === 1) span = 'day';
      const warn = /org-deadline-warning-days (\d+)/.exec(c.binds);
      let start = today;
      if (span === 'week' || span === 'fortnight') start = addDays(today, -((today.getUTCDay() + 6) % 7));
      text = agenda(files, { start, span, today, rules: agendaRules((n) => (n === 'org-deadline-warning-days' && warn ? warn[1] : null)), now: '09:30', timeGrid: !/org-agenda-use-time-grid nil/.test(c.binds), prefix }).text;
    } else if ((m = /^\(org-todo-list(?: "(.*)")?\)$/.exec(c.call))) text = todoList(files, { keyword: m[1] ?? null, prefix }).text;
    else if ((m = /^\(org-tags-view (nil|t) "(.*)"\)$/.exec(c.call))) text = tagsView(files, { match: unescape(m[2]), todoOnly: m[1] === 't', prefix }).text;
    else if ((m = /^\(org-search-view (nil|t) "(.+)"\)$/.exec(c.call))) text = searchView(files, { words: unescape(m[2]), todoOnly: m[1] === 't', prefix }).text;
    else assert.fail(`unknown call ${c.call}`);
    assert.equal(strip(text), c.expect);
  });
}
