// Stuck projects and skip functions against the Emacs 30.1 (Org 9.7.11) answers of conformance rounds 0.1.231 and 0.1.232: the (stuck "") block with
// org-stuck-projects, and org-agenda-skip-entry-if / org-agenda-skip-subtree-if with every condition. Only the cases where Serita and
// Emacs agree are kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const B = await import(new URL('../core/blocks.js', import.meta.url).href);
const fixture = ['emacs-231.json', 'emacs-232.json'].flatMap((f) => JSON.parse(readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8')));
const AGD = readFileSync(new URL('./fixtures/agenda-223.org', import.meta.url), 'utf8');
const TODAY = new Date(Date.UTC(2026, 10, 26));
const norm = (t) => t.replace(/^\s*\d+:\d\d\.{6} now.*\n/m, '').replace(/\s+$/, '');
const run = (c) => B.runCommand(B.parseCommands(c.command)[0], { files: [{ category: 'ag', text: c.doc ?? AGD }], today: TODAY, now: c.now && c.now.padStart(5, '0'), agendaOpts: {}, stuck: c.stuck });

test('stuck projects and skip conditions answer as Emacs 30.1 does', () => {
  assert.ok(fixture.length > 190);
  for (const c of fixture) {
    if (c.error) assert.throws(() => run(c), new RegExp(c.error.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), c.id);
    else assert.equal(norm(run(c).text), c.expected, c.id);
  }
});

test('the argument of todo counts only as the last and only todo condition', () => {
  const [c] = B.parseCommands(`(setq org-agenda-custom-commands '(("a" "A" ((todo "" ((org-agenda-skip-function '(org-agenda-skip-entry-if 'todo '("NEXT") 'scheduled))))))))`);
  assert.equal(c.blocks[0].settings.get('org-agenda-skip-function').conditions[0].arg, undefined);
  const [d] = B.parseCommands(`(setq org-agenda-custom-commands '(("a" "A" ((todo "" ((org-agenda-skip-function '(org-agenda-skip-entry-if 'scheduled 'todo '("NEXT")))))))))`);
  assert.deepEqual(d.blocks[0].settings.get('org-agenda-skip-function').conditions[1].arg, ['NEXT']);
});
