// TAB on a heading or a list item with nothing in it yet (conformance 0.1.269; the recorded cases run in test/browser/matrix.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { cycleEmptyHeading, cycleEmptyItem } from '../core/outline-edit.js';

test('an empty heading goes under the one above, then up to the top, then back', () => {
  let t = '* A\n** B\n** \n'; const seen = [];
  for (let i = 0; i < 4; i++) { t = cycleEmptyHeading(t, 2, t.split('\n')[2].length).text; seen.push(t.split('\n')[2]); }
  assert.deepEqual(seen, ['*** ', '* ', '** ', '*** ']);
});
test('a heading with text, a priority or the cursor on its stars is not one', () => {
  assert.equal(cycleEmptyHeading('* A\n** B\n', 1, 4), null);
  assert.equal(cycleEmptyHeading('* A\n** [#A] \n', 1, 8), null);
  assert.equal(cycleEmptyHeading('* A\n** \n', 1, 0), null);
});
test('an empty item goes deeper, then out from where it began, then back', () => {
  let t = '- a\n  - b\n    - c\n    - \n'; const seen = []; let first = null;
  for (let i = 0; i < 4; i++) { const r = cycleEmptyItem(t, 3, first); first ??= '    - '; t = r.text; seen.push(t.split('\n')[3]); }
  assert.deepEqual(seen, ['      - ', '  - ', '- ', '    - ']);
});
test('an item with text or sub-items is not one, and the only item cannot move', () => {
  assert.equal(cycleEmptyItem('- a\n- b\n', 1), null);
  assert.equal(cycleEmptyItem('- a\n- \n  - c\n', 1), null);
  assert.throws(() => cycleEmptyItem('- \n', 0), /Cannot move item/);
});
