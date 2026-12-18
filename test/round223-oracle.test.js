// Custom agenda commands against the Emacs 30.1 (Org 9.7.11) answers of conformance round 0.1.223: block layout, separators, headers,
// compact blocks and the settings of a command. Only the cases where Serita and Emacs agree are kept (the rest are in ROADMAP.org).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const B = await import(new URL('../core/blocks.js', import.meta.url).href);
const fixture = JSON.parse(readFileSync(new URL('./fixtures/emacs-223.json', import.meta.url), 'utf8'));
const AGD = readFileSync(new URL('./fixtures/agenda-223.org', import.meta.url), 'utf8');
const TODAY = new Date(Date.UTC(2026, 10, 26));
const norm = (t) => t.replace(/^\s*\d+:\d\d\.{6} now.*\n/m, '').replace(/\s+$/, '');
const KEYS = { 'org-agenda-block-separator': 'separator', 'org-agenda-compact-blocks': 'compact', 'org-agenda-overriding-header': 'header' };

test('block agendas lay out as Emacs 30.1 does', () => {
  assert.ok(fixture.length > 200);
  for (const c of fixture) {
    const doc = c.kind === 'empty' ? '#+TODO: TODO NEXT | DONE\n* Plain heading\n' : c.kind === 'only' ? '#+TODO: TODO NEXT | DONE\n* NEXT Only next :work:\n' : AGD;
    const env = { files: [{ category: 'ag', text: doc }], today: TODAY, now: c.now && c.now.padStart(5, '0'), agendaOpts: {} };
    for (const m of c.binds.matchAll(/\((org-agenda-[a-z-]+) ([^()]*|\([^()]*\))\)/g)) {
      const k = KEYS[m[1]];
      if (k) env[k] = B.parseCommands(`(setq org-agenda-custom-commands '(("x" "x" agenda "" ((${m[1]} ${m[2]})))))`)[0].blocks[0].settings.get(m[1]);
    }
    assert.equal(norm(B.runCommand(B.parseCommands(c.command)[0], env).text), c.expected, c.id);
  }
});

test('an unsupported setting or block type is an error', () => {
  assert.throws(() => B.parseCommands(`(setq org-agenda-custom-commands '(("a" "A" ((agenda "" ((org-agenda-skip-function 'x)))))))`), /org-agenda-skip-entry-if/);
  assert.throws(() => B.parseCommands(`(setq org-agenda-custom-commands '(("a" "A" ((agenda "" ((org-agenda-skip-function '(org-agenda-skip-entry-if 'never))))))))`), /not a condition/);
  assert.throws(() => B.parseCommands(`(setq org-agenda-custom-commands '(("a" "A" ((agenda "" ((org-agenda-todo-ignore-scheduled t)))))))`), /not supported/);
  assert.throws(() => B.parseCommands(`(setq org-agenda-custom-commands '(("a" "A" ((clock "")))))`), /not a block type/);
});

test('the commands read from init text', () => {
  const [c] = B.parseCommands(`(setq org-agenda-custom-commands '(("n" "Next" todo "NEXT")))`);
  assert.equal(c.key, 'n'); assert.equal(c.description, 'Next'); assert.equal(c.blocks[0].type, 'todo');
});
