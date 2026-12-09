import test from 'node:test';
import assert from 'node:assert/strict';
import { emphasisByLine } from '../core/emphasis.js';
import { analyze } from '../core/outline.js';

const of = (t) => emphasisByLine(analyze(t).nodes);

test('emphasis inside table cells is read per cell', () => {
  const m = of('| a | *b* x | /i *n* j/ |\n|---+---+---|\n| *a | b* | =v= |\n');
  assert.deepEqual(m.get(0).map((e) => e.kind), ['bold', 'italic', 'bold']);
  assert.deepEqual(m.get(2).map((e) => e.kind), ['verbatim']); // *a | b* spans cells: no pair
  assert.equal(m.has(1), false);
});
