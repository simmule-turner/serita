// Info files made by other programs. The samples are our own, laid out by the Texinfo manual's description of the Info format.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isInfoText, parseInfoFile, partsOfInfo } from '../core/info-file.js';
import { createReader, parseManual, nodeText } from '../core/info.js';

const S = '\x1f\n';
const ONE = `This is demo.info, made by hand.\n\n${S}File: demo.info,  Node: Top,  Next: Files,  Up: (dir)

Demo Manual
***********

A paragraph that runs
over two lines, see *note Tables and
lists: Tables. for more.

* Menu:

* Files::                   Opening and
                              saving.
* Tables::

More

* The other one: (other)Start.  Another manual.
* Index::
${S}File: demo.info,  Node: Files,  Next: Tables,  Prev: Top,  Up: Top

1 Files
=======

An example:

     one   two

     three

   • first
     goes on
   • second, *Note Deep::

‘-x’
     What it does.
${S}File: demo.info,  Node: Tables,  Next: Index,  Prev: Files,  Up: Top

2 Tables
********

Key        Does
a          one
${S}File: demo.info,  Node: Deep,  Up: Files

Under Files.
${S}File: demo.info,  Node: Index,  Prev: Tables,  Up: Top

Index
*****

\x00\x08[index\x00\x08]
* Menu:

* alpha:                 Files.                (line 5)
* beta:                  Deep.                 (line 1)
${S}Tag Table:
Node: Top\x7f34
Node: Files\x7f400
Ref: saving\x7f500
Node: Tables\x7f700
\x1f
End Tag Table
`;
const plain = (segs) => segs.map((s) => s.text).join('');

test('info file: nodes, header, title, paragraphs and links', () => {
  assert.ok(isInfoText(ONE));
  const m = parseInfoFile(new Map([['demo.info', ONE]]), 'demo.info');
  assert.equal(m.file, 'demo');
  assert.equal(m.title, 'Demo Manual');
  assert.deepEqual(m.order, ['Top', 'Files', 'Tables', 'Deep', 'Index']);
  const [top, files] = m.nodes;
  assert.deepEqual([top.next, top.prev, top.up], ['Files', null, null]);
  assert.deepEqual([files.next, files.prev, files.up, files.level], ['Tables', 'Top', 'Top', 1]);
  assert.equal(m.nodes[3].level, 2);
  assert.equal(plain(top.blocks[0].segs), 'A paragraph that runs over two lines, see Tables and lists. for more.');
  assert.deepEqual(top.blocks[0].segs[1], { t: 'link', text: 'Tables and lists', to: { node: 'Tables' } });
});

test('info file: menu entries, a comment, another manual', () => {
  const [top] = parseInfoFile(new Map([['demo.info', ONE]]), 'demo.info').nodes;
  assert.deepEqual(top.menu, [{ name: 'Files', desc: 'Opening and saving.' }, { name: 'Tables', desc: '' }, { comment: 'More' }, { name: 'Start', file: 'other', label: 'The other one', desc: 'Another manual.' }, { name: 'Index', desc: '' }]);
});

test('info file: examples keep their columns, lists and definitions flow', () => {
  const m = parseInfoFile(new Map([['demo.info', ONE]]), 'demo.info');
  const [, pre, list, term, what] = m.nodes[1].blocks;
  assert.deepEqual(pre, { type: 'pre', text: 'one   two\n\nthree' });
  assert.deepEqual(list.items.map((i) => plain(i.segs)), ['first goes on', 'second, Deep']);
  assert.equal(plain(term.segs), '‘-x’');
  assert.equal(plain(what.segs), 'What it does.');
  assert.equal(m.nodes[2].blocks[0].type, 'pre');
});

test('info file: the index, an anchor, and the reader', () => {
  const m = parseInfoFile(new Map([['demo.info', ONE]]), 'demo.info');
  assert.deepEqual(m.index, [{ kind: 'cindex', term: 'alpha', node: 'Files' }, { kind: 'cindex', term: 'beta', node: 'Deep' }]);
  const own = parseManual('#+TITLE: Own\n* A\nx\n', 'own');
  const r = createReader([own]);
  r.add(m);
  assert.ok(r.goto('demo', 'saving')); assert.equal(r.at.node, 'Files');
  assert.ok(r.lookup('beta')); assert.equal(r.at.node, 'Deep');
  assert.match(r.follow({ node: 'Start', file: 'other' }).error, /No manual named other/);
  assert.ok(nodeText(m.nodes[0]).includes('The other one'));
  r.drop('demo');
  assert.deepEqual(r.at, { file: 'own', node: 'Top' });
  assert.equal(r.goto('demo', 'Top'), false);
});

test('info file: a manual in parts, and a file that is none', () => {
  const at = ONE.indexOf(`${S}File: demo.info,  Node: Tables`);
  const main = `Preamble\n${S}Indirect:\ndemo.info-1: 34\ndemo.info-2: 700\n${S}Tag Table:\n(Indirect)\nNode: Top\x7f34\n\x1f\nEnd Tag Table\n`;
  const parts = new Map([['demo.info', main], ['demo.info-1', `Preamble\n${ONE.slice(ONE.indexOf(S), at)}`], ['demo.info-2', `Preamble\n${ONE.slice(at)}`]]);
  assert.deepEqual(partsOfInfo(main), ['demo.info-1', 'demo.info-2']);
  assert.equal(parseInfoFile(parts, 'demo.info').nodes.length, 5);
  assert.throws(() => parseInfoFile(new Map([['demo.info', main]]), 'demo.info'), /choose these with it: demo.info-1, demo.info-2/);
  assert.throws(() => parseInfoFile(new Map([['a.info', 'hello']]), 'a.info'), /not an Info file/);
});

test('info file: an Org file with two headings of one name', () => {
  const m = parseManual('* A\n** Notes\nx\n* B\n** Notes\ny\n', 'n', { repeats: true });
  assert.deepEqual(m.order, ['Top', 'A', 'Notes', 'B', 'Notes<2>']);
  assert.throws(() => parseManual('* A\n* A\n', 'n'), /two nodes/);
});
