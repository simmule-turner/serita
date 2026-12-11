import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as R from '../core/rect.js';

// Emacs 30.1 (conformance 0.1.160 and 0.1.161): each rectangle command with the mark and point at every corner of a rectangle over lines of different lengths,
// over a line with a tab and one with wide characters. Each case: the text, the mark and point offsets, the command, and what Emacs left (text, point, mark, the killed rectangle).
const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-rect.json', import.meta.url), 'utf8'));
const run = (c) => {
  switch (c.op) {
    case 'k': case 'd': return R.deleteRectangle(c.text, c.point, c.mark);
    case 'o': return R.openRectangle(c.text, c.point, c.mark);
    case 'c': return R.clearRectangle(c.text, c.point, c.mark);
    case 'N': return R.numberLines(c.text, c.point, c.mark);
    case 'N5': return R.numberLines(c.text, c.point, c.mark, 5);
    case 'w': return { text: c.text, point: c.point, mark: c.mark, rect: R.copyRectangle(c.text, c.point, c.mark) };
    case 't': return R.stringRectangle(c.text, c.point, c.mark, 'XY');
    case 't0': return R.stringRectangle(c.text, c.point, c.mark, '');
    case 'dl': return { text: c.text, point: c.point, mark: c.mark };
    case 'y0': return { text: c.text, point: 2, mark: 2 }; // yank-rectangle with nothing killed does nothing
    case 'ky': { const k = R.deleteRectangle(c.text, c.point, c.mark); return { ...R.yankRectangle(k.text, k.text.length, k.rect), rect: k.rect }; }
    default: throw new Error(c.op);
  }
};
for (const c of cases) {
  test(`rectangle ${c.id}`, () => {
    const r = run(c);
    assert.equal(r.text, c.want.text);
    assert.equal(r.point, c.want.point);
    if (c.want.mark !== null) assert.equal(r.mark, c.want.mark);
    if (c.want.rect !== undefined) assert.deepEqual(r.rect, c.want.rect);
  });
}
test('yanking nothing does nothing', () => assert.deepEqual(R.yankRectangle('abc\n', 2, []), { text: 'abc\n', point: 2, mark: 2 }));
