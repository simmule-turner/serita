// C-/ with a region: only the changes inside it are undone, newest first (conformance 0.1.268, "undo region"; the recorded cases run in test/browser/matrix.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { undoInRegion } from '../core/undoregion.js';
import { followFile } from '../core/agenda-keys.js';

test('only what changed inside the region is undone, the newest first', () => {
  const texts = ['one\ntwo\n', 'one A\ntwo\n', 'one A\ntwo B\n']; // typed on the first line, then on the second
  const r = undoInRegion(texts, 0, 5);
  assert.equal(r.text, 'one\ntwo B\n');
  assert.equal(r.step, 0);
  assert.equal(undoInRegion(texts, 6, 11).text, 'one A\ntwo\n');
});
test('a command that began in the region and changed the text further on gives back only the cursor (conformance 0.1.268 x00851)', () => {
  const texts = ['* a\ntext\n* b\n', '* a\ntext\n* x\n* b\n'];
  assert.deepEqual(undoInRegion(texts, 0, 4, { cursorOf: () => 0 }), { text: texts[1], step: 0, at: 0, edits: [] });
  assert.equal(undoInRegion(texts, 9, 13, { cursorOf: () => 0 }).text, texts[0]); // the change itself is in the region
  assert.equal(undoInRegion(texts, 4, 7, { cursorOf: () => 0 }), null);
});
test('nothing in the region gives null', () => {
  assert.equal(undoInRegion(['one\ntwo\n', 'one A\ntwo\n'], 6, 9), null);
});

const entry = (line, title) => ({ file: 0, line, title, text: `TODO ${title}` });
test('an entry of a kept view stays with its heading when the file is edited', () => {
  const list = [entry(0, 'One'), entry(1, 'Two')];
  assert.equal(followFile(list, '* TODO One\n* TODO Two\n', '* New\nx\n* DONE One\n* TODO Two\n'), true);
  assert.deepEqual(list.map((e) => [e.line, e.text, e.done]), [[2, 'DONE One', true], [3, 'TODO Two', false]]);
});
test('a heading that is gone, or two of the same title that cannot be told apart, say no', () => {
  assert.equal(followFile([entry(0, 'One')], '* TODO One\n* TODO Two\n', '* TODO Two\n'), false);
  assert.equal(followFile([entry(1, 'Same')], '* TODO A\n* TODO Same\n* TODO Same\n* TODO B\n', '* TODO C\n* TODO Same\n* TODO D\n* TODO Same\n* TODO E\n'), false);
});
test('a line put in or cut before one that begins the same way is inside a region that ends there', () => {
  const doc = '* One\ntext\n** Two\nbody\n* Three\n';
  const cut = '* One\ntext\n* Three\n';
  assert.equal(undoInRegion([doc, cut], 0, 11).text, doc); // the region ends where the heading was
  const row = '| a | b |\n| c | d |\n';
  const more = '|   |   |\n| a | b |\n| c | d |\n';
  assert.equal(undoInRegion([row, more], 0, 10).text, row);
  assert.equal(undoInRegion([more, row], 0, 0).text, more);
});
