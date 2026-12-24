// Priorities, planning lines and clocks turned on, a drawer, table groups and inline tasks in one document, against Emacs 30.1 (conformance 0.1.247);
// and export snippets, which were read from the same round.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportHtml } from '../core/export-html.js';
import { exportLatex } from '../core/export-latex.js';
import { exportAscii } from '../core/export-ascii.js';
import { exportVars } from '../core/export-vars.js';

const { text, cases } = JSON.parse(readFileSync(new URL('./fixtures/export-parts-247.json', import.meta.url), 'utf8'));
const run = { html: exportHtml, latex: exportLatex, ascii: exportAscii };
const numbered = (s) => { const seen = {}; let k = 0; return s.replace(/org[0-9a-f]{7}/g, (m) => (seen[m] ??= `ID${++k}`)); };
const out = (backend, doc) => numbered(run[backend](doc, { now: new Date('2026-12-24T00:00:00Z'), body: true, vars: exportVars((n) => (n === 'org-modules' ? 'org-inlinetask' : null)) })).split('\n').map((l) => l.trimEnd()).join('\n').trim();

for (const c of cases) test(`every part of a document as Emacs writes it: ${c.backend}`, () => assert.equal(out(c.backend, text), c.text));

test('an export snippet goes only to its own backend, and takes the space after it along when it is left out', () => {
  const doc = 'One @@html:<i>@@two@@html:</i>@@ and @@latex:\\foo{}@@ three ~@@html:x@@~ and @@html:[[a]] *b*@@.\n';
  assert.match(out('html', doc), /One <i>two<\/i> and three <code>@@html:x@@<\/code> and \[\[a\]\] \*b\*\./);
  assert.match(out('latex', doc), /One two and \\foo\{\} three \\texttt\{@@html:x@@\} and \./);
  assert.match(out('ascii', doc), /One two and three `@@html:x@@' and \./);
});
