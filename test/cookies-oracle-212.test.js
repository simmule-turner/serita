// Serita against the Emacs 30.1 answers of conformance round 0.1.212: every cookie command on every line of five documents, each under five
// COOKIE_DATA settings and eight variable settings. A case is [document, settings, command, line, change]; change is the changed lines as
// [line, text] pairs, a whole text when the line count changed, or null when Emacs left the buffer as it was (or refused).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../core/outline-edit.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures/cookies-oracle-212.json', import.meta.url), 'utf8'));
const SET = { dflt: {}, hiernil: { hierarchical: false }, boxhiernil: { boxhier: false }, provnil: { provide: 'nil' }, provall: { provide: 'all-headlines' }, provnext: { provide: ['NEXT'] }, tags0: { column: 0 }, tags50: { column: -50 } };
const CMD = {
  stats: (t, line) => E.updateStatisticsAt(t, line),
  ccc: (t, line) => {
    // the probe looked for a [%] cookie with a pattern that could not match it, so Emacs ran C-c C-c at the start of the line there (conformance 0.1.228)
    const m = /\[\d*\/\d*\]/.exec(t.split('\n')[line]);
    return m ? (E.updateCookieAt(t, line, m.index + 1, { click: true })?.text ?? t) : (E.toggleCheckbox(t, line, { lenient: true, fix: true })?.text ?? t);
  },
  toggle: (t, line) => E.toggleCheckbox(t, line, { lenient: true })?.text ?? t,
  reset: (t, line) => E.resetCheckboxes(t, line),
  done: (t, line, col) => E.cycleTodo(t, line, 1, col, 'DONE').text,
  todo: (t, line, col) => E.cycleTodo(t, line, 1, col, 'TODO').text,
  next: (t, line, col) => E.cycleTodo(t, line, 1, col, 'NEXT').text,
  none: (t, line, col) => E.cycleTodo(t, line, 1, col, null).text,
  'statsall-at': (t, line) => E.updateStatistics(t, { line }),
  'countall-at': (t, line) => E.updateCheckboxCounts(t, { flags: E.dataAt(t, line) }),
};

test('cookie commands give the answers of Emacs 30.1 under every variable setting (conformance 0.1.212)', () => {
  assert.equal(fx.cases.length, 4638);
  const bad = [];
  for (const [key, set, cmd, line, change] of fx.cases) {
    const st = SET[set];
    const col = st.column ?? -77;
    E.todoStatisticsFrom(() => ({ hierarchical: st.hierarchical ?? true, provide: st.provide ?? 't', column: col }));
    E.checkboxHierarchyFrom(() => st.boxhier ?? true);
    const text = fx.docs[key];
    let expected = text;
    if (typeof change === 'string') expected = change;
    else if (change) { const l = text.split('\n'); for (const [i, v] of change) l[i] = v; expected = l.join('\n'); }
    let got; try { got = CMD[cmd](text, line, col); } catch (e) { got = `THROWS ${e.message}`; }
    if (got !== expected) bad.push(`${key} ${set} ${cmd} ${line}`);
  }
  E.todoStatisticsFrom(() => ({ hierarchical: true, provide: 't', column: -77 }));
  E.checkboxHierarchyFrom(() => true);
  assert.deepEqual(bad.slice(0, 20), []);
});
