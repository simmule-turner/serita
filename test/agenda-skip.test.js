// org-agenda-skip-function and org-agenda-skip-function-global as Lisp of the user's own, in every kind of view, block and command, against Emacs 30.1 (conformance 0.1.250).
// Not in the fixture: in the TODO and search views, a function that gives a position at or before the entry makes Emacs look at it for ever; here it is an error.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runCommand, parseCommands } from '../core/blocks.js';
import { agendaLisp, agendaLispFrom } from '../core/agenda-skip.js';
import { agendaRules } from '../core/agenda-rules.js';
import { agenda } from '../core/agenda.js';
import { createLispFiles, tryLisp, withLispFiles } from '../core/lisp-files.js';
import { loadInit } from '../core/init.js';

const { text, functions, rows } = JSON.parse(readFileSync(new URL('./fixtures/agenda-skip-250.json', import.meta.url), 'utf8'));
const files = [{ name: 'ag.org', text, category: 'ag' }];
const SEEN = "(setq xn 0 xlog nil)\n(fset 'xseen (lambda () (push (list (org-get-heading t t t t) (buffer-substring (point) (line-end-position))) xlog) nil))";
const rulesWith = (everywhere) => agendaRules((n) => (n === 'org-agenda-skip-function-global' ? everywhere ?? null : null));
const entries = (t) => t.split('\n').filter((l) => /^ {2}ag:/.test(l) || /^(?:Search|Headl|List|Global list|Day)/.test(l)).map((l) => l.replace(/\s+/g, ' ').trim()).join('\n');

test('a skip function leaves out what it leaves out in Emacs, and its errors read the same', () => {
  for (const r of rows) {
    agendaLispFrom(() => ({ functions, forms: `${SEEN} ;${r.id}` }));
    let got;
    try {
      const [c] = parseCommands(r.command);
      got = entries(runCommand(c, { files, today: new Date(Date.UTC(2026, 10, 26)), now: null, agendaOpts: { timeGrid: false, rules: rulesWith(r.everywhere) }, stuck: ['LEVEL=1', ['NEXT'], null, ''], compact: null }).text);
    } catch (e) { got = e.message; }
    assert.equal(got.replace(/#\[.*?\]|#<lambda>/g, 'L'), r.want, r.id);
  }
  assert.ok(rows.length > 170);
});

const day = (rule, fns = functions, forms = SEEN) => {
  agendaLispFrom(() => ({ functions: fns, forms }));
  const at = new Date(Date.UTC(2026, 11, 24));
  const v = agenda(files, { start: at, today: at, span: 'day', timeGrid: false, rules: rulesWith(rule) });
  return v.days.flatMap((d) => d.entries ?? d.items ?? []).map((e) => e.title);
};

test('the agenda asks at the line that puts the entry on the day', () => {
  const all = day(null);
  assert.ok(all.includes('e Habit') && all.includes('f Waiting') && all.includes('b Child one'));
  assert.deepEqual(all.filter((t) => !day('my-skip-habit').includes(t)), ['e Habit']);
  const plain = day('(lambda () (when (looking-at "<") (line-end-position)))');
  assert.ok(!plain.includes('f Waiting') && plain.includes('e Habit'));
});

test('the init file gives the function, the variables it reads and the setting', async () => {
  const init = "(defvar my-tag \"work\")\n(defun my-off () (when (member my-tag (org-get-tags)) (org-end-of-subtree t)))\n(setq org-agenda-skip-function-global 'my-off)";
  const r = await loadInit({ file: 'local:init.el', trusted: async () => true, read: async () => init });
  assert.deepEqual(r.report, []);
  assert.deepEqual(day(r.settings['org-agenda-skip-function-global'], r.functions, r.exports), ['e Habit']);
});

test('a position that would keep Emacs at one entry for ever is an error that names the function', () => {
  const view = (type, match, fn) => { agendaLispFrom(() => ({ functions: '(defun my-stay () (point))', forms: '' })); return () => runCommand(parseCommands(`(setq org-agenda-custom-commands '(("x" "X" ${type} "${match}" ((org-agenda-skip-function ${fn})))))`)[0], { files, today: new Date(Date.UTC(2026, 11, 24)), now: null, agendaOpts: { rules: rulesWith(null) }, compact: null }).text; };
  assert.throws(view('alltodo', '', "'my-stay"), /The skip function my-stay gave position \d+, which is not after the entry “a One”/);
  assert.throws(view('search', 'h', '(lambda () 1)'), /The skip function gave position 1,/);
  assert.doesNotMatch(view('tags', 'work', "'my-stay")(), /a One/);
});

test('a skip function can look in other files, and change none', () => {
  const functions = "(defun my-wanted () (org-map-entries (lambda () (org-get-heading t t t t)) nil '(\"list.org\")))\n(defun my-off () (unless (member (org-get-heading t t t t) (my-wanted)) (org-entry-end-position)))";
  const lib = createLispFiles({ texts: new Map([['local:list.org', '* e Habit\n* f Waiting\n']]), readOnly: true });
  const got = withLispFiles(lib, () => { agendaLispFrom(() => ({ functions, forms: '' })); return runCommand(parseCommands(`(setq org-agenda-custom-commands '(("x" "X" alltodo "" ((org-agenda-skip-function 'my-off)))))`)[0], { files, today: new Date(Date.UTC(2026, 11, 24)), now: null, agendaOpts: { rules: rulesWith(null) }, compact: null }).text; });
  assert.deepEqual(entries(got).split('\n').slice(1), ['ag: TODO e Habit', 'ag: WAIT f Waiting :work:']);
});

test('a view whose skip function asks for a file is made again once the file is read', async () => {
  const functions = "(setq my-count 0)\n(defun my-off () (setq my-count (1+ my-count)) (unless (member (org-get-heading t t t t) (org-map-entries (lambda () (org-get-heading t t t t)) nil '(\"list.org\"))) (org-entry-end-position)))";
  agendaLispFrom(() => ({ functions, forms: '(setq my-count 0)' }));
  const lib = createLispFiles({ read: async (n) => (n === 'local:list.org' ? '* e Habit\n' : null), readOnly: true });
  const got = await tryLisp(lib, [agendaLisp], () => runCommand(parseCommands(`(setq org-agenda-custom-commands '(("x" "X" alltodo "" ((org-agenda-skip-function 'my-off)))))`)[0], { files: [{ ...files[0], name: 'local:ag.org' }], today: new Date(Date.UTC(2026, 11, 24)), now: null, agendaOpts: { rules: rulesWith(null) }, compact: null }).text);
  assert.deepEqual(entries(got).split('\n').slice(1), ['ag: TODO e Habit']);
});
