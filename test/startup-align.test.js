// #+STARTUP: align and org-startup-align-all-tables: every table lines up as a file opens. Org's manual (Column Width and Alignment) names the words and the variable The answers of Emacs 30.1 / Org 9.7.11 are in fixtures/table-align-242.json (conformance 0.1.242).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { align, alignAll, startupAlign } from '../core/table.js';
import { createSession } from '../app/ui/session.js';
import { fileTruncates } from '../core/filevars.js';
import { loadInit } from '../core/init.js';

const RAGGED = '* A\n|a|bb|\n|-\n|ccc|1|\ntext\n  |x|\n  |yyy|\n#+begin_example\n|a|b|\n|ccc|d|\n#+end_example\n';
const LINED = '* A\n| a   | bb |\n|-----+----|\n| ccc |  1 |\ntext\n  | x   |\n  | yyy |\n#+begin_example\n|a|b|\n|ccc|d|\n#+end_example\n';
const open = async (text, alignTables = false) => {
  const session = createSession({ app: { storage: { read: async () => ({ text, version: 'v1' }) } }, alignTables: () => alignTables });
  const { id } = await session.openFile('local:a.org');
  return { session, b: () => session.state().buffers.find((x) => x.id === id), id };
};

test('alignAll lines up every table and leaves blocks alone', () => {
  assert.equal(alignAll(RAGGED), LINED);
  assert.equal(alignAll(LINED), LINED);
  assert.equal(alignAll('no table\n'), 'no table\n');
});

test('startupAlign: the last of align and noalign wins', () => {
  assert.equal(startupAlign('* A\n'), null);
  assert.equal(startupAlign('#+STARTUP: overview align\n'), true);
  assert.equal(startupAlign('#+startup: align\n#+STARTUP: noalign\n'), false);
});

test('a file opens aligned when it or the setting asks, and Undo gives the file back', async () => {
  const { session, b, id } = await open(`#+STARTUP: align\n${RAGGED}`);
  assert.equal(b().text, `#+STARTUP: align\n${LINED}`);
  assert.equal(b().dirty, true);
  session.undo(id);
  assert.equal(b().text, `#+STARTUP: align\n${RAGGED}`);
  assert.equal(b().dirty, false);
  assert.equal((await open(RAGGED, true)).b().text, LINED);
  assert.equal((await open(RAGGED)).b().text, RAGGED);
  assert.equal((await open(`#+STARTUP: noalign\n${RAGGED}`, true)).b().text, `#+STARTUP: noalign\n${RAGGED}`);
  assert.equal((await open(LINED, true)).b().dirty, false);
  const ro = `# -*- buffer-read-only: t; -*-\n${RAGGED}`;
  const r = await open(ro, true); // as in Emacs, a read-only buffer is aligned too
  assert.equal(r.b().text, `# -*- buffer-read-only: t; -*-\n${LINED}`);
  assert.equal(r.b().readOnly, true);
});

test('taking the stored copy and M-x org-mode align again; a merge is left as made', async () => {
  let stored = `#+STARTUP: align\n${LINED}`;
  const session = createSession({ app: { storage: { read: async () => ({ text: stored, version: String(stored.length) }) } } });
  const { id } = await session.openFile('local:a.org');
  const text = () => session.state().buffers.find((x) => x.id === id).text;
  stored = `#+STARTUP: align\nnew\n${RAGGED}`;
  await session.refresh('local:a.org');
  assert.equal(text(), `#+STARTUP: align\nnew\n${LINED}`);
  stored = `#+STARTUP: align\nnewer\n${RAGGED}`;
  await session.update(id);
  assert.equal(text(), `#+STARTUP: align\nnewer\n${LINED}`);
  await session.update(id, stored);
  assert.equal(text(), stored);
  session.setMode(id, 'org');
  assert.equal(text(), `#+STARTUP: align\nnewer\n${LINED}`);
  session.undo(id);
  assert.equal(text(), stored);
});

test('truncate-lines as a file variable, and the wrapping kept with a tab', async () => {
  assert.equal(fileTruncates('* A\n'), undefined);
  assert.equal(fileTruncates('# -*- truncate-lines: nil; -*-\n* A\n'), false);
  assert.equal(fileTruncates('* A\n# Local Variables:\n# truncate-lines: t\n# End:\n'), true);
  const { session, b, id } = await open('* A\n');
  assert.equal(b().wrap, undefined);
  session.setWrap(id, true);
  const other = createSession({ app: { storage: { read: async () => ({ text: '* A\n', version: 'v1' }) } } });
  await other.restore(JSON.parse(JSON.stringify(session.snapshot())));
  assert.equal(other.state().buffers[0].wrap, true);
});

test('the init file sets it', async () => {
  const r = await loadInit({ file: 'init.el', read: async () => '(setq org-startup-align-all-tables t)', trusted: async () => true });
  assert.equal(r.settings['org-startup-align-all-tables'], 't');
  assert.deepEqual(r.report, []);
});

const fx = JSON.parse(readFileSync(new URL('./fixtures/table-align-242.json', import.meta.url), 'utf8'));

test('the width of each kind of field, as C-c C-c gives it', () => {
  for (const [name, field, line] of fx.widths) assert.equal(align(`| ${field} | z |\n| ${'m'.repeat(40)} | z |\n`, 0, 2).text.split('\n')[0], line, name);
});

test('opening each kind of document, with the word and with the variable', async () => {
  for (const [name, text, on, want, modified] of fx.opens) {
    const { b } = await open(text, on);
    assert.equal(b().text, want, name);
    assert.equal(b().dirty, modified, name);
  }
});
