// Agenda variables against Emacs 30.1 (conformance 0.1.246): test/fixtures/agenda-246.json holds the documents, each setting and the text Emacs gave.
// In a document {n} is the date n days from today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agenda, todoList, tagsView, searchView } from '../core/agenda.js';
import { agendaRules, weekStart } from '../core/agenda-rules.js';
import { parseStrategy } from '../core/agenda-sort.js';
import { parseCommands, runCommand, filesNamed } from '../core/blocks.js';
import { isBlockedEntry } from '../core/dependencies.js';
import { tagInheritanceFrom } from '../core/inherit.js';
import { printLisp } from '../core/init.js';
import { readForms } from '../core/lisp-read.js';
import { DEFAULT_FORMATS } from '../core/prefix.js';

const { docs, cases, dim } = JSON.parse(readFileSync(new URL('./fixtures/agenda-246.json', import.meta.url), 'utf8'));
const DAY = 86400000;
const plus = (d, n) => new Date(d.getTime() + n * DAY);
const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const stamp = (d) => `${d.toISOString().slice(0, 10)} ${NAMES[d.getUTCDay()]}`;

function viewOf(c, doc = c.doc) {
  const today = new Date(`${c.day.slice(0, 10)}T00:00:00Z`);
  const vars = Object.fromEntries((readForms(`(${c.set})`, { integers: true })[0] ?? []).map((x) => [x[0].sym, x[1]?.quote !== undefined ? x[1].quote : x[1]]));
  const said = (n) => (n in vars ? printLisp(vars[n]) : null);
  tagInheritanceFrom(() => [said('org-use-tag-inheritance') ?? '', '']);
  const files = [{ name: 'ag.org', category: 'ag', text: docs[doc].replace(/\{(-?\d+)\}/g, (_, n) => stamp(plus(today, Number(n)))) }];
  const rules = agendaRules(said);
  const strategy = said('org-agenda-sorting-strategy');
  const o = { rules, today, prefix: { formats: DEFAULT_FORMATS, icons: [], rules }, nowShown: false, timeGrid: false, now: '23:59', sorting: strategy ? parseStrategy(strategy) : null };
  const days = { day: [today, 'day'], week: [weekStart(today, rules), 'week'] }[c.view] ?? [plus(today, -3), 10];
  const view = c.view === 'own' ? runCommand(parseCommands(`(setq org-agenda-custom-commands ${said('org-agenda-custom-commands')})`)[0], { files, today, now: '23:59', agendaOpts: o })
    : c.view === 'todo' ? todoList(files, o) : c.view === 'tags' ? tagsView(files, { ...o, match: 'work' }) : c.view === 'tagstodo' ? tagsView(files, { ...o, match: 'work', todoOnly: true })
      : c.view === 'search' ? searchView(files, { ...o, words: 'h' }) : agenda(files, { ...o, start: days[0], span: days[1] });
  return { files, view };
}

test('each setting gives the text Emacs gives', (t) => {
  t.after(() => tagInheritanceFrom(() => ['', '']));
  assert.ok(cases.length > 100);
  for (const c of cases) assert.equal(viewOf(c).view.text.trimEnd(), c.text, `${c.set} | ${c.doc} ${c.view}`);
});

test('org-agenda-dim-blocked-tasks marks the entries Emacs dims', () => {
  for (const c of dim) {
    const on = (name) => new RegExp(`${name} t\\)`).test(c.set);
    const rules = { todo: on('org-enforce-todo-dependencies'), checkbox: on('org-enforce-todo-checkbox-dependencies') };
    const { files, view } = viewOf({ ...c, set: '' }, 'block');
    const entries = view.days ? view.days.flatMap((d) => d.entries) : view.entries;
    const shown = / dim-blocked-tasks nil|-tasks nil\)/.test(c.set) ? [] : entries.map((e, i) => (isBlockedEntry(files, e, rules) ? i + 3 : null)).filter(Boolean); // two lines stand above the entries
    assert.deepEqual(shown, c.lines, `${c.set} ${c.view}`);
  }
});

test('a block names its own files; the report and log mode count only for the command', () => {
  const file = (name) => ({ name, category: name[0], text: `* TODO In ${name}\n` });
  const run = (block, all = '()', extra = {}) => {
    const command = parseCommands(`(setq org-agenda-custom-commands '(("x" "X" (${block}) ${all})))`)[0];
    return { command, ...runCommand(command, { files: [file('a'), file('b')], extra: [file('c')], today: new Date('2026-12-24T00:00:00Z'), agendaOpts: {}, ...extra }) };
  };
  const one = run('(alltodo "" ((org-agenda-files (list "b" "c")))) (alltodo "")');
  assert.deepEqual(filesNamed(one.command), ['b', 'c']);
  assert.deepEqual(one.blocks.map((b) => b.view.entries.map((e) => [e.file, e.title])), [[[1, 'In b'], [2, 'In c']], [[0, 'In a'], [1, 'In b']]]);
  assert.deepEqual(run('(alltodo "" ((org-agenda-files (list "c"))))', '()', { restricted: true }).blocks[0].view.entries.map((e) => e.title), ['In a', 'In b']);
  const report = '((org-agenda-start-with-clockreport-mode t))';
  assert.equal(run(`(agenda "" ${report})`).blocks[0].report, false);
  assert.equal(run('(agenda "")', report).blocks[0].report, true);
  assert.throws(() => run('(alltodo "" ((org-agenda-files 3)))'), /org-agenda-files is a list of file names/);
});
