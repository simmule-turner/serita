// The keys that move point, mark, swap and break lines, against what Emacs 30.1 (Org 9.7.11) did with them at every place of nine small documents
// (conformance 0.1.258 and 0.1.259): 6,800 cases, each [command, document, point, number, point after, text after or null, mark].
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { backwardElement, backwardSentence, forwardElement, forwardSentence } from '../core/motionkeys.js';
import { backwardSexp, backwardUpList, downList, forwardSexp } from '../core/sexpkeys.js';
import { orgBeginningOfDefun, orgEndOfDefun, orgMarkDefun } from '../core/defun.js';
import { dragElement, elementAt, transposeElement } from '../core/elements.js';
import { deleteIndentation, returnAtPoint } from '../core/spacekeys.js';
import { fillParagraph } from '../core/fill.js';
import { toggleHeading } from '../core/lists.js';
import { transposeWords } from '../core/wordedit.js';

const marked = (r) => (r.error ? r : { pos: r.begin, mark: r.end });
const KEYS = {
  sentence: forwardSentence, 'back-sentence': backwardSentence, element: forwardElement, 'back-element': backwardElement,
  'mark-element': (t, p) => marked(elementAt(t, p)), 'mark-defun': (t, p, n) => marked(orgMarkDefun(t, p, n)),
  'defun-start': orgBeginningOfDefun, 'defun-end': orgEndOfDefun, 'swap-sexp': transposeElement, 'swap-words': (t, p, n) => transposeWords(t, p, n, { org: true }),
  'move-up': (t, p) => dragElement(t, p, -1), 'move-down': (t, p) => dragElement(t, p, 1), ret: (t, p, n) => returnAtPoint(t, p, { n }),
  join: (t, p, n) => deleteIndentation(t, p, n), fill: (t, p) => fillParagraph(t, p, { column: 70 }), star: (t, p) => { const s = t.lastIndexOf('\n', p - 1) + 1; const r = toggleHeading(t, t.slice(0, s).split('\n').length - 1, p - s); return { text: r.text, pos: r.text.split('\n').slice(0, r.line).reduce((n, l) => n + l.length + 1, 0) + r.col }; },
  'up-list': backwardUpList, 'down-list': downList, sexp: forwardSexp, 'back-sexp': backwardSexp,
};
const fx = JSON.parse(readFileSync(new URL('./fixtures/matrix-core.json', import.meta.url), 'utf8'));

for (const [name, run] of Object.entries(KEYS)) {
  test(`${name} agrees with Emacs`, () => {
    const bad = [];
    let count = 0;
    for (const [cmd, doc, p, n, pos, text, mark] of fx.cases) {
      if (cmd !== name) continue;
      count++;
      const r = run(fx.docs[doc], p, n);
      if ((r.pos ?? p) !== pos || (r.text ?? fx.docs[doc]) !== (text === null ? fx.docs[doc] : fx.texts[text]) || (mark !== undefined && r.mark !== undefined && r.mark !== mark)) bad.push(`${doc} ${p} ${n}: ${r.pos ?? p}, not ${pos}`);
    }
    assert.ok(count > 0);
    assert.deepEqual(bad.slice(0, 10), []);
  });
}
