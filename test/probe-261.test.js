// Emacs 30.1 against Serita (conformance 0.1.261): inactive timestamps and ranges in the agenda, C-M-h with counts of 0 and less, letters in table formulas, what column view
// shows, and the escapes of capture templates. The texts are ours and the results are what Emacs gave.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { agenda } from '../core/agenda.js';
import { agendaRules } from '../core/agenda-rules.js';
import { orgMarkDefun, orgMarkDefunBack } from '../core/defun.js';
import { applyFormula, fieldInfo, formulasOf, fromLetters, installFormulas } from '../core/tblcmd.js';
import { columnTable, withSums } from '../core/columnview.js';
import { bufferListText, sortBuffers } from '../core/buflist.js';
import { expand, parseTemplates, place, promptsOf } from '../core/capture.js';

const probe = JSON.parse(readFileSync(new URL('./fixtures/probe-261.json', import.meta.url), 'utf8'));
const local = (seconds) => new Date((seconds - 5 * 3600) * 1000);

test('an inactive range shows on its days and takes the timestamps before it on its line', () => {
  for (const [text, on, seconds, want] of probe.stamps) {
    const now = local(seconds);
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const rules = agendaRules((name) => (name === 'org-agenda-include-inactive-timestamps' && on ? 't' : null));
    const plain = (l) => l.trim().replace(/\s+/g, ' ');
    const got = agenda([{ category: 'f', text }], { start: today, span: 10, today, now: now.toISOString().slice(11, 16), timeGrid: false, rules }).text.split('\n').filter((l) => l.startsWith('  f')).map(plain);
    assert.deepEqual(got, want.map(plain), `${on ? 'with' : 'without'} inactive ones: ${text}`);
  }
});

test('C-M-h with a count of 0 or less, and after another C-M-h', () => {
  const { text, cases } = probe.mark;
  const offset = (line, col) => text.split('\n').slice(0, line - 1).reduce((n, l) => n + l.length + 1, 0) + col;
  for (const [keys, line, col, toLine, toCol, mark, error] of cases) {
    const steps = { 'C-u 0 C-M-h': [0], 'C-u - C-M-h': [-1], 'C-u - 2 C-M-h': [-2], 'C-u - 3 C-M-h': [-3], 'C-u - C-M-h C-M-h': [-1, -1], 'C-M-h C-u - C-M-h': [1, -1], 'C-u 0 C-M-h C-M-h': [0, 1] }[keys];
    let region = null; let at = offset(line, col); let failed = '';
    for (const n of steps) {
      const r = n > 0 ? orgMarkDefun(text, at, n, region) : orgMarkDefunBack(text, at, n, region);
      if (r.error) { failed = r.error; at = r.pos ?? at; } else { region = r; at = r.begin; }
    }
    assert.deepEqual([at, region?.end ?? null, failed], [offset(toLine, toCol), mark === null ? null : mark - 1, error], `${keys} at ${line}:${col}`);
  }
});

