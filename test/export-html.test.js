// HTML export against Emacs 30.1 / Org 9.7.11 output (fixture emacs-export-html.json, conformance v0.1.95).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { exportHtml } from '../core/export-html.js';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-export-html.json', import.meta.url), 'utf8'));
const norm = (s) => s.replace(/org[0-9a-f]{7}/g, 'ORGID');
const FULL = new Set(['f-doc', 'f-doc-toc', 'f-doc-opts']); // our own page around the body, checked below
const options = (id) => (id === 'f-subtree' ? { body: true, subtree: 2 } : id === 'f-visible' ? { body: true, visible: new Set([0, 2]) } : { body: true });

for (const [id, c] of Object.entries(fixture)) {
  if (FULL.has(id)) continue;
  test(`export html: ${id}`, () => {
    let got;
    try { got = exportHtml(c.input, options(id)); } catch (e) { got = `ERR:${e.message}`; }
    const want = c.error ? `ERR:${c.error}` : c.html;
    if (want.startsWith('ERR:')) assert.ok(got.startsWith('ERR:') && want.replace(/\\/g, '').includes(got.slice(4).replace(/\\/g, '')));
    else assert.equal(norm(got), norm(want));
  });
}

test('export html: ids are the same on every export of the same text', () => {
  const t = '* One\ntext\n* Two\n';
  assert.equal(exportHtml(t, { body: true }), exportHtml(t, { body: true }));
});

test('export html: full page has title, author, body and our generator line', () => {
  const out = exportHtml('#+TITLE: Doc\n#+AUTHOR: Me\n* One\ntext\n', { now: new Date('2026-11-28T10:00:00Z') });
  assert.match(out, /<title>Doc<\/title>/);
  assert.match(out, /<h1 class="title">Doc<\/h1>/);
  assert.match(out, /<meta name="author" content="Me" \/>/);
  assert.match(out, /<meta name="generator" content="Serita" \/>/);
  assert.match(out, /<h2 id="org[0-9a-f]{7}"><span class="section-number-2">1\.<\/span> One<\/h2>/);
});

test('export html: html-style:nil leaves out the stylesheet', () => {
  assert.doesNotMatch(exportHtml('#+TITLE: D\n#+OPTIONS: html-style:nil\n* A\n'), /<style/);
});

test('export html: a page with a formula loads MathJax, one without does not', () => {
  assert.match(exportHtml('Energy \\(E=mc^2\\) here\n'), /mathjax@3/);
  assert.doesNotMatch(exportHtml('No formula\n'), /mathjax/);
  assert.doesNotMatch(exportHtml('#+OPTIONS: tex:nil\nEnergy \\(E=mc^2\\)\n'), /mathjax/);
});
