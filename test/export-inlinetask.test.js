// Inline tasks in exports against Emacs 30.1 with org-inlinetask loaded (conformance 0.1.245); spaces at the end of a line are left out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportHtml } from '../core/export-html.js';
import { exportLatex } from '../core/export-latex.js';
import { exportAscii } from '../core/export-ascii.js';
import { exportVars } from '../core/export-vars.js';

const { text, cases } = JSON.parse(readFileSync(new URL('./fixtures/inlinetask-245.json', import.meta.url), 'utf8'));
const run = { html: exportHtml, latex: exportLatex, ascii: exportAscii };
const numbered = (s) => { const seen = {}; let k = 0; return s.replace(/org[0-9a-f]{7}/g, (m) => (seen[m] ??= `ID${++k}`)); };
const out = (backend, doc, vars = {}) => numbered(run[backend](doc, { now: new Date('2026-12-24T00:00:00Z'), body: true, vars: exportVars((n) => ({ 'org-modules': 'org-inlinetask', ...vars })[n]) })).split('\n').map((l) => l.trimEnd()).join('\n').trim();

test('an inline task is a box in every export, as in Emacs', () => {
  for (const c of cases) {
    const m = /^\((\S+) (.*)\)$/.exec(c.set);
    assert.equal(out(c.backend, text, m ? { [m[1]]: m[2] } : {}), c.text.trim(), `${c.backend} ${c.set}`);
  }
});

test('without org-inlinetask among the modules the line is a deep heading', () => {
  assert.doesNotMatch(out('html', text, { 'org-modules': 'org-habit' }), /inlinetask/);
});

test('an inline task tagged noexport stays out, and the text after its END goes on', () => {
  const t = out('html', '* A\n*************** TODO Hidden :noexport:\nsecret\n*************** END\nshown\n');
  assert.doesNotMatch(t, /Hidden|secret|inlinetask/);
  assert.match(t, /shown/);
});
