// What the matrix of conformance 0.1.257 showed: clones, mixed lists, M-RET, C-c -, whole lines, M-z, C-#, rectangles, blocks that fold, god-mode punctuation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cloneSubtree } from '../core/clone.js';
import { insertHeading, toggleCheckbox } from '../core/outline-edit.js';
import { ctrlCMinus, insertItem } from '../core/lists.js';
import { killWholeLines } from '../core/lines.js';
import { zapToChar } from '../core/spacekeys.js';
import { rotateMark } from '../core/tblcmd.js';
import { splitField } from '../core/table.js';
import { deleteRectangle, openRectangle } from '../core/rect.js';
import { analyze, cycle, startupFolds } from '../core/outline.js';
import { visibleHeading } from '../core/headmotion.js';
import { structureTemplate } from '../core/headmotion.js';
import { tabLine } from '../core/indentline.js';
import { createGod } from '../core/godmode.js';

test('a clone gets a new ID and the original keeps its own', () => {
  let n = 0;
  const r = cloneSubtree('* A\n:PROPERTIES:\n:ID: x1\n:END:\n', 0, 2, null, { newId: () => `new${++n}` }).text;
  assert.deepEqual([...r.matchAll(/:ID: +(\S+)/g)].map((m) => m[1]), ['x1', 'new1', 'new2']);
});

test('checking a box leaves the bullets of a mixed list alone', () => {
  assert.equal(toggleCheckbox('- [ ] one\n1. two\n', 0, { fix: 'numbers', lenient: true }).text, '- [X] one\n1. two\n');
});

test('M-RET splits a line where the cursor is, blanks and all', () => {
  assert.equal(insertHeading('Body of one\n', 0, 8).text, 'Body of \n* one\n');
  const r = insertHeading('* Head one\n', 0, 6);
  assert.deepEqual([r.text, r.col], ['* Head\n*  one\n', 6]);
  assert.equal(insertHeading('  indented\n', 0, 2).text, '* indented\n');
  assert.equal(insertItem('- a\n- b\n\nafter\n', 2, 0).text, '- a\n- b\n- \n\nafter\n');
});

test('C-c - makes a heading an item with a box, and keeps its tags', () => {
  assert.deepEqual(ctrlCMinus('* TODO Head :tag:\nbody\n', 0, 9), { text: '- [ ] Head :tag:\nbody\n', line: 0, col: 8 });
  assert.equal(ctrlCMinus('** DONE Sub\n', 0, 0).text, '- [X] Sub\n');
  assert.equal(ctrlCMinus('* Plain\n', 0, 0).text, '- Plain\n');
  assert.equal(ctrlCMinus('- a\n  more\n', 1, 3).error, 'Not at an item');
});

test('C-S-DEL and C-c C-p with a number', () => {
  const t = 'a\nb\nc\nd\n';
  assert.deepEqual(killWholeLines(t, 2, 2), { text: 'a\nd\n', killed: 'b\nc\n', pos: 2 });
  assert.deepEqual(killWholeLines(t, 2, 0), { text: 'a\n\nc\nd\n', killed: 'b', pos: 2 });
  assert.deepEqual(killWholeLines(t, 4, -2), { text: 'a\nd\n', killed: '\nb\nc', pos: 1 });
  const { heads } = analyze('x\n* A\n** B\n* C\n');
  assert.deepEqual(visibleHeading(heads, new Set(), 3, -1, 2), { line: 1 });
  assert.deepEqual(visibleHeading(heads, new Set(), 3, -1, 9), { edge: 'start' });
  assert.deepEqual(visibleHeading(heads, new Set(), 1, -1, -1), { line: 2 });
  assert.deepEqual(visibleHeading(heads, new Set(), 2, -1, 0), { line: 2 });
});

test('M-z: a small letter finds its capital, a capital only itself', () => {
  assert.equal(zapToChar('one THE', 0, 't').killed, 'one T');
  assert.equal(zapToChar('one the THE', 0, 'T').killed, 'one the T');
});

test('C-# moves the columns of the formulas and stays in the field; M-RET outside the fields changes nothing', () => {
  const r = rotateMark('| a | b |\n#+TBLFM: $2=$1+1\n', 0, 6);
  assert.deepEqual([r.text, r.col], ['| # | a | b |\n#+TBLFM: $3=$2+1\n', 10]);
  assert.equal(splitField('| a |\n', 0, 0).error, 'Not in table data field');
});

test('rectangles: the columns of a link are those on the screen, and a tab is cut where the column falls', () => {
  assert.equal(deleteRectangle('----\n[[x:y][link]]\n', 0, 14).text, '--\n[[x:y][nk]]\n');
  assert.equal(deleteRectangle('abc\n\tx\n', 1, 5).text, 'a\n x\n');
  assert.equal(openRectangle('a\nbcd\n', 2, 4, true).text, 'a\n  bcd\n');
});

test('blocks and results fold, and a file does not open with them folded', () => {
  const t = '#+begin_src x\na\n#+end_src\n\n#+RESULTS:\n: 1\n: 2\n\nend\n';
  const a = analyze(t);
  assert.deepEqual(a.blocks.map((b) => [b.line, b.end]), [[0, 3], [4, 7]]);
  assert.deepEqual(startupFolds(t), {});
  assert.deepEqual(cycle(a.foldables, {}, 0).folds, { 0: 'all' });
});

test('TAB on a blank line goes under the text above; a block template goes above an indented line', () => {
  assert.deepEqual(tabLine('  para\n\n', 1), { indent: 2 });
  assert.deepEqual(tabLine('2. item\n\nafter\n', 1), { indent: 3 });
  assert.equal(structureTemplate('  text\n', 'src', { at: 2 }).text, '  #+begin_src \n  #+end_src\n  text\n');
});

test('god-mode: after a prefix SPC picks the control form of a mark when both are bound', () => {
  const accepts = (c) => [',', 'C-,', '.'].includes(c);
  const g = createGod(); g.set(true);
  assert.equal(g.key(',', { pending: true, accepts }).chord, ',');
  g.key(' ', { pending: true, accepts });
  assert.equal(g.key(',', { pending: true, accepts }).chord, 'C-,');
  assert.equal(g.key('.', { pending: true, accepts }).chord, '.');
});
