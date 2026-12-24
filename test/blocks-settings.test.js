// Custom agenda blocks that set agenda variables. The answers of Emacs 30.1 are those of test/agenda-rules.test.js (conformance 0.1.244):
// a variable set in a block, or for the whole command, has to give the text it gives when it is set for the agenda.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCommands, runCommand } from '../core/blocks.js';
import { agendaRules, RULES } from '../core/agenda-rules.js';
import { DEFAULT_FORMATS } from '../core/prefix.js';
import { logSpec } from '../core/agenda-log.js';
import { readForms } from '../core/lisp-read.js';
import { printLisp } from '../core/init.js';

const at = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const doc = at('agenda-223.org');
const { log, cases } = JSON.parse(at('agenda-rules-244.json'));
const day = (s) => new Date(`${s}T00:00:00Z`);
const TYPES = { todo: 'alltodo ""', tags: 'tags "work"', tagstodo: 'tags-todo "work|home"', search: 'search "TODO"' };
const command = (block, forAll = '()') => parseCommands(`(setq org-agenda-custom-commands '(("x" "X" (${block}) ${forAll})))`)[0];
const forms = (c) => readForms(`(${c.set})`, { integers: true })[0] ?? [];
const env = (c, rules = agendaRules()) => ({
  files: [{ category: c.cat ?? 'x', text: c.id?.startsWith('log-') ? log : doc }], today: day(/^(ign|honor)/.test(c.id) ? '2026-12-23' : '2026-11-26'), now: '23:59', log: null,
  agendaOpts: { rules, today: day(/^(ign|honor)/.test(c.id) ? '2026-12-23' : '2026-11-26'), span: c.view === 'plain' ? 'week' : c.view, timeGrid: true, log: logSpec(rules['org-agenda-start-with-log-mode'], rules), prefix: { formats: DEFAULT_FORMATS, icons: [], rules } },
});

// the clock report belongs to the whole agenda; a month and a start day count from another day in the probe
const usable = cases.filter((c) => !c.error && c.set && c.view !== 'month' && forms(c).every(([v]) => v.sym in RULES && !/clockreport|start-day|agenda-span/.test(v.sym)));

test('a variable set in a block, or for the command, gives what it gives for the agenda', () => {
  assert.ok(usable.length > 150, String(usable.length));
  for (const c of usable) {
    const set = `(${c.set})`;
    const vars = Object.fromEntries(forms(c).map((x) => [x[0].sym, x[1]]));
    const rules = agendaRules((n) => (n in vars ? printLisp(vars[n]?.quote !== undefined ? vars[n].quote : vars[n]) : null));
    const type = TYPES[c.view] ?? 'agenda ""';
    const want = runCommand(command(`(${type})`), env(c, rules)).text;
    if (/start-with-log-mode/.test(c.set)) { assert.equal(runCommand(command(`(${type})`, set), env(c)).text, want, `command ${c.id} ${set}`); continue; } // counts only for the command (conformance 0.1.246)
    assert.equal(runCommand(command(`(${type} ${set})`), env(c)).text, want, `block ${c.id} ${set}`);
    assert.equal(runCommand(command(`(${type})`, set), env(c)).text, want, `command ${c.id} ${set}`);
    if (!TYPES[c.view]) assert.equal(runCommand(command(`(${type} ${set})`), env(c)).text.trimEnd(), c.text.replaceAll('{CAT}', c.cat).trimEnd(), `Emacs ${c.id} ${set}`);
  }
});

const two = '* TODO [#B] One :a:\n* TODO [#A] Two :b:\n';
const run = (block, forAll) => runCommand(command(block, forAll), { files: [{ category: 'x', text: two }], today: day('2026-11-26'), agendaOpts: {} }).text;

test('a block has its own prefix, order, tags column and limit; its setting wins over the command’s', () => {
  assert.match(run('(alltodo "" ((org-agenda-prefix-format "> ")))', '((org-agenda-tags-column 0))'), /^> TODO \[#A\] Two :b:$/m);
  assert.match(run('(alltodo "" ((org-agenda-prefix-format \'((todo . "- "))))) (alltodo "")'), /^- TODO[\s\S]*^ {2}x: /m);
  assert.ok(((t) => t.indexOf('One') < t.indexOf('Two'))(run('(alltodo "" ((org-agenda-sorting-strategy \'(priority-up))))')));
  assert.ok(((t) => t.indexOf('Two') < t.indexOf('One'))(run('(alltodo "" ((org-agenda-sorting-strategy \'((todo priority-down)))))')));
  const text = run('(alltodo "" ((org-agenda-max-entries 2))) (alltodo "")', '((org-agenda-max-entries 1))');
  assert.equal(text.match(/One/g).length, 1);
  assert.equal(text.match(/Two/g).length, 2);
});

test('a value a variable does not take, or a variable a block cannot set, is an error that names both', () => {
  assert.throws(() => command('(agenda "" ((org-agenda-start-on-weekday 9)))'), /Command x: org-agenda-start-on-weekday: Expected nil or a day/);
  assert.throws(() => command('(alltodo "" ((org-agenda-sorting-strategy \'(sideways))))'), /Command x: org-agenda-sorting-strategy: sideways is not a sorting key/);
});
