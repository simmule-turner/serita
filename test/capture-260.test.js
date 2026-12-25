// Captures as Emacs 30.1 files them (conformance 0.1.260): blank lines, :prepend, tables and lists of the target, regexp targets, lambdas and date trees. Captures that change
// a counter Emacs gets wrong are not here: a heading with TODO headings and no boxes keeps the right count.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTemplates, place } from '../core/capture.js';
import { openClock } from '../core/clock.js';

const { docs, cases } = JSON.parse(readFileSync(new URL('./fixtures/capture-260.json', import.meta.url), 'utf8'));
for (const c of cases) {
  test(`${c.id} ${c.form.slice(38, 120)} at ${c.doc} ${c.line}:${c.col}`, () => {
    const now = new Date((c.now - 5 * 3600) * 1000);
    const [tpl] = parseTemplates(c.form);
    const text = docs[c.doc];
    const pos = text.split('\n').slice(0, c.line - 1).reduce((n, l) => n + l.length + 1, 0) + c.col;
    assert.equal(place(text, tpl, c.typed, { date: now, pos, line: c.head }).text, c.text);
  });
}

const one = (type, target, opts = '') => parseTemplates(`(setq org-capture-templates '(("k" "K" ${type} ${target} "x"${opts})))`)[0];
test('a capture keeps the right counter above TODO headings', () => {
  const doc = '* P [0/1]\n** TODO a\n** DONE b\n';
  assert.match(place(doc, one('item', '(file+headline "f" "P")'), 'x').text, /^\* P \[1\/2\]\n/);
  assert.match(place(doc, parseTemplates('(setq org-capture-templates \'(("k" "K" entry (file+headline "f" "P") "* TODO c" :prepend t)))')[0], '* TODO c').text, /^\* P \[1\/3\]\n\*\* TODO c\n/);
});

test('an item that joins one list leaves the numbers of the others alone', () => {
  const doc = '* A\n- one\n* B\n1. x\n2. y\n';
  assert.equal(place(doc, one('item', '(file+headline "f" "A")', ' :prepend t'), 'n').text, '* A\n- n\n- one\n* B\n1. x\n2. y\n');
});

test('a running clock belongs to the heading right above it', () => {
  assert.deepEqual((({ headLine, title }) => ({ headLine, title }))(openClock('* A\n** B\nCLOCK: [2026-12-25 Fri 11:48]\n')), { headLine: 1, title: 'B' });
});
