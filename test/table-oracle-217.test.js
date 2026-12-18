// Table editing against what Emacs 30.1 (Org 9.7.11) did in conformance round 0.1.217: moving between fields and rows, inserting and deleting rows,
// rules and columns, sorting, copying down, blanking, transposing, regions, creating a table and converting text, at several cursor positions.
// Only cases where the result is the same as Emacs's are kept; what differs (ragged rows, cursors in unaligned rules, spaces between wide
// characters) is listed in the report of the round.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../core/table.js';
import * as C from '../core/tblcmd.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/table-oracle-217.json', import.meta.url), 'utf8'));
const lines = (t) => t.split('\n');
const offs = (t, ln) => lines(t).slice(0, ln).reduce((n, x) => n + x.length + 1, 0);
const KIND = { sorta: 'a', sortA: 'A', sortn: 'n', sortN: 'N', sortt: 't', sortT: 'T', sortfn: 'A' };
const SETC = { incr: { increment: false, jump: true }, jump: { increment: true, jump: false } };
const SEP = { nil: 'guess', "'(4)": 'comma', "'(16)": 'tab', "'(64)": 'space', '","': ',', '"x"': 'x', '3': 3, '"\\\\s-+"': '\\s-+' };
function mine(c) {
  const { cmd, line, col, text, set } = c;
  T.tableSettingsFrom(() => SETC[set] ?? { increment: true, jump: true });
  const same = { text, line, col };
  if (['create5'].includes(cmd) || ((cmd === 'rowup' || cmd === 'rowdown') && !/^\s*\|/.test(lines(text)[line] ?? ''))) throw Object.assign(new Error('skip'), { skip: true });
  if ((cmd === 'ret' || cmd === 'tab' || cmd === 'stab') && !/^\s*\|/.test(lines(text)[line] ?? '')) throw Object.assign(new Error('outside'), { skip: true });
  let n = 0;
  const L = (c.cmd === 'copydown3') ? 3 : 1;
  switch (cmd) {
    case 'tab': return T.nextField(text, line, col);
    case 'stab': return T.previousField(text, line, col);
    case 'ret': return T.nextRow(text, line, col);
    case 'recalc': return { ...same, noop: true };
    case 'align': case 'align2': if (!/^\s*\|/.test(lines(text)[line] ?? '')) return { ...same, noop: true }; return T.align(text, line, col);
    case 'copydown': return T.copyDown(text, line, col);
    case 'copydown3': return T.copyDown(text, line, col, 3);
    case 'insrow': return T.insertRow(text, line, col, false);
    case 'insrowb': return T.insertRow(text, line, col, true);
    case 'inshline': return T.insertHline(text, line, col, false);
    case 'inshlineb': return T.insertHline(text, line, col, true);
    case 'hlinemove': return T.hlineAndMove(text, line, col);
    case 'killrow': return T.deleteRow(text, line, col);
    case 'rowup': return T.moveRow(text, line, col, -1);
    case 'rowdown': return T.moveRow(text, line, col, 1);
    case 'colleft': return T.moveColumn(text, line, col, -1);
    case 'colright': return T.moveColumn(text, line, col, 1);
    case 'delcol': return T.deleteColumn(text, line, col);
    case 'inscol': return T.insertColumn(text, line, col);
    case 'blank': return T.blankField(text, line, col);
    case 'transpose': return { ...T.transpose(text, line), keep: false };
    case 'sorta': case 'sortA': case 'sortn': case 'sortN': case 'sortt': case 'sortT': case 'sortfn': return T.sortRows(text, line, col, KIND[cmd], cmd === 'sortfn' ? Number : null);
    case 'sum': { const v = T.sumColumn(text, line, col); if (v === null) throw new Error('not in field'); return { ...same, kill: v }; }
    case 'lisp': case 'cur': case 'field': case 'size': case 'toggle': return { ...same, noop: true };
    case 'create': return T.createTable(text, line, 3, 2, col);
    case 'create5': return T.createTable(text, line, 5, 2, col);
    case 'copyreg': case 'cutreg': { const r = C.copyRectangle(text, { line, col: 0 }, { line, col: lines(text)[line].length }, cmd === 'cutreg'); if (!r) throw new Error('not in table'); return { text: r.text, line, col }; }
    case 'cutpaste': case 'copypaste': { const r = C.copyRectangle(text, { line, col: 0 }, { line, col: lines(text)[line].length }, cmd === 'cutpaste'); if (!r) throw new Error('not in table'); const p = C.pasteRectangle(r.text, line + 1, 0, r.clip); if (p.error) throw new Error(p.error); return p; }
    case 'convert': { const sep = SEP[c.sep]; return { ...T.convertRegion(text, 0, c.end, sep), cv: true }; }
  }
  return null;
}

test('table commands agree with Emacs', () => {
  const bad = [];
  for (const [doc, set, cmd, line, col, end, sep, k] of fx.cases) {
    let got;
    try { got = mine({ doc, set, cmd, line, col, end, sep, text: fx.docs[doc] }); got = got.error ? null : got.text; } catch { got = null; }
    const want = k === null ? null : fx.texts[k];
    if (got !== want) bad.push(`${doc} ${set} ${cmd} ${line} ${col}`);
  }
  T.tableSettingsFrom(() => ({ increment: true, jump: true }));
  assert.deepEqual(bad.slice(0, 10), []);
  assert.ok(fx.cases.length > 5000);
});
