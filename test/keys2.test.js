// The whitespace, line, sexp, sentence, element and fill keys, against what Emacs 30.1 with Org 9.7.11 did for the same text, point and prefix argument
// (test/fixtures/emacs-keys2.json, from the conformance run 0.1.132).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from '../core/spacekeys.js';
import * as X from '../core/sexpkeys.js';
import * as M from '../core/motionkeys.js';
import { fillParagraph } from '../core/fill.js';
import { killLines, killWord, openLine, transposeChars } from '../core/wordedit.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-keys2.json', import.meta.url)));
const MAP = {
  'M-m': S.backToIndentation, 'M-^': S.deleteIndentation, 'M-\\': S.deleteHorizontalSpace, 'M-SPC': S.justOneSpace, 'C-x C-o': S.deleteBlankLines, 'C-x C-t': S.transposeLines,
  'C-j': (t, p) => S.newlineAtPoint(t, p), 'C-d': (t, p, n) => S.deleteForward(t, p, n), DEL: (t, p, n) => S.deleteForward(t, p, n === undefined ? -1 : -n),
  'C-M-f': X.forwardSexp, 'C-M-b': X.backwardSexp, 'C-M-k': X.killSexp, 'C-M-@': X.markSexp, 'C-M-SPC': X.markSexp, 'C-M-n': X.forwardList, 'C-M-p': X.backwardList,
  'C-M-d': X.downList, 'C-M-u': X.backwardUpList, 'C-M-t': X.transposeElement, 'M-a': M.backwardSentence, 'M-e': M.forwardSentence, 'M-{': M.backwardElement, 'M-}': M.forwardElement,
  'M-q': (t, p) => fillParagraph(t, p, { column: 70 }),
  'C-k': (t, p, n) => killLines(t, p, n ?? null), 'C-o': (t, p, n) => openLine(t, p, n ?? 1), 'C-t': (t, p, n) => transposeChars(t, p, n ?? null), 'M-d': (t, p, n) => killWord(t, p, n ?? 1),
};

for (const c of fx) {
  if (c.id === 'mq-arg') continue; // justification adds its extra spaces at random places, in Emacs too
  test(`${c.key} ${c.q} (${c.id})`, () => {
    const f = c.id.startsWith('mq20') ? (t, p) => fillParagraph(t, p, { column: 20 }) : MAP[c.key];
    const prefix = c.prefix === null || c.prefix === 'nil' ? undefined : Number(c.prefix);
    const r = f(c.input, c.point, prefix);
    if (c.err) { assert.equal(r.error, c.err); assert.equal(r.pos, c.expPoint); return; }
    assert.equal(r.error, undefined);
    assert.equal(r.text, c.text);
    assert.equal(r.pos, c.expPoint);
    if (c.expMark !== null) assert.equal(r.mark, c.expMark);
    if (c.kill !== null) assert.equal(r.killed, c.kill);
  });
}

test('M-q with a prefix argument pads every line but the last to the fill column, with the words kept', () => {
  const text = 'First sentence here.  Second sentence is longer than the first one.  Third.\nA wrapped line follows it.\n';
  const r = fillParagraph(text, 5, { column: 70, justify: true });
  const lines = r.text.trimEnd().split('\n');
  assert.ok(lines.length >= 2);
  for (const l of lines.slice(0, -1)) assert.equal(l.length, 70);
  assert.equal(r.text.replace(/\s+/g, ' '), text.replace(/\s+/g, ' ').replace('one. Third.', 'one. Third.'));
});

test('M-z cuts through the next occurrence of the character and fails when there is none', () => {
  assert.deepEqual(S.zapToChar('alpha beta', 0, 'b'), { text: 'eta', pos: 0, killed: 'alpha b', before: false });
  assert.equal(S.zapToChar('alpha beta', 0, 'z').error, 'Search failed: "z"');
  assert.deepEqual(S.zapToChar('alpha beta', 8, 'h', -1), { text: 'alpta', pos: 3, killed: 'ha be', before: true });
});
