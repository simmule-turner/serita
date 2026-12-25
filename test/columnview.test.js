// The interactive column view: the table of the entries, the allowed values and their stepping, and the cell setting. Allowed values step as in
// Emacs 30.1 (conformance 0.1.224); the rest follows the Org manual.
import test from 'node:test';
import assert from 'node:assert/strict';
import { columnTable, allowedValues, stepValue, setCell, editable } from '../core/columnview.js';
import { TEXT_KEYS } from '../app/ui/keys.js';

const DOC = '#+COLUMNS: %25ITEM %TODO %Effort{:}\n#+PROPERTY: Cost_ALL 1 2 "a b"\n* TODO A\n:PROPERTIES:\n:Effort_ALL: 0:30 1:00 2:00\n:END:\n** B\n:PROPERTIES:\n:Effort: 1:00\n:END:\n** C :x:\n:PROPERTIES:\n:Effort: 0:30\n:END:\n* Other\n';
const ctx = { fileName: 'x.org' };

test('C-c C-x C-c is org-columns', () => assert.equal(TEXT_KEYS['C-c C-x C-c'], 'columns'));

test('the table has a row for each entry and the sums of the entries below', () => {
  const t = columnTable(DOC, ctx, 0);
  assert.deepEqual(t.cols.map((c) => c.property), ['ITEM', 'TODO', 'Effort']);
  assert.deepEqual(t.rows.map((r) => [r.line, r.level, ...r.values]), [[2, 1, 'A', 'TODO', '1:30'], [6, 2, 'B', '', '1:00'], [10, 2, 'C', '', '0:30'], [14, 1, 'Other', '', '']]);
  assert.deepEqual(t.rows[0].summed, [false, false, true]);
});

test('a COLUMNS property on an entry limits the table to it', () => {
  const doc = '* A\n* B\n:PROPERTIES:\n:COLUMNS: %ITEM %X\n:X: 1\n:END:\n** C\n:PROPERTIES:\n:X: 2\n:END:\n';
  const t = columnTable(doc, ctx, 8);
  assert.deepEqual(t.rows.map((r) => r.values), [['B', '1'], ['C', '2']]);
  assert.equal(t.scope, 1);
});

test('allowed values come from the entry, the entries above it, or a #+PROPERTY line', () => {
  assert.deepEqual(allowedValues(DOC, 6, 'Effort'), ['0:30', '1:00', '2:00']);
  assert.deepEqual(allowedValues(DOC, 14, 'Effort'), []);
  assert.deepEqual(allowedValues(DOC, 14, 'Cost'), ['1', '2', 'a b']);
  assert.deepEqual(allowedValues(DOC, 2, 'TODO'), ['TODO', 'DONE', '']);
  assert.deepEqual(allowedValues(DOC, 2, 'ITEM'), []);
});

test('stepping wraps round; a value that is not allowed goes to the first for next and the last for previous', () => {
  const v = ['a', 'b', 'c'];
  assert.equal(stepValue(v, 'a', 1), 'b');
  assert.equal(stepValue(v, 'c', 1), 'a');
  assert.equal(stepValue(v, 'a', -1), 'c');
  assert.equal(stepValue(v, 'zz', 1), 'a');
  assert.equal(stepValue(v, '', -1), 'c');
  assert.equal(stepValue([], 'a', 1), null);
});

test('a cell is set in the heading or the property', () => {
  assert.match(setCell(DOC, 2, 'TODO', 'DONE'), /^\* DONE A$/m);
  assert.match(setCell(DOC, 2, 'TODO', ''), /^\* A$/m);
  assert.match(setCell(DOC, 6, 'ITEM', 'Beta'), /^\*\* Beta$/m);
  assert.match(setCell(DOC, 10, 'TAGS', ':y:z:'), /^\*\* C +:y:z:$/m);
  assert.match(setCell(DOC, 2, 'PRIORITY', 'A'), /^\* TODO \[#A\] A$/m);
  assert.match(setCell(DOC, 6, 'Effort', '2:00'), /^:Effort: +2:00$/m);
  assert.throws(() => setCell(DOC, 2, 'TODO', 'NOPE'), /not a TODO keyword/);
  assert.throws(() => setCell(DOC, 2, 'CLOCKSUM', '1'), /Cannot edit/);
  assert.equal(editable('Effort'), true);
  assert.equal(editable('DEADLINE'), false);
});
