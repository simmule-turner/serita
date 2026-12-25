import test from 'node:test';
import assert from 'node:assert/strict';
import { rowLisp, rowShows, lispRow, hasLisp, rowVariables, rowChips, rowKeys } from '../core/setting-lisp.js';
import { settingKey } from '../core/init.js';
import { AGENDA_ROWS, rowId } from '../core/agenda-rows.js';
import { RULES } from '../core/agenda-rules.js';
import { EDIT_ROWS } from '../core/edit-rows.js';
import { EXPORT_ROWS } from '../core/export-rows.js';
import { EXPORT_VARS, OPTION_VARS, readExportVar } from '../core/export-vars.js';
import { readForms } from '../core/lisp-read.js';

const LISP_ROWS = [...AGENDA_ROWS, ...EXPORT_ROWS, ...EDIT_ROWS];

const ROWS = [...LISP_ROWS.map((r) => rowId(r[2])), 'modules', 'crypt-reuse', 'priority-highest', 'priority-lowest', 'priority-default', 'time-grid-spec', 'grid-now', 'grid-now-text', 'notime-late', 'noeffort-high', 'contact-photos', 'search-context', 'search-extra', 'agenda-sorting', 'agenda-tags-column', 'birthday-format', 'agenda-user-cmp', 'habit-column', 'habit-preceding', 'habit-following', 'habit-show', 'habit-today-only', 'habit-all-today', 'habit-green', 'habit-today-glyph', 'habit-done-glyph', 'habit-past-days', 'agenda-files', 'contacts-files', 'diary-file', 'birthday-property', 'diary-on', 'holidays-agenda', 'time-grid', 'date-style', 'tags-column', 'indented', 'stars', 'archive', 'archive-done', 'archive-reversed', 'archive-context', 'ics-scheduled', 'ics-deadline', 'ics-todo', 'ics-body', 'ics-sexps', 'ics-exclude', 'cycle-archived', 'inline-images', 'image-width', 'remote-images', 'tag-inherit', 'tag-inherit-exclude', 'attach-folder', 'attach-method', 'attach-new', 'attach-tag', 'attach-relative', 'attach-inherit', 'attach-link', 'attach-archive', 'attach-expert', 'attach-layouts', 'log-clock-out', 'clock-in-state', 'clock-out-state', 'clock-when-done', 'clock-zero', 'clock-drawer', 'duration', 'duration-units', 'log-drawer', 'log-repeat', 'log-done', 'log-reschedule', 'log-redeadline', 'log-refile', 'shift-select', 'link-abbrev', 'link-search', 'link-keep', 'link-id', 'fn-label', 'fn-section', 'fn-inline', 'fn-adjust', 'refile-new', 'holidays-local', 'html-head', 'refile', 'agenda-prefix', 'capture-templates', 'holidays'];
const DEFAULTS = { 'org-refile-settings': "(setq org-refile-targets '((nil :level . 1)))", 'org-agenda-prefix-settings': '(setq org-agenda-category-icon-alist nil)', 'org-capture-templates': '(setq org-capture-templates \'(("t" "Task" entry (file+headline ".notes" "Tasks") "* TODO %?")))' };

test('every row with a Lisp form shows its Emacs default as Lisp that stores nothing', async () => {
  for (const row of ROWS) {
    assert.ok(hasLisp(row), row);
    const text = rowLisp(row, () => undefined, DEFAULTS);
    const r = await lispRow(row, text, DEFAULTS);
    assert.equal(r.error, undefined, `${row}: ${r.error}`);
    for (const [k, v] of Object.entries(r.set)) assert.equal(v, '', `${row} ${k} ${text}`);
  }
});

test('what a row stores shows back as the same Lisp and stores the same again', async () => {
  const samples = {
    'log-done': 'time', 'indented': 't', 'date-style': 'european', 'tags-column': '-60', 'archive': '%s_old::', 'diary-file': 'github:o/r/diary',
    'ics-exclude': 'a b', 'ics-todo': 'all', 'tag-inherit': 'nil', 'clock-drawer': '2', 'fn-section': 'nil', 'link-abbrev': '(("gh" . "https://github.com/%s"))',
    'modules': 'org-habit ol-info', 'time-grid-spec': '((weekly) (900 1730) ".." "--")', 'priority-lowest': '?E', 'priority-default': '3', 'habit-column': '50', 'agenda-tags-column': '-100', 'birthday-format': 'Born: %l is %Y', 'agenda-user-cmp': '(lambda (a b) (cond ((< (length a) (length b)) -1)))', 'habit-today-glyph': '?T', 'habit-past-days': '2', 'habit-green': 't', 'grid-now-text': 'NOW', 'agenda-sorting': '((agenda priority-down time-up) (todo category-up))', 'image-width': '(400)', 'duration': 'h:mm', 'contacts-files': 'a.org b.org', 'agenda-files': '("local:a.org" "github:o/r/b.org")', 'holidays-local': '(holiday-fixed 3 14 "Pi Day")',
    'html-head': '<link rel="stylesheet" href="x.css">', 'attach-layouts': 'prefix-id', 'log-drawer': 'LOGBOOK', 'time-grid': 'nil', 'remote-images': 'download',
  };
  for (const [row, stored] of Object.entries(samples)) {
    const key = settingKey(rowVariables(row)[0]);
    const text = rowLisp(row, (k) => (k === key ? stored : undefined), DEFAULTS);
    const r = await lispRow(row, text, DEFAULTS);
    assert.equal(r.error, undefined, `${row}: ${r.error} in ${text}`);
    assert.equal(r.set[key], stored, `${row}: ${text}`);
  }
});

