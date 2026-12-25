// What conformance 0.1.256 showed (org-special-ctrl-a/e, RET between blanks), C-t with 0, and diary-lunar-phases.
import test from 'node:test';
import assert from 'node:assert/strict';
import { innerEdge, pickEdge, specialEdges } from '../core/lineedge.js';
import { newlineTrimmed } from '../core/plaintext.js';
import { swapCharsAt } from '../core/wordedit.js';
import { readForms } from '../core/lisp-read.js';
import { defineFunctions, ev, now } from '../core/diary.js';
import { phaseOn } from '../core/moon.js';

test('org-special-ctrl-a/e: where the text of a line starts and ends', () => {
  assert.equal(innerEdge('* TODO [#A] Head one :tag:', 'a', ['TODO', 'DONE']), 12);
  assert.equal(innerEdge('* TODO [#A] Head one :tag:', 'e', []), 20);
  assert.equal(innerEdge('  - [ ] item', 'a', []), 8);
  assert.equal(innerEdge('* bold* text', 'e', []), null);
  assert.equal(innerEdge('plain', 'a', []), null);
  assert.deepEqual(specialEdges('(reversed . t)'), { a: 'reversed', e: 't' });
  assert.deepEqual(specialEdges('t'), { a: 't', e: 't' });
  assert.deepEqual(specialEdges('nil'), { a: null, e: null });
  assert.equal(pickEdge('a', 't', 15, 0, 12, false), 12);
  assert.equal(pickEdge('a', 't', 12, 0, 12, true), 0);
  assert.equal(pickEdge('a', 'reversed', 15, 0, 12, false), 0);
  assert.equal(pickEdge('a', 'reversed', 0, 0, 12, true), 12);
  assert.equal(pickEdge('e', 't', 15, 26, 20, false), 20);
  assert.equal(pickEdge('e', 't', 20, 26, 20, true), 26);
});

test('RET between blanks takes them away, and C-t with 0 swaps point and mark', () => {
  assert.deepEqual(newlineTrimmed('alpha  Beta', 6), { text: 'alpha\nBeta', pos: 6 });
  assert.deepEqual(swapCharsAt('abcdef', 4, 1), { text: 'aecdbf', pos: 4 });
  assert.ok(swapCharsAt('abc', 3, 0).error);
});

test('diary-lunar-phases gives the phase of a day with its eclipse, also inside a condition', () => {
  // the day is the one of the device's clock, so it is found from the instant
  const t = new Date(Date.UTC(2027, 1, 6, 15, 56));
  const [y, m, d] = [t.getFullYear(), t.getMonth() + 1, t.getDate()];
  assert.match(phaseOn({ y, m, d }), /^New Moon \d+:\d\d[ap]m \(.*\) \*\* Solar Eclipse \*\*$/);
  assert.equal(phaseOn({ y, m, d: d + 2 }), null);
  const was = now.date;
  defineFunctions('(defun today-p () (equal date (calendar-current-date)))');
  const form = readForms('(when (today-p) (diary-lunar-phases))')[0];
  try {
    now.date = () => t;
    assert.match(ev(form, [m, d, y]), /^New Moon/);
    now.date = () => new Date(2027, 0, 1);
    assert.equal(ev(form, [m, d, y]), null);
  } finally { now.date = was; }
});
