// The numbers the Document view shows are those a repaired list has: each list of each text is repaired, and the bullets compared.
import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../core/outline.js';
import { orderedBullets, repair, info } from '../core/lists.js';

const shown = (t) => { const a = analyze(t); return orderedBullets(a.nodes, a.items); };
const TEXTS = {
  'all 1.': '1. a\n1. b\n1. c\n',
  'wrong numbers': '3. a\n7. b\n1. c\n',
  'a counter': '1. [@5] a\n1. b\n1. [@9] c\n1. d\n',
  'parentheses': '1) a\n1) b\n',
  'one blank line between': '1. a\n\n1. b\n\n1. c\n',
  'two blank lines: another list': '1. a\n1. b\n\n\n1. c\n1. d\n',
  'text between: another list': '1. a\n1. b\ntext\n3. c\n4. d\n',
  'lists in items': '1. a\n   1. x\n   1. y\n1. b\n   text\n   1. z\n   1. w\n1. c\n',
  'numbers under bullets': '- a\n  1. x\n  1. y\n- b\n  1. z\n',
  'a dash in an ordered list': '1. a\n- b\n1. c\n',
  'past ten': `${'1. x\n'.repeat(12)}`,
  'boxes': '1. [ ] a\n1. [X] b\n',
  'in entries': '* A\n1. a\n1. b\n* B\n1. c\n1. d\n',
};
for (const [name, t] of Object.entries(TEXTS)) {
  test(`numbers shown: ${name}`, () => {
    let fixed = t;
    for (const it of analyze(t).items.filter((x) => !x.parent)) fixed = repair(fixed, it.line).text;
    const lines = fixed.split('\n');
    const numbers = shown(t);
    for (const it of analyze(t).items) { const b = info(lines[it.line]).bullet; assert.equal(numbers.get(it.line) ?? null, /\d/.test(b) ? b : null, `line ${it.line + 1}`); }
  });
}
test('numbers shown: a list of bullets has none, and an item with a number in it keeps the one it has', () => {
  assert.equal(shown('- a\n- b\n').size, 0);
  assert.equal(shown('- a\n1. b\n').size, 0);
});
