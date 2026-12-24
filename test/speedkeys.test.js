// Speed keys against Emacs 30.1 (conformance 0.1.244 sk-*): which characters are commands and which are text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { speedCommand, userKeys } from '../core/speedkeys.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/speedkeys-244.json', import.meta.url), 'utf8'));
test('at the start of a heading a character is a command exactly where it is one in Emacs', () => {
  for (const [key, r] of Object.entries(fx.keys)) {
    if (key.length > 1 && key !== 'SPC') continue; // TAB, RET and DEL keep their own commands
    const c = key === 'SPC' ? ' ' : key;
    const typed = r.text !== null && r.text.split('\n')[2] === `${c}** two`;
    assert.equal(speedCommand(c, '** two') === null, typed, key);
  }
});
test('elsewhere every character is text, and a source block has keys of its own', () => {
  for (const line of ['body two', '- item', 'SCHEDULED: <2026-11-26 Thu>', '| a | b |', '**bold**']) assert.equal(speedCommand('n', line), null);
  assert.equal(speedCommand('e', '#+begin_src emacs-lisp'), 'org-babel-execute-maybe');
  assert.equal(speedCommand('w', '#+begin_src emacs-lisp'), null);
});
test('org-speed-commands: the user’s keys come first; a form is refused', () => {
  const own = userKeys('(("Mine") ("z" . org-priority-up) ("n" . org-todo))');
  assert.equal(speedCommand('z', '* a', own), 'org-priority-up');
  assert.equal(speedCommand('n', '* a', own), 'org-todo');
  assert.throws(() => userKeys('(("n" . (insert "HI")))'), /name of a command/);
});