test('the groups of forms keep their text and the holiday kinds list what is off', async () => {
  const refile = "(setq org-refile-targets '((nil :maxlevel . 2)))\n(setq org-refile-use-outline-path t)";
  assert.equal(rowLisp('refile', (k) => (k === 'org-refile-settings' ? refile : undefined), DEFAULTS), refile);
  assert.equal((await lispRow('refile', refile, DEFAULTS)).set['org-refile-settings'], refile);
  const four = 'general christian solar hebrew';
  assert.equal(rowLisp('holidays', () => four, DEFAULTS), '(setq holiday-islamic-holidays nil)\n(setq holiday-bahai-holidays nil)\n(setq holiday-oriental-holidays nil)');
  assert.deepEqual((await lispRow('holidays', '(setq holiday-islamic-holidays nil holiday-bahai-holidays nil holiday-oriental-holidays nil)', DEFAULTS)).set['calendar-holidays'], 'general christian hebrew solar');
  assert.equal(rowLisp('holidays', () => 'general christian hebrew islamic bahai chinese solar all-islamic', DEFAULTS), '(setq calendar-islamic-all-holidays-flag t)');
});

test('text that is not valid for the row is refused with a reason', async () => {
  assert.match((await lispRow('log-done', "(setq org-startup-indented t)", DEFAULTS)).error, /not set here/);
  assert.match((await lispRow('diary-file', '(setq diary-file 3)', DEFAULTS)).error, /string/i);
  assert.match((await lispRow('tags-column', '(setq org-tags-column "x")', DEFAULTS)).error, /integer/i);
  assert.ok((await lispRow('log-done', '(setq org-log-done', DEFAULTS)).error);
});

test('a row of choices offers them as chips; a row of free text offers none', () => {
  assert.deepEqual(rowChips('indented'), [['t', 'On'], ['nil', 'Off']]);
  assert.equal(rowChips('log-done').length, 3);
  assert.equal(rowChips('diary-file'), null);
});

test('every key a Settings row stores is one the app keeps, so Save is never dropped', async () => {
  const { SETTING_KEYS } = await import('../app/ui/config.js');
  const { readFileSync } = await import('node:fs');
  const main = readFileSync(new URL('../app/main.js', import.meta.url), 'utf8');
  const rows = [...main.matchAll(/^  \['[^'\n]+', '([a-z0-9-]+)', '[^'\n]+', \(\) =>/gm)].map((m) => m[1]).filter((r) => hasLisp(r));
  assert.ok(rows.length > 100, `${rows.length} rows`);
  const missing = [];
  for (const row of rows) for (const key of rowKeys(row, settingKey)) if (!SETTING_KEYS.includes(key)) missing.push(`${row}: ${key}`);
  assert.deepEqual(missing, []);
});

test('every agenda and export variable has a row, its choices are values the variable takes, and a choice shows by its name', async () => {
  const names = LISP_ROWS.map((r) => r[2]);
  for (const n of [...Object.keys(RULES), ...Object.keys(EXPORT_VARS)]) assert.ok(names.includes(n), n);
  assert.equal(new Set(names).size, names.length);
  for (const [, label, name, dflt, chips] of LISP_ROWS) {
    assert.ok(label.length <= 28, label);
    for (const [lisp, says] of chips ?? []) {
      const got = await lispRow(rowId(name), `(setq ${name} ${lisp})`, DEFAULTS);
      assert.equal(got.error, undefined, `${name} ${lisp}: ${got.error}`);
      assert.equal(rowShows(rowId(name), (k) => got.set[k]), says, `${name} ${lisp}`);
      if (lisp === dflt) assert.equal(got.set[name], '', `${name} default`);
    }
  }
});

test('the default of a row that stands for an #+OPTIONS: word is the one of that word', () => { for (const [, , name, dflt] of EXPORT_ROWS) if (OPTION_VARS[name]) assert.equal(dflt, OPTION_VARS[name][1], name); });

test('the default an export row shows is the default the exporters use', () => {
  const same = { 'org-ascii-bullets': 'the three character sets', 'org-ascii-underline': 'the same', 'org-export-exclude-tags': 'null: not set', 'org-export-select-tags': 'null: not set', ...OPTION_VARS }; // spelled out in the row, empty in the code
  for (const [, , name, dflt] of EXPORT_ROWS) if (!same[name]) assert.deepEqual(readExportVar(name, readForms(dflt, { integers: true })[0]), EXPORT_VARS[name].dflt, name);
});
