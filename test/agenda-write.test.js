// Agenda views written to files and flagged entries, against what Emacs 30.1 with Org 9.7.11 did (conformance 0.1.262). No Emacs or Org source was read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agenda, searchView, tagsView, todoList } from '../core/agenda.js';
import { kindOfFile, unflag, viewFile } from '../core/agenda-write.js';
import { loadInit } from '../core/init.js';
import { noFilter } from '../core/agenda-filter.js';
import { linesText, viewLines, writeSettings } from '../core/agenda-print.js';
import { exporterSettings, parseCommands, runCommand, withPresets } from '../core/blocks.js';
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

test('the name says the kind of file', () => {
  assert.deepEqual(['a.org', 'a.ICS', 'a.txt', 'a', 'a.html', 'a.HTM', 'a.ps', 'a.pdf'].map(kindOfFile), ['org', 'ics', 'text', 'text', 'html', 'html', 'ps', 'pdf']);
});

const FILE = '* TODO [#A] Send <it> :work:\nSCHEDULED: <2026-12-25 Fri 10:00>\nFirst line.\nSecond.\n* DONE See [[https://e.org/a][the page]]\nDEADLINE: <2026-12-25 Fri>\n* TODO Late (one) – Žluť 你\nSCHEDULED: <2026-12-22 Tue>\n';
const pageOf = (name, maps = [], span = 1) => { const files = filesOf({ f: FILE }); return viewFile(name, { files, view: agenda(files, { start: day, span, today: day }), kind: 'agenda', date: '2026-12-25 09:05', settings: writeSettings(() => null, ...maps) }); };

