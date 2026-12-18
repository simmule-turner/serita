// Serita against the Emacs 30.1 answers of conformance round 0.1.213: every list command on every item of three documents under three
// COOKIE_DATA settings. A case is [document, settings, command, line, change, skipped]; change is the changed lines as [line, text] pairs,
// a whole text when the line count changed, or null when Emacs left the buffer as it was (or refused). Skipped cases are those where Emacs
// itself failed or garbled the text (M-S-RET at the end of an item that has a statistics cookie); Serita does not copy that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../core/outline-edit.js';
import * as L from '../core/lists.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/lists-oracle-213.json', import.meta.url), 'utf8'));
const CMD = {
  up: (t, n) => E.moveItem(t, n, -1).text,
  down: (t, n) => E.moveItem(t, n, 1).text,
  in: (t, n) => E.indentItem(t, n, 1, false).text,
  out: (t, n) => E.indentItem(t, n, -1, false).text,
  inall: (t, n) => E.indentItem(t, n, 1, true).text,
  outall: (t, n) => E.indentItem(t, n, -1, true).text,
  ins: (t, n) => L.insertItem(t, n, t.split('\n')[n].length).text,
  insbox: (t, n) => L.insertItem(t, n, t.split('\n')[n].length, { box: true }).text,
  bullet: (t, n) => L.ctrlCMinus(t, n, 0).text,
  sorta: (t, n) => L.sortList(t, n, 'a').text,
  sortx: (t, n) => L.sortList(t, n, 'x').text,
  sortA: (t, n) => L.sortList(t, n, 'A').text,
  repair: (t, n) => L.repair(t, n).text,
  radio: (t, n) => L.toggleRadio(t, n, 0, { list: null }).text,
  box: (t, n) => L.boxCommand(t, n, 0, { list: 4 }).text,
  dash: (t, n) => L.boxCommand(t, n, 0, { list: 16 }).text,
};

test('list commands give the answers of Emacs 30.1 on every item (conformance 0.1.213)', () => {
  assert.equal(fx.cases.length, 1512);
  const bad = [];
  for (const [key, set, cmd, line, change, skipped] of fx.cases) {
    if (skipped) continue;
    E.todoStatisticsFrom(() => ({ hierarchical: true, provide: 't', column: -77 }));
    E.checkboxHierarchyFrom(() => set !== 'boxhiernil');
    const text = fx.docs[key];
    let expected = text;
    if (typeof change === 'string') expected = change;
    else if (change) { const l = text.split('\n'); for (const [i, v] of change) l[i] = v; expected = l.join('\n'); }
    let got; try { got = CMD[cmd](text, line); } catch { got = text; }
    if (got !== expected) bad.push(`${key} ${set} ${cmd} ${line}`);
  }
  E.checkboxHierarchyFrom(() => true);
  assert.deepEqual(bad.slice(0, 20), []);
});
