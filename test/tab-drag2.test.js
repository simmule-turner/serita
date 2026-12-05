// TAB on text lines (with the settings org-adapt-indentation, org-cycle-emulate-tab and tab-always-indent) and M-up, M-down, M-S-up, M-S-down in quotes,
// source blocks, drawers and footnote definitions, against what Emacs 30.1 with Org 9.7.11 did (test/fixtures/emacs-tab-drag2.json, conformance run 0.1.132).
// Not covered here: C and JavaScript source blocks, whose own modes indent differently, and TAB on headings and list items, which cycle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tabKey } from '../core/tabkey.js';
import { yankText } from '../core/wordedit.js';
import { moveItem } from '../core/outline-edit.js';
import { moveRow as tableMoveRow } from '../core/table.js';
import { tabLine as srcTab } from '../core/babel.js';
import { dragElement, dragLine, dragLines } from '../core/elements.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/emacs-tab-drag2.json', import.meta.url)));
const unquote = (v) => v.replace(/^'/, '');

function tabCase(c) {
  const [k, v] = c.set ? Object.entries(c.set)[0] : [null, null];
  const opts = k === 'org-adapt-indentation' ? { adapt: unquote(v) } : k === 'org-cycle-emulate-tab' ? { emulate: unquote(v) } : k === 'tab-always-indent' ? { always: unquote(v) } : {};
  const lines = c.input.split('\n');
  let line = 0;
  let start = 0;
  while (start + lines[line].length < c.point) { start += lines[line].length + 1; line++; }
  let r = tabKey(c.input, c.point, opts);
  if (r.cycle) return { text: c.input, pos: c.point, cycled: true };
  if (r.text === c.input && /begin_src/i.test(c.input) && opts.adapt !== 'headline-data') {
    const q = srcTab(c.input, line);
    if (q) {
      const before = q.text.split('\n').slice(0, line).reduce((a, l) => a + l.length + 1, 0);
      const col = c.point - start;
      r = { text: q.text, pos: before + (col <= q.old ? q.indent : col + q.indent - q.old) };
    }
  }
  return r;
}

for (const c of fx) {
  test(`${c.key} ${c.q} (${c.id})`, () => {
    if (c.key === 'TAB') {
      const r = tabCase(c);
      if (c.err) { assert.equal(r.text, c.input); return; } // a cycle in a text before the first heading is an error in Emacs, shown by the app
      assert.equal(r.text, c.text);
      assert.equal(r.pos, c.expPoint);
      return;
    }
    const dir = c.key.endsWith('up>') ? -1 : 1;
    const r = c.key.startsWith('M-S') ? dragLine(c.input, c.point, dir, 1) : dragElement(c.input, c.point, dir);
    if (c.err) { assert.equal(r.error, c.err); return; }
    assert.equal(r.error, undefined);
    assert.equal(r.text, c.text);
    assert.equal(r.pos, c.expPoint);
  });
}

// M-up and M-down with an active region move the lines it touches, and M-S-up and M-S-down move the line at point with the mark following Emacs's markers;
// the fixture holds point and mark as Emacs left them (test/fixtures/emacs-drag-region.json). The empty line after a final line break swaps like a line, and moving down
// below the last line of a text without a final line break is an error. M-down does not move a region whose last line
// is blank: the text stays and the mark goes one character past the start of the first line.
const rg = JSON.parse(readFileSync(new URL('./fixtures/emacs-drag-region.json', import.meta.url)));
for (const c of rg) {
  test(`${c.line ? 'M-S-' : 'M-'}${c.dir < 0 ? 'up' : 'down'} with a region (${c.id})`, () => {
    let t = c.input, point = c.point, mark = c.mark, error = null;
    for (let i = 0; i < c.presses && !error; i++) {
      const r = c.line ? dragLine(t, point, c.dir, 1, mark) : point === mark ? dragElement(t, point, c.dir) : dragLines(t, point, mark, c.dir); // point on the mark is no region
      if (r.error) { error = r.error; break; }
      t = r.text; point = r.point ?? r.pos; mark = r.mark ?? point;
    }
    if (c.err) { assert.equal(error, c.err); return; }
    assert.equal(error, null);
    assert.equal(t, c.text);
    assert.equal(point, c.expPoint);
    assert.equal(mark, c.expMark);
  });
}

// C-y inserts the kill as it is, with point after it and the mark before it (test/fixtures/emacs-yank.json).
const yk = JSON.parse(readFileSync(new URL('./fixtures/emacs-yank.json', import.meta.url)));
for (const c of yk) {
  test(`C-y (${c.id})`, () => {
    const r = yankText(c.input, c.point, c.kill);
    assert.equal(r.text, c.text);
    assert.equal(r.pos, c.expPoint);
    assert.equal(r.mark, c.expMark);
  });
}

// M-up and M-down inside list items, on item lines and on table rows, against what Emacs did (test/fixtures/emacs-drag-items.json, conformance run 0.1.133).
// The caret after an item or row move is not checked here: the app keeps the column of the line.
const di = JSON.parse(readFileSync(new URL('./fixtures/emacs-drag-items.json', import.meta.url)));
for (const c of di) {
  test(`${c.dir < 0 ? 'M-up' : 'M-down'} on ${c.kind === 'element' ? 'an element in a list item' : c.kind === 'item' ? 'a list item' : 'a table row'} (${c.id})`, () => {
    const line = c.input.slice(0, c.point).split('\n').length - 1;
    const col = c.point - c.input.slice(0, c.point).lastIndexOf('\n') - 1;
    let r;
    if (c.kind === 'element') r = dragElement(c.input, c.point, c.dir);
    else if (c.kind === 'table') r = tableMoveRow(c.input, line, col, c.dir);
    else { try { r = { text: moveItem(c.input, line, c.dir).text }; } catch (e) { r = { error: e.message }; } }
    if (c.err) { assert.equal(r.error, c.err); if (c.kind === 'element') assert.equal(r.pos ?? c.point, c.expPoint); return; }
    assert.equal(r.error, undefined);
    assert.equal(r.text, c.text);
    if (c.kind === 'element') assert.equal(r.pos, c.expPoint);
  });
}
