// What the matrix of conformance 0.1.258 and 0.1.259 changed beside the plain motion keys (those are in matrix-core.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { changeTodoState, loggingOf } from '../core/todo-state.js';
import { replacePlanning, setPlanning } from '../core/timestamp.js';
import { setTags } from '../core/outline-edit.js';
import { createTable } from '../core/table.js';
import { returnAtPoint } from '../core/spacekeys.js';
import { backwardUpList, downList } from '../core/sexpkeys.js';
import { analyze } from '../core/outline.js';
import { archiveToSibling } from '../core/refile.js';
import { toggleHeading } from '../core/lists.js';
import { blocks, editInfo, writeBack } from '../core/babel.js';

const NOW = new Date(Date.UTC(2026, 11, 24, 23, 56));
const ctx = (o = {}) => ({ tagsColumn: -77, logDone: 'time', logRepeat: 'time', drawer: () => null, now: NOW, headings: {}, ...o });

test('the LOGGING property takes the place of the logging settings, in the entry and below it', () => {
  const T = '* TODO A\n:PROPERTIES:\n:LOGGING: nil\n:END:\n** TODO B\n* TODO C\n:PROPERTIES:\n:LOGGING: lognotedone WAIT(@/!)\n:END:\n';
  assert.deepEqual(loggingOf(T, 0), { logDone: 'off', logRepeat: 'off', marks: {} });
  assert.deepEqual(loggingOf(T, 4), { logDone: 'off', logRepeat: 'off', marks: {} });
  assert.deepEqual(loggingOf(T, 5), { logDone: 'note', logRepeat: 'off', marks: { WAIT: { enter: 'note', leave: 'time' } } });
  assert.equal(loggingOf('* TODO A\n', 0), null);
  assert.doesNotMatch(changeTodoState(T, 0, 1, ctx()).text, /CLOSED/);
  assert.match(changeTodoState('* TODO A\n', 0, 1, ctx()).text, /CLOSED/);
});

test('a date that is set goes first on the planning line; a delay replaces the stamp where it stands', () => {
  const T = '* A\nDEADLINE: <2026-12-20 Sun +1w> SCHEDULED: <2026-12-18 Fri>\n';
  assert.equal(setPlanning(T, 0, 'SCHEDULED', '<2026-12-19 Sat>').text, '* A\nSCHEDULED: <2026-12-19 Sat> DEADLINE: <2026-12-20 Sun +1w>\n');
  assert.equal(replacePlanning(T, 0, 'SCHEDULED', '<2026-12-18 Fri -2d>').text, '* A\nDEADLINE: <2026-12-20 Sun +1w> SCHEDULED: <2026-12-18 Fri -2d>\n');
});

test('tags after a link are lined up by the text shown for the link', () => {
  const t = setTags('* [[*Inner][a link]] x\n', 0, ['new'], -77).text.split('\n')[0];
  assert.equal(t.length, 77 + 12);
});

test('C-c | in a row makes one table of the fields before the cursor and the new rows', () => {
  assert.equal(createTable('| ab | 2 |\n', 0, 2, 2, 5).text, '| ab |   |\n|----+---|\n|    |   |\n|    |   |\n|  2 |   |\n');
  assert.equal(createTable('abc', 0, 2, 2, 3).text, 'abc\n|---+---|\n|   |   |\n|   |   |\n');
});

test('RET at the start of an indented item leaves its indentation, so it does not become a heading', () => {
  assert.equal(returnAtPoint('text\n\n   * item\n', 6).text, 'text\n\n\n   * item\n');
});

test('C-M-u and C-M-d with a negative number go the other way', () => {
  assert.equal(backwardUpList('(a b) c', 2, -1).pos, 5);
  assert.equal(downList('(a b) c', 7, -1).pos, 4);
  assert.deepEqual(downList('(a (b)) c', 0, 3), { error: 'At bottom level', pos: 4 });
});

test('a line starting with a star in a block is a heading, as in Emacs', () => {
  const heads = analyze('* A\n#+begin_example\n* b\n#+end_example\n').heads;
  assert.deepEqual(heads.map((h) => h.line), [0, 2]);
});

test('C-c \' takes the protecting commas away and puts them back; code runs and tangles without them', () => {
  const T = '#+begin_src org\n  ,* Head\n  ,#+title: x\n  ,,* two\n  text\n#+end_src\n';
  assert.equal(editInfo(T, 1).code, '* Head\n#+title: x\n,* two\ntext\n');
  assert.equal(writeBack(T, 0, editInfo(T, 1).code), T);
  assert.equal(blocks('#+begin_src org\n* Head\n#+end_src\n').length, 0);
});

test('C-c C-x A keeps the entry as it was for the kill ring, and says where the archive is', () => {
  const r = archiveToSibling('* A\n** Task\n*** Leaf :a:\n* B\n', 1, { now: NOW });
  assert.equal(r.killed, '** Task\n*** Leaf :a:\n');
  assert.match(r.text.split('\n')[r.archive], /^\*\* Archive .*:ARCHIVE:$/);
});

test('C-c * on an item: a box becomes the state, a counter goes, and a comment stays a comment', () => {
  assert.equal(toggleHeading('- [ ] a\n', 0, 3).text, '* TODO a\n');
  assert.equal(toggleHeading('- [X] a\n', 0, 3).text, '* DONE a\n');
  assert.equal(toggleHeading('3. [@5] a\n', 0, 3).text, '* a\n');
  assert.equal(toggleHeading('# a\n', 0, 1).text, '# a\n');
});
