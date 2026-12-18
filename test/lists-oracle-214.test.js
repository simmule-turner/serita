// Serita against the Emacs 30.1 answers of conformance round 0.1.214: heading commands and list commands on every line of eight documents,
// with the cursor at the start, in the middle and at the end of the line, under several COOKIE_DATA, tags column and checkbox settings.
// A case is [document, settings, command, line, cursor, change, skipped]; change is the changed lines as [line, text] pairs, a whole text when the
// line count changed, or null when Emacs left the buffer as it was (or refused). Skipped cases are those where Emacs itself failed or garbled
// the text (M-S-RET at the end of an item that has a statistics cookie); Serita does not copy that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../core/outline-edit.js';
import * as L from '../core/lists.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/lists-oracle-214.json', import.meta.url), 'utf8'));
const SET = { dflt: {}, tags0: { column: 0 }, tags50: { column: -50 }, boxhiernil: { boxhier: false } };

const run = (text, set, cmd, line, where) => {
  const ls = text.split('\n');
  const len = ls[line].length;
  const col = where === 'bol' ? 0 : where === 'mid' ? Math.min(3, len) : len;
  const off = ls.slice(0, line).reduce((n, x) => n + x.length + 1, 0);
  const pick = (r) => (r && !r.error ? r.text : text);
  switch (cmd) {
    case 'promote': return E.changeLevel(text, line, -1, false).text;
    case 'demote': return E.changeLevel(text, line, 1, false).text;
    case 'promotet': return E.changeLevel(text, line, -1, true).text;
    case 'demotet': return E.changeLevel(text, line, 1, true).text;
    case 'hup': return E.moveSubtree(text, line, -1).text;
    case 'hdown': return E.moveSubtree(text, line, 1).text;
    case 'insh': return E.insertHeading(text, line, len).text;
    case 'insth': {
      const r = E.insertHeading(text, line, len);
      const n = r.text.slice(0, r.pos).split('\n').length - 1;
      const l2 = r.text.split('\n');
      l2[n] = l2[n].replace(/^(\*+ )/, '$1' + E.newTodoKeyword(text, line) + ' ');
      return E.updateAncestors(l2.join('\n'), n);
    }
    case 'toggleh': return L.toggleHeading(text, line, 0).text;
    case 'cycle': return E.cycleTodo(text, line, 1, SET[set].column ?? -77).text;
    case 'ins': return pick(L.insertItem(text, line, col));
    case 'insbox': return pick(L.insertItem(text, line, col, { box: true }));
    case 'bullet': return pick(L.ctrlCMinus(text, line, col));
    case 'up': return E.moveItem(text, line, -1).text;
    case 'down': return E.moveItem(text, line, 1).text;
    case 'box': return pick(L.boxCommand(text, line, col, { list: 4 }));
    case 'dash': return pick(L.boxCommand(text, line, col, { list: 16 }));
    case 'ccc': return (E.updateCookieAt(text, line, col, { click: true }) ?? E.toggleCheckbox(text, line, { lenient: true, fix: true }))?.text ?? pick(L.repair(text, line));
    case 'toggle': return E.toggleCheckbox(text, line, { lenient: true })?.text ?? text;
    case 'repair': return pick(L.repair(text, line));
    default: throw new Error(`unknown command ${cmd}`);
  }
};

test('heading and list commands give the answers of Emacs 30.1 at every cursor position (conformance 0.1.214)', () => {
  assert.equal(fx.cases.length, 3228);
  const bad = [];
  for (const [key, set, cmd, line, where, change, skipped] of fx.cases) {
    if (skipped) continue;
    const st = SET[set];
    E.todoStatisticsFrom(() => ({ hierarchical: true, provide: 't', column: st.column ?? -77 }));
    E.checkboxHierarchyFrom(() => st.boxhier ?? true);
    const text = fx.docs[key];
    let expected = text;
    if (typeof change === 'string') expected = change;
    else if (change) { const l = text.split('\n'); for (const [i, v] of change) l[i] = v; expected = l.join('\n'); }
    let got; try { got = run(text, set, cmd, line, where); } catch { got = text; }
    if (got !== expected) bad.push(`${key} ${set} ${cmd} ${line} ${where}`);
  }
  E.checkboxHierarchyFrom(() => true);
  assert.deepEqual(bad.slice(0, 20), []);
});
