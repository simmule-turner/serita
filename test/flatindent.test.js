// Lists deep enough for their indentation to hold tabs, as Emacs writes eight columns or more (conformance 0.1.213 and 0.1.269).
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, startupOdd } from '../core/outline.js';
import { indentItem, toggleCheckbox } from '../core/outline-edit.js';
import { insertItem, repair, ctrlCMinus } from '../core/lists.js';
import { exportHtml } from '../core/export-html.js';

const DEEP = '- a\n  - b\n    - c\n      - d\n\t- e\n\t  text\n\t- f\n';
test('an item behind a tab belongs to the item its column is under', () => {
  assert.deepEqual(analyze(DEEP).items.map((i) => [i.indent, i.parent?.line]), [[0, undefined], [2, 0], [4, 1], [6, 2], [8, 3], [8, 3]]);
});
test('the list commands keep the column and the tabs', () => {
  assert.equal(repair(DEEP, 4).text, DEEP);
  assert.equal(indentItem(DEEP, 6, 1, false).text, DEEP.replace('\t- f', '\t  - f'));
  assert.equal(indentItem(DEEP, 6, -1, false).text, DEEP.replace('\t- f', '      - f'));
  const r = insertItem(DEEP, 6, 4);
  assert.deepEqual([r.text, r.line, r.col], [DEEP + '\t- \n', 7, 3]);
  assert.equal(ctrlCMinus(DEEP, 4, 3).text, DEEP.replace('\t- e', '\t+ e').replace('\t- f', '\t+ f'));
});
test('a box behind a tab ticks the one above it', () => {
  assert.equal(toggleCheckbox('- a\n  - b\n    - c\n      - [ ] d\n\t- [ ] e\n', 4).text, '- a\n  - b\n    - c\n      - [X] d\n\t- [X] e\n');
});
test('a tab that is not indentation of a list stays as it is', () => {
  const t = '\tcode\n- a\n- b\n';
  assert.equal(indentItem(t, 2, 1, false).text, '\tcode\n- a\n  - b\n');
});
test('export nests items behind a tab', () => {
  const x = exportHtml(DEEP, {}); const s = typeof x === 'string' ? x : x.html;
  assert.equal(s.match(/<ul/g).length, 5);
});
test('#+STARTUP: odd and oddeven, the last one wins', () => {
  assert.equal(startupOdd('* a\n'), null);
  assert.equal(startupOdd('#+STARTUP: odd\n'), true);
  assert.equal(startupOdd('#+STARTUP: odd\n#+STARTUP: oddeven\n'), false);
});
