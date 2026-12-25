// Captures as Emacs 30.1 files them (conformance 0.1.259): every kind of target and type, over six documents of ours.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expand, parseTemplates, place } from '../core/capture.js';

const { docs, cases } = JSON.parse(readFileSync(new URL('./fixtures/capture-259.json', import.meta.url), 'utf8'));
for (const c of cases) {
  test(`${c.id} ${c.tpl} at ${c.doc} ${c.line}:${c.col}`, () => {
    const now = new Date((c.now - 5 * 3600) * 1000);
    const [tpl] = parseTemplates(`(setq org-capture-templates ${c.tpl.replace(/^\(quote (.*)\)$/s, "'$1")})`);
    const e = expand(tpl.template, { answers: [], now });
    const text = docs[c.doc];
    const pos = text.split('\n').slice(0, c.line - 1).reduce((n, l) => n + l.length + 1, 0) + c.col;
    assert.equal(place(text, tpl, `${e.text.slice(0, e.caret)}x${e.text.slice(e.caret)}`, { date: now, pos }).text, c.text);
  });
}

test('templates that name what runs, an ID or a function', () => {
  const of = (t) => parseTemplates(`(setq org-capture-templates '(("k" "K" entry ${t} "* %?")))`)[0];
  assert.equal(place('* A\n** B\n* C\n', of('(clock)'), '* x', { line: 1 }).text, '* A\n** B\n*** x\n* C\n');
  assert.equal(place('* A\n* C\n', of('(id "i")'), '* x', { line: 0 }).text, '* A\n** x\n* C\n');
  assert.equal(place('t\n* C\n', of('(function f)'), '* x', { line: -1 }).text, 't\n* C\n* x\n');
  assert.throws(() => of('(id)'), /id needs an ID/);
  assert.throws(() => of('(function)'), /function needs a function/);
});
