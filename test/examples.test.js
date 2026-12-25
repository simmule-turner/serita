// The example files: each loads and parses, says what it claims, and the settings example covers every setting.
import { createLispFiles, tryLisp } from '../core/lisp-files.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { analyze } from '../core/outline.js';
import { agenda } from '../core/agenda.js';
import { parseTemplates, promptsOf, expand, place } from '../core/capture.js';
import { parseRefileSettings, listTargets, archiveSubtree } from '../core/refile.js';
import { parseStringList } from '../core/lisp-list.js';
import { openClock } from '../core/clock.js';
import { isEffort } from '../core/effort.js';
import { propertiesOf } from '../core/properties.js';
import { SETTING_KEYS } from '../app/ui/config.js';
import { createAlerts, apptEntries } from '../core/alerts.js';
import { readForms } from '../core/lisp-read.js';

const dir = new URL('../examples/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.org')).sort();
const read = (f) => readFileSync(new URL(f, dir), 'utf8');
const date = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const block = (text, heading) => {
  const at = text.indexOf(`** ${heading}\n`);
  return /#\+begin_src emacs-lisp\n([\s\S]*?)#\+end_src/.exec(text.slice(at))[1];
};

test('there is an example for each area that is built', () => {
  for (const f of ['info', 'outline', 'dates', 'clocking', 'capture', 'refile-archive', 'weekly-review', 'project', 'search-replace', 'config', 'diary', 'contacts', 'agenda-birthdays', 'tables']) assert.ok(files.includes(`${f}.org`), `${f}.org`);
});

