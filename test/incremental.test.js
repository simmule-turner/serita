// Reading an edited text again from the earlier result must give exactly what reading it from scratch gives.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNodes, parse } from '../core/parse.js';
import { createDocument, edit, undo, text } from '../core/document.js';

const pieces = ['* TODO Head :t:', '** DONE Sub', 'plain text', '- item', '  - nested', '#+begin_src js', '#+end_src', '#+BEGIN_QUOTE', '#+end_quote', ':PROPERTIES:', ':END:', '', '| a | b |', 'SCHEDULED: <2026-12-03 Thu>', '#+TODO: TODO WAIT | DONE', '* WAIT Waiting', '#+title: x'];
const rng = (seed) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const shape = (r) => ({ lines: r.lines, nodes: r.nodes });

test('an edited text read from the earlier result equals reading it from scratch', () => {
  const next = rng(7);
  for (let round = 0; round < 40; round++) {
    let lines = Array.from({ length: 6 + Math.floor(next() * 14) }, () => pieces[Math.floor(next() * pieces.length)]);
    let prev = parseNodes(lines.join('\n'));
    for (let step = 0; step < 30; step++) {
      const at = Math.floor(next() * (lines.length + 1));
      const cut = Math.floor(next() * 3);
      const put = Array.from({ length: Math.floor(next() * 3) }, () => (next() < 0.3 ? lines[Math.floor(next() * lines.length)] ?? 'x' : pieces[Math.floor(next() * pieces.length)]));
      lines = [...lines.slice(0, at), ...put, ...lines.slice(at + cut)];
      const t = lines.join('\n');
      const fresh = parseNodes(t);
      const incr = parseNodes(t, {}, prev);
      assert.deepEqual(shape(incr), shape(fresh), `round ${round} step ${step}`);
      prev = incr;
    }
  }
});

test('a change inside a block stays block text; a heading in it ends it; a changed block marker is read again', () => {
  const a = parseNodes('#+begin_src js\nnot a heading\n#+end_src\n');
  const b = parseNodes('#+begin_src js\nstill not\n#+end_src\n', {}, a);
  assert.deepEqual(b.nodes.map((n) => n.type), ['block-begin', 'block-line', 'block-end']);
  const c = parseNodes('#+begin_src js\n* a heading\n#+end_src\n', {}, b);
  assert.deepEqual(c.nodes.map((n) => n.type), ['text', 'headline', 'text']);
});

test('new TODO words are read again for every headline', () => {
  const a = parseNodes('* WAIT one\n* TODO two\n');
  assert.equal(a.nodes[0].todo, null);
  const b = parseNodes('#+TODO: WAIT | DONE\n* WAIT one\n* TODO two\n', { todo: { open: ['WAIT'], done: ['DONE'] } }, a);
  assert.equal(b.nodes[1].todo, 'WAIT');
  assert.equal(b.nodes[2].todo, null);
});

test('the tree of a document is read when asked for, and it serializes to the text', () => {
  let d = createDocument('* A\nbody\n');
  d = edit(d, [{ from: 0, to: 0, insert: '* ' }]);
  d = undo(d);
  assert.equal(text(d), d.text);
  assert.equal(parse(d.text).root.children[0].type, 'headline');
});