test('letters in a formula are the references they stand for', () => {
  for (const [text, keys, want] of probe.formulas) {
    if (keys === 'C-c ?') { assert.equal(fieldInfo(text, 2, 9), want); continue; }
    const got = applyFormula(text, 2, 2, '$3', 'A2+B2').text;
    assert.equal(got.split('\n')[2], want.split('\n')[2]);
    assert.equal(formulasOf(got, 2)[0].source, formulasOf(want, 2)[0].source);
  }
  assert.equal(fromLetters('vsum(A2..A4)+B&*log10(2);p20'), 'vsum(@2$1..@4$1)+$2*log10(2);p20');
  assert.equal(fromLetters('"A1"+aa3'), '"A1"+@3$27');
  assert.match(installFormulas('| 1 | 2 |\n', 0, 'B1 = A1*2').text, /#\+TBLFM: @1\$2=@1\$1\*2/);
  assert.match(applyFormula('| 1 |  |\n', 0, 1, '$2', '&-1+$1').error, /old &row reference/);
});

test('column view shows the entry at the cursor and those below it, with their summaries', () => {
  for (const [text, line, whole, seconds, want, error] of probe.columns) {
    let got;
    try { got = columnTable(text, { fileName: 'f.org', now: local(seconds) }, line - 1, { whole: whole === 1 }); } catch (e) { assert.ok(error, `${text}: ${e.message}`); continue; }
    assert.equal(error, '', text);
    const cells = (l) => l.split('|').slice(0, -1).map((c) => c.trim().replace(/^\*+ /, ''));
    const seen = want.map(([n, l]) => [n, cells(l)]);
    // a value wider than its column is cut there
    const shown = got.rows.map((r, i) => [r.line + 1, r.values.map((v, j) => { const c = seen[i]?.[1][j]; return got.cols[j].width !== null && v.length > got.cols[j].width && v.startsWith(c.replace(/\.{1,2}$/, '')) ? c : v; })]);
    assert.deepEqual(shown, seen, `${line} ${text}`);
  }
});

test('the agenda columns have a row of sums for each day with entries', () => {
  const cols = [{ property: 'ITEM', summary: null }, { property: 'TODO', summary: null }, { property: 'Effort', summary: ':', fmt: null }];
  const rows = [{ values: ['A', 'TODO', '0:30'] }, { values: ['B', '', '1:00'] }];
  assert.deepEqual(withSums(cols, [{ title: 'Friday', rows }, { title: 'Saturday', rows: [] }]).map((r) => r.values), [['Friday', '', '1:30'], ['A', 'TODO', '0:30'], ['B', '', '1:00']]);
  assert.deepEqual(withSums(cols.slice(0, 2), [{ title: 'Friday', rows }]), rows);
});

test('capture: a property asked for, an escaped percent sign, a missing link keyword', () => {
  const now = new Date(Date.UTC(2026, 11, 25, 13, 42));
  assert.equal(promptsOf('* E %^{P|a|b}p \\%^{Q}')[0].property, 'P');
  assert.equal(expand('* E %^{P}p', { answers: ['yes'], now }).text, '* E \n:PROPERTIES:\n:P:        yes\n:END:');
  assert.equal(expand('* E \\%t', { answers: [], now }).text, '* E %t');
  assert.equal(expand('* E %:type', { answers: [], now }).text, '* E ');
  assert.equal(expand('* E %^{P}p\nbody %?', { answers: ['1'], now }).caret, '* E \n:PROPERTIES:\n:P:        1\n:END:\nbody '.length);
});

test('capture: the place a template files under', () => {
  const [tpl] = parseTemplates('(setq org-capture-templates \'(("k" "K" entry (file+headline "f.org" "Two") "* E")))');
  assert.equal(place('* One\n* Two\nx\n', tpl, '', { only: 'target' }).line, 1);
  assert.throws(() => place('* One\n', tpl, '', { only: 'target' }), /Heading not found: Two/);
});

test('the list of buffers: a mark to display, and sorting by the column of the cursor', () => {
  const b = (id, title, size, dirty = false) => ({ id, title, name: title, size, dirty, readOnly: false, mode: 'org' });
  const all = [b(1, 'b.org', 5), b(2, 'a.org', 30, true), b(3, 'c.org', 7)];
  assert.match(bufferListText(all, 1, new Map([[2, '>S']])).split('\n')[2], /^> S a\.org/);
  assert.deepEqual(sortBuffers(all, 1, 5).map((x) => x.id), [2, 1, 3]);
  assert.deepEqual(sortBuffers(all, 1, 5, true).map((x) => x.id), [3, 1, 2]);
  assert.deepEqual(sortBuffers(all, 1, 28).map((x) => x.id), [1, 3, 2]);
  assert.deepEqual(sortBuffers(all, 1, 0).map((x) => x.id), [2, 3, 1]);
});
