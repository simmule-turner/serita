// The export variables against Emacs 30.1 / Org 9.7.11 (fixture export-vars-220.json, conformance v0.1.220: one document exported with one
// variable set at a time). The answers name each case but not the value it set; the values here are the ones that give Emacs's text.
import { same } from './our-tables.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { user } from '../core/timestamp.js';
import { exportHtml } from '../core/export-html.js';
import { exportLatex } from '../core/export-latex.js';
import { exportAscii } from '../core/export-ascii.js';
import { exportVars, readExportVar } from '../core/export-vars.js';

const read = (name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
const cases = read('export-vars-220.json');
const base = read('emacs-export-220.json');
const run = { html: exportHtml, latex: exportLatex, ascii: exportAscii };
const ids = (s) => s.replace(/^[\t ]+(?:Emacs 30\.1 \(Org mode 9\.7\.11\)|Serita)$/m, 'CREATOR').replace(/Created: \d{4}-\d\d-\d\d( \w{3} \d\d:\d\d)?/g, 'Created: DATE').replace(/<!-- \d{4}-\d\d-\d\d \w{3} \d\d:\d\d -->\n?/g, '').replace(/% Created.*\n/, '').replace(/org[0-9a-f]{7}|orgID/g, 'ORG').replace(/oracle[A-Za-z0-9]{6}/g, 'FILE').replace(/Emacs 30\.1 \(Org mode 9\.7\.11\)/g, 'Serita').replace(/\r/g, '').replace(/[ \t]+$/gm, '').trim();
const part = {
  html: (t) => { const a = t.search(/<\w+ id="(content|c)"/); const b = t.search(/<\w+ id="(postamble|q)"/); return t.slice(Math.max(0, a), b < 0 ? undefined : b); },
  latex: (t) => t.replace(/^% Created.*\n/m, ''),
  ascii: (t) => t,
};
const go = (backend, text, vars = {}) => {
  const saved = { ...user };
  user.full = 'Test User'; user.login = 'tester';
  try { return run[backend](text, { user: 'Test User', email: 'test@example.org', now: new Date(Date.UTC(2026, 10, 26, 9, 30)), base: 'x.org', vars: exportVars((n) => vars[n]) }); } finally { Object.assign(user, saved); }
};

for (const [id, c] of Object.entries(cases)) test(`export variable: ${id}`, () => assert.equal(same(ids(part[c.backend](go(c.backend, base[`ks-${c.backend}`].text, c.vars)))), same(c.want)));

test('the page around the text: preamble, postamble, links, document type, style and first line', () => {
  const page = (vars) => go('html', '#+TITLE: T\n#+AUTHOR: A\nx\n', vars);
  assert.match(page({ 'org-html-preamble': '"<p>Pre %t</p>"' }), /<div id="preamble" class="status">\n<p>Pre T<\/p>\n<\/div>\n<div id="content"/);
  assert.match(page({ 'org-html-postamble': '"<p>By %a</p>"' }), /<div id="postamble" class="status">\n<p>By A<\/p>\n<\/div>/);
  assert.doesNotMatch(page({ 'org-html-postamble': 'nil' }), /postamble"/);
  assert.match(page({ 'org-html-link-up': '"../"', 'org-html-link-home': '"/"' }), /org-div-home-and-up[\s\S]*href="\.\.\/"[\s\S]*href="\/"/);
  assert.match(page({}), /^<\?xml version="1\.0" encoding="utf-8"\?>\n<!DOCTYPE html PUBLIC "-\/\/W3C\/\/DTD XHTML 1\.0 Strict/);
  assert.match(page({ 'org-html-xml-declaration': '""' }), /^<!DOCTYPE/);
  assert.match(page({ 'org-html-doctype': '"html4-strict"' }), /^<!DOCTYPE html PUBLIC "-\/\/W3C\/\/DTD HTML 4\.01\/\/EN"\n"http:\/\/www\.w3\.org\/TR\/html4\/strict\.dtd">\n<html>\n/);
  assert.match(page({ 'org-html-doctype': '"html5"' }), /^<!DOCTYPE html>\n<html lang="en">/);
  assert.doesNotMatch(page({ 'org-html-head-include-default-style': 'nil' }), /<style/);
});

test('a line of the document wins over the variable', () => {
  assert.match(go('latex', '#+LATEX_CLASS: article\n* A\n', { 'org-latex-default-class': '"book"' }), /\\documentclass\[11pt\]\{article\}[\s\S]*\\section\{A\}/);
  assert.match(go('html', '#+OPTIONS: tex:t\n\\(x\\)\n', { 'org-html-with-latex': 'nil' }), /\\\(x\\\)/);
  assert.match(go('latex', '#+ATTR_LATEX: :booktabs nil :center t\n| a |\n', { 'org-latex-tables-booktabs': 't', 'org-latex-tables-centered': 'nil' }), /\\begin\{center\}\n\\begin\{tabular\}\{l\}\na\\\\\n\\end/);
});

test('a value a variable does not take is refused with what it takes', () => {
  assert.throws(() => go('latex', '* A\n', { 'org-latex-default-class': '"beamer"' }), /Unknown LaTeX class ‘beamer’/);
  assert.throws(() => readExportVar('org-ascii-text-width', 5), /20 or more/);
  assert.throws(() => readExportVar('org-html-divs', [[{ sym: 'sidebar' }, 'div', 'x']]), /preamble, content and postamble/);
});