test('every example has a title and a license line and parses', () => {
  for (const f of files) {
    const t = read(f);
    assert.match(t, /^#\+TITLE: \S/m, `${f} title`);
    assert.match(t, /^# CC0 1\.0/m, `${f} license`);
    assert.ok(t.endsWith('\n'), `${f} ends with a newline`);
  }
});

test('every timestamp names the right weekday', () => {
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  for (const f of files) for (const m of read(f).matchAll(/[<[](\d{4})-(\d\d)-(\d\d) (\w{3})/g)) assert.equal(DAYS[date(`${m[1]}-${m[2]}-${m[3]}`).getUTCDay()], m[4], `${f}: ${m[0]}`);
});

test('the settings example names every setting the app keeps', () => {
  const t = read('config.org');
  for (const k of SETTING_KEYS) assert.ok(t.includes(k), k);
  assert.ok(t.includes('org-refile-settings') && t.includes('org-log-into-drawer'));
});

test('the settings example forms are ones the app accepts', () => {
  const t = read('config.org');
  assert.deepEqual(parseStringList(/setq org-agenda-files '(\([^)]*\))/.exec(block(t, 'Agenda files'))[1]), ['capture.org', 'weekly-review.org', 'project.org']);
  assert.equal(parseTemplates(block(t, 'Capture templates')).length, 9);
  assert.equal(parseRefileSettings(block(t, 'Refile targets')).outline, true);
});

test('the capture template with Lisp lists the open tasks of the agenda files', async () => {
  const code = /\(defun my-open-tasks[\s\S]*?(?=#\+end_src)/.exec(read('capture.org'))[0];
  const [tpl] = parseTemplates(code);
  const files = createLispFiles({ agenda: ['local:a.org', 'local:b.org'], read: async (n) => ({ 'local:a.org': '* TODO Sand\n* DONE Buy\n', 'local:b.org': '* Note\n** TODO Dig\n' })[n] ?? null });
  const e = await tryLisp(files, [tpl.lisp], () => expand(tpl.template, { answers: [], now: new Date(Date.UTC(2026, 11, 24, 9, 0)), lisp: tpl.lisp }));
  assert.equal(e.text, '* Plan for <2026-12-24 Thu>\n- [ ] Sand\n- [ ] Dig\n\n');
});

test('each capture template files into capture.org', () => {
  const tpls = parseTemplates(block(read('config.org'), 'Capture templates'));
  for (const tpl of tpls.filter((x) => !x.group)) {
    const answers = promptsOf(tpl.template).map(() => 'x');
    const e = expand(tpl.template, { answers, now: new Date(Date.UTC(2026, 10, 23, 9, 0)), link: '' });
    const r = place(read('capture.org'), tpl, e.text.replace('\n  \n', '\n'), { date: new Date(Date.UTC(2026, 10, 23, 9, 0)) });
    assert.ok(r.text.length > read('capture.org').length, tpl.key);
  }
});

test('the weekly review shows its entries on the right days', () => {
  const r = agenda([{ category: 'review', text: read('weekly-review.org') }], { start: date('2026-11-23'), span: 'week', today: date('2026-11-23') });
  const on = (day) => r.days.find((d) => d.date.toISOString().slice(0, 10) === day)?.entries.map((e) => e.title) ?? [];
  assert.ok(on('2026-11-23').includes('Plan the week'));
  assert.ok(on('2026-11-24').includes('Team meeting'));
  assert.ok(on('2026-11-27').includes('Submit the expense report'));
  assert.ok(on('2026-11-25').includes('Water the plants'));
});

test('the clocking examples have closed clocks and valid efforts', () => {
  for (const f of ['clocking.org', 'project.org']) {
    const t = read(f);
    assert.equal(openClock(t), null, f);
    const a = analyze(t);
    for (const h of a.heads) { const e = propertiesOf(t, h.line).find(([n]) => n === 'Effort'); if (e) assert.ok(isEffort(e[1]), `${f}: ${e[1]}`); }
  }
});

test('the refile and archive example offers targets and archives a subtree', () => {
  const text = read('refile-archive.org');
  const s = parseRefileSettings(block(read('config.org'), 'Refile targets'));
  const targets = listTargets([{ name: 'refile-archive.org', text }], s, { current: 'refile-archive.org' });
  assert.ok(targets.some((t) => t.label === 'Projects/Alpha'));
  const line = text.split('\n').findIndex((l) => l === '** Call the plumber' || l.endsWith('Call the plumber'));
  const r = archiveSubtree(text, line, { fileName: 'refile-archive.org', category: 'refile-archive', location: '%s_archive::', now: new Date(Date.UTC(2026, 10, 23, 9, 0)), archiveText: null });
  assert.ok(r.archive.text.includes('* Call the plumber') && !r.text.includes('Call the plumber'));
});

test('the birthday examples work together', () => {
  const v = agenda([{ category: 'agenda', text: read('agenda-birthdays.org') }], { start: date('2026-11-23'), span: 'day', today: date('2026-11-23'), timeGrid: false, contacts: { texts: [read('contacts.org')] } });
  assert.deepEqual(v.days[0].entries.map((e) => e.title), ['Birthday: Jane Doe (36th)', 'Birthday: John Smith (0th)']);
});

test('every example is offered under Sample documents and cached for offline use', () => {
  const main = readFileSync(new URL('../app/main.js', import.meta.url), 'utf8');
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  // guide.org includes the other examples by name, so it works from a folder that holds them and is not a sample
  for (const f of files.filter((x) => x !== 'guide.org')) { const id = f.replace(/\.org$/, ''); assert.ok(main.includes(`['${id}',`), `${id} is in the sample list`); assert.ok(sw.includes(`'examples/${f}'`), `${id} is cached`); }
});

test('alerts.org: its Lisp runs, its hooks and handlers do what it says, and its appointments are found', () => {
  const text = read('alerts.org');
  const blocks = [...text.matchAll(/#\+begin_src emacs-lisp\n([\s\S]*?)#\+end_src/g)].map((m) => m[1]);
  assert.ok(blocks.length >= 8);
  const src = blocks.join('\n');
  const forms = readForms(src, { spans: true });
  const isDefun = (f) => Array.isArray(f.form) && f.form[0]?.sym === 'defun';
  const functions = forms.filter(isDefun).map((f) => src.slice(f.start, f.end)).join('\n\n');
  const rest = forms.filter((f) => !isDefun(f)).map((f) => src.slice(f.start, f.end)).join('\n');
  const log = [];
  const a = createAlerts({ functions, alerts: rest, settings: {}, onMessage: (t) => log.push(`msg:${t}`), onBeep: () => log.push('beep'), onNotify: (n) => log.push(`note:${n.title}|${n.body}`) });
  assert.deepEqual(a.errors, []);
  assert.equal(a.apptActive(), true);
  assert.equal(a.warnMinutes(), 15);
  const v = agenda([{ category: 'alerts', text }], { start: date('2026-12-19'), span: 'day', today: date('2026-12-19'), timeGrid: false });
  const due = apptEntries(v.days[0].entries);
  assert.deepEqual(due.map((d) => d.text.slice(0, 5)), ['09:30', '09:45', '14:00']);
  assert.ok(due[0].text.startsWith('09:30 TODO [#A] Dentist') && due[0].text.endsWith(':health:'));
  a.apptCheck(due, 9 * 60 + 20, date('2026-12-19'));
  assert.ok(log.some((l) => l.startsWith('note:In 10 minutes|09:30 TODO [#A] Dentist')), log.join(' / '));
  log.length = 0;
  a.apptCheck(due, 9 * 60 + 40, date('2026-12-19'));
  assert.ok(!log.some((l) => /^note:/.test(l)), 'the quiet entry sends no notification');
  log.length = 0;
  a.timerDone('Boil the eggs');
  assert.ok(log.some((l) => l.startsWith('note:Timer|Boil the eggs: time out')));
  log.length = 0;
  a.effortReached('Write the report', '0:02');
  assert.equal(log.filter((l) => l === 'beep').length, 4); // org-clock-sound t, then the handler's own two
  assert.ok(log.some((l) => l.startsWith('note:Effort reached|Task ‘Write the report’ should be finished by now. (0:02)')));
});

test('config.org: the settings for stamps, states, holidays, alerts and export functions run in an init file', async () => {
  const { loadInit } = await import('../core/init.js');
  const t = read('config.org');
  const run = async (heading) => loadInit({ file: 'local:init.el', read: async () => block(t, heading), trusted: async () => true });
  for (const h of ['Refile order, stamps and states', 'Alerts of your own', 'Holidays', 'Functions before and after an export']) {
    const r = await run(h);
    assert.deepEqual(r.report.filter((x) => x.kind !== 'set'), [], h);
  }
  const s = (await run('Refile order, stamps and states')).settings;
  assert.equal(s['org-todo-repeat-to-state'], 'NEXT');
  assert.equal(String(s['org-time-stamp-rounding-minutes']), '15');
  assert.equal((await run('Holidays')).settings['calendar-holidays'], 'general christian hebrew chinese solar all-hebrew all-chinese');
});

test('config.org names every setting of the Variables manual', () => {
  const names = [...readFileSync(new URL('../manual/variables.org', import.meta.url), 'utf8').matchAll(/^\*\* (\S+)/gm)].map((m) => m[1]);
  const t = read('config.org');
  assert.deepEqual(names.filter((n) => !t.includes(n)), []);
});

test('babel.org: a block takes the code of another by name', async () => {
  const { executeBlock, blocks } = await import('../core/babel.js');
  const { makeLisp } = await import('../core/elisp.js');
  const t = read('babel.org');
  const bill = blocks(t).find((x) => x.name === 'bill');
  assert.equal((await executeBlock(t, bill.begin, { lisp: makeLisp([]), ask: async () => true, confirm: true })).value.f, 60);
});

test('export.org: the table of symbols and the table of languages say what the exports write', async () => {
  const { ENTITIES } = await import('../core/entities.js');
  const { translate } = await import('../core/dictionary.js');
  const t = read('export.org');
  let n = 0;
  for (const row of t.matchAll(/^\| (~\\[^|]*?) *\| ([^|]*?) *\| ([^|]*?) *\|$/gm)) {
    const names = [...row[1].matchAll(/\\([a-z0-9]+)/g)].map((m) => m[1]);
    assert.equal(names.map((k) => ENTITIES[k].utf8).join(', '), row[2]);
    assert.equal(names.map((k) => ENTITIES[k].ascii).join(', '), row[3]);
    n += names.length;
  }
  assert.ok(n >= 15);
  for (const code of ['de', 'es', 'fr', 'it', 'nl', 'pt_BR', 'ru', 'ja']) { assert.ok(t.includes(` ${code} `), code); assert.notEqual(translate('Table of Contents', code, 'html'), 'Table of Contents', code); }
  assert.equal(translate('Table of Contents', 'fr', 'html'), 'Table des matières');
});