test('the pieces of the lines add up to the text of every view', () => {
  for (const [k, make] of Object.values(VIEWS)) for (const c of fx.write) {
    const files = filesOf(c.files); const view = make(files);
    const shown = (t) => t.replace(/\[\[[^\]]*\]\[([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1');
    assert.equal(linesText(viewLines(files, view, k, undefined)), shown(view.text ?? viewFile('a.txt', { files, view, kind: k }).text));
  }
  const [c] = parseCommands('(setq org-agenda-custom-commands \'(("b" "B" ((agenda "" ((org-agenda-span 2))) (alltodo "" ((org-agenda-overriding-header "Mine"))) (tags "proj")) nil)))');
  const files = filesOf(fx.store.files); const run = runCommand(c, { files, today: day, now: null, agendaOpts: { today: day } });
  assert.equal(linesText(viewLines(files, run)), run.text);
});
test('an agenda as HTML: colors, links and safe text', () => {
  const { as, text } = pageOf('week.html');
  assert.equal(as, 'html');
  assert.match(text, /<span class="todo">TODO<\/span> \[#A\] Send &lt;it&gt; +<span class="tags">:work:<\/span>/);
  assert.match(text, /<span class="done">DONE<\/span> See <span class="link"><a href="https:\/\/e\.org\/a">the page<\/a><\/span>/);
  assert.match(text, /<span class="today">Friday/);
  assert.match(text, /<span class="due">Sched\. 3x:<\/span>/);
  assert.match(text, /你/);
  const plain_ = pageOf('week.html', [new Map([['org-agenda-with-colors', false], ['org-agenda-export-html-style', '<style>x</style>']])]).text;
  assert.ok(!/class=/.test(plain_) && plain_.includes('\n<style>x</style>\n') && plain_.match(/<style>/g).length === 1);
});
test('the text of the entries goes under them, in plain text too', () => {
  assert.match(pageOf('week.txt', [new Map([['org-agenda-add-entry-text-maxlines', 1]])]).text, /:work:\n {4}> First line\.\n(?! {4}>)/);
});
test('an agenda as PDF: the table of objects is right, and only ASCII is written', () => {
  const { as, text, lost } = pageOf('a (week).pdf', [], 60);
  assert.deepEqual([as, lost], ['pdf', 2]); // the Chinese character and the t with a caron
  assert.ok(/^[\n -~]*$/.test(text));
  const at = Number(/startxref\n(\d+)/.exec(text)[1]);
  assert.ok(text.slice(at).startsWith('xref\n'));
  [...text.slice(at).matchAll(/^(\d{10}) 00000 n $/gm)].forEach((m, i) => assert.ok(text.slice(Number(m[1])).startsWith(`${i + 1} 0 obj\n`)));
  for (const m of text.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) assert.equal(text.slice(m.index + m[0].length + Number(m[1])).slice(0, 10), '\nendstream');
  assert.match(text, /Late \\\(one\\\) \\226 \\216lu/);
  assert.match(text, /\/Title \(a \\\(week\\\)\.pdf\)/);
});
test('paper, columns, header and colors of a printed page', () => {
  const map = (o) => new Map(Object.entries(o));
  assert.match(pageOf('a.pdf').text, /MediaBox \[0 0 612 792\]/);
  assert.match(pageOf('a.pdf', [map({ 'ps-paper-type': 'a4', 'ps-landscape-mode': true })]).text, /MediaBox \[0 0 842 595\]/);
  const count = (o) => Number(/%%Pages: (\d+)/.exec(pageOf('a.ps', [map(o)], 365).text)[1]);
  assert.ok(count({}) > count({ 'ps-number-of-columns': 2 }));
  assert.ok(/rectstroke/.test(pageOf('a.ps').text) && !/rectstroke/.test(pageOf('a.ps', [map({ 'ps-print-header': false })]).text));
  assert.ok(/^0\.64 0\.18 0\.18 setrgbcolor$/m.test(pageOf('a.ps').text));
  const black = pageOf('a.ps', [map({ 'ps-print-color-p': false })]).text; assert.ok(!/ setrgbcolor/.test(black) && /\/bold findfont/.test(black.split('%%EndSetup')[1]));
  assert.ok(!/\/bold findfont/.test(pageOf('a.ps', [map({ 'org-agenda-with-colors': false })]).text.split('%%EndSetup')[1]));
  assert.throws(() => pageOf('a.pdf', [map({ 'ps-number-of-columns': 20 })]), /too narrow/);
});
test('the settings of a command count over org-agenda-exporter-settings, and those over the variables', () => {
  const [c, d] = parseCommands('(setq org-agenda-custom-commands \'(("x" "X" agenda "" ((ps-number-of-columns 2) (org-agenda-span 1)) ("x.pdf")) ("y" "Y" ((alltodo "" ((ps-landscape-mode t)))) ((ps-paper-type \'a4)) ("y.ps"))))');
  const under = exporterSettings("'((ps-number-of-columns 3) (ps-landscape-mode t) (htmlize-output-type 'css) (org-agenda-remove-tags t))");
  const s = writeSettings((n) => ({ 'ps-number-of-columns': '4', 'ps-print-header': 'nil', 'ps-font-size': "'(6 . 10)" })[n], under, c.settings);
  assert.deepEqual([s['ps-number-of-columns'], s['ps-landscape-mode'], s['ps-print-header'], s['ps-font-size'], s['ps-paper-type']], [2, true, false, [6, 10], 'letter']);
  assert.deepEqual([d.settings.get('ps-paper-type'), d.blocks[0].settings.has('ps-landscape-mode'), under.get('org-agenda-remove-tags')], ['a4', false, true]);
  assert.throws(() => exporterSettings("'((ps-paper-type 'a7))"), /ps-paper-type: Expected one of letter/);
  assert.throws(() => exporterSettings("'((ps-n-up-printing 2))"), /not supported/);
});
test('an init file may set them, and the section of config.org gives what it says', async () => {
  const t = readFileSync(new URL('../examples/config.org', import.meta.url), 'utf8').split('** Agenda views as pages\n')[1].split('\n** ')[0];
  const { settings, problems } = await loadInit({ file: 'init.el', read: async () => /#\+begin_src emacs-lisp\n([\s\S]*?)#\+end_src/.exec(t)[1], trusted: async () => true });
  assert.deepEqual(problems ?? [], []);
  const s = writeSettings((n) => settings[n], exporterSettings(settings['org-agenda-exporter-settings']));
  assert.deepEqual([s['ps-paper-type'], s['ps-landscape-mode'], s['ps-number-of-columns'], s['ps-font-size'], s['ps-print-color-p'], s['org-agenda-add-entry-text-maxlines']], ['a4', true, 2, [9, 9], 'black-white', 3]);
});
