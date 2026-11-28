// LaTeX export against Emacs 30.1 / Org 9.7.11 output (fixture emacs-export-latex.json, conformance v0.1.96).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { exportLatex } from '../core/export-latex.js';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-export-latex.json', import.meta.url), 'utf8'));
const norm = (s) => s.replace(/org[0-9a-f]{7}/g, 'ORGID');
const FULL = new Set(['f-doc', 'f-doc-toc', 'f-doc-opts', 'f-doc-class', 'f-doc-nodate', 'f-doc-subtree']);
const options = (id) => (FULL.has(id) ? (id === 'f-doc-subtree' ? { subtree: 2 } : {}) : id === 'f-subtree' ? { body: true, subtree: 2 } : id === 'f-visible' ? { body: true, visible: new Set([0, 2]) } : { body: true });
// The lines of a full document that name Emacs or the person who ran it.
const plainPage = (s) => norm(s).replace(/^% Created.*\n/, '').replace(/ pdfcreator=.*\n/, '').replace(/\\author\{[^}]*\}\n/, '').replace(/ pdfauthor=\{[^}]*\}/, ' pdfauthor={}');

for (const [id, c] of Object.entries(fixture)) {
  test(`export latex: ${id}`, () => {
    let got;
    try { got = exportLatex(c.input, { ...options(id), user: 'simmuleturner', now: new Date('2026-11-28') }); } catch (e) { got = `ERR:${e.message}`; }
    const want = c.error ? `ERR:${c.error}` : c.latex;
    if (want.startsWith('ERR:')) assert.ok(got.startsWith('ERR:') && want.replace(/\\/g, '').includes(got.slice(4).replace(/\\/g, '')));
    else if (FULL.has(id)) assert.equal(plainPage(got).replace(/pdfcreator=.*\n/, ''), plainPage(want).replace(/pdfcreator=.*\n/, ''));
    else assert.equal(norm(got), norm(want));
  });
}

test('export latex: labels are the same on every export of the same text', () => {
  const t = '* One\ntext\n* Two\n';
  assert.equal(exportLatex(t, { body: true }), exportLatex(t, { body: true }));
});

test('export latex: the page names Serita as its creator', () => {
  assert.match(exportLatex('#+TITLE: D\n* A\n', { now: new Date('2026-11-28') }), /pdfcreator=\{Serita\}/);
});
