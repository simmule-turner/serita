// Agenda views written to files and flagged entries, against what Emacs 30.1 with Org 9.7.11 did (conformance 0.1.262). No Emacs or Org source was read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agenda, searchView, tagsView, todoList } from '../core/agenda.js';
import { kindOfFile, unflag, viewFile } from '../core/agenda-write.js';
import { noFilter } from '../core/agenda-filter.js';
import { parseCommands, runCommand, withPresets } from '../core/blocks.js';
import { setTags } from '../core/outline-edit.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/agenda-write.json', import.meta.url), 'utf8'));
const day = new Date(Date.UTC(2026, 11, 25));
const filesOf = (f) => Object.entries(f).map(([k, text]) => ({ name: `${k}.org`, category: k, text }));
/** The identifiers, times and the maker's name are each program's own. */
const plain = (s) => s.replace(/\r/g, '').replace(/^(?:UID|DTSTAMP|PRODID|X-WR-TIMEZONE).*\n/gm, '');
const columns = (s) => s.replace(/ +(:\S+:)$/gm, ' $1'); // the tags end at the edge of the window, which is wider there
const VIEWS = {
  a: ['agenda', (f) => agenda(f, { start: day, span: 10, today: day, timeGrid: false })], t: ['todo', (f) => todoList(f, { today: day })],
  m: ['tags', (f) => tagsView(f, { today: day, match: 'proj' })], s: ['search', (f) => searchView(f, { today: day, words: 'proj' })],
};

for (const c of fx.write) {
  test(`${c.id}: the ${VIEWS[c.view][0]} view as ${c.name}`, () => {
    const files = filesOf(c.files); const [kind, make] = VIEWS[c.view];
    const got = plain(viewFile(c.name, { files, view: make(files), kind, ics: {} }).text);
    assert.equal(columns(got), columns(c.want));
  });
}
for (const c of fx.flag) test(`${c.id}: the flag and its note go`, () => assert.equal(unflag(c.text, c.line, (t, l, tags) => setTags(t, l, tags)), c.want));

test('C-c a e: a command names its files, and its view is written as the view reads', () => {
  const [week, both, none] = parseCommands('(setq org-agenda-custom-commands \'(("w" "Week" agenda "" ((org-agenda-span 10) (org-agenda-start-day "+0d") (org-agenda-use-time-grid nil)) ("week.txt" "week.org")) ("b" "Both" ((agenda "") (alltodo "")) nil ("both.txt")) ("x" "None" tags "proj")))');
  assert.deepEqual([week.files, both.files, none.files], [['week.txt', 'week.org'], ['both.txt'], []]);
  const files = filesOf(fx.store.files);
  const run = runCommand(week, { files, today: day, now: null, agendaOpts: { today: day, span: 10 } });
  assert.equal(columns(viewFile('week.txt', { files, view: { text: run.text, entries: [] } }).text), columns(fx.store.want));
  assert.throws(() => parseCommands('(setq org-agenda-custom-commands \'(("w" "W" agenda "" nil (1))))'), /list of file names/);
});

test('filter presets of a command filter its whole view and stay under the filter of the view', () => {
  const [c] = parseCommands('(setq org-agenda-custom-commands \'(("g" "G" ((alltodo "" ((org-agenda-tag-filter-preset \'("+x"))))) ((org-agenda-tag-filter-preset \'("-home")) (org-agenda-effort-filter-preset \'("+<1:00"))))))');
  const f = withPresets({ ...noFilter(), tags: [{ sign: '+', value: 'one' }] }, c);
  assert.deepEqual(f.tags, [{ sign: '-', value: 'home' }, { sign: '+', value: 'one' }]);
  assert.deepEqual(f.effort, { op: '<', minutes: 60 });
  const files = filesOf(fx.store.files);
  const run = (filter) => runCommand(c, { files, today: day, now: null, agendaOpts: { today: day, filter } }).text;
  assert.ok(/Late/.test(run(noFilter())) && !/Late|Away/.test(run(withPresets(noFilter(), { settings: new Map([['org-agenda-tag-filter-preset', ['-home']]]) }))));
});

test('pages and printed agendas are refused', () => {
  assert.deepEqual(['a.org', 'a.ICS', 'a.txt', 'a'].map(kindOfFile), ['org', 'ics', 'text', 'text']);
  for (const n of ['a.html', 'a.pdf', 'a.ps']) assert.throws(() => kindOfFile(n), /plain text, \.org or \.ics/);
});
