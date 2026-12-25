// Every export variable against Emacs 30.1 / Org 9.7.11 (fixtures export-vars-245.json and export-vars-246.json, conformance v0.1.245 and v0.1.246): [the values, backend, document,
// body only, the lines Emacs wrote]. What names the program or the moment of the export is left out, and so is Serita's own style sheet.
import { same } from './our-tables.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { user } from '../core/timestamp.js';
import { readForms } from '../core/lisp-read.js';
import { printLisp } from '../core/init.js';
import { exportHtml } from '../core/export-html.js';
import { exportLatex } from '../core/export-latex.js';
import { exportAscii } from '../core/export-ascii.js';
import { exportVars } from '../core/export-vars.js';

const fixtures = ['export-vars-245.json', 'export-vars-246.json'].map((name) => JSON.parse(fs.readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')));
const run = { html: exportHtml, latex: exportLatex, ascii: exportAscii };
/** The ids numbered in the order they come. */
const numbered = (s) => { const seen = {}; let k = 0; return s.replace(/org[0-9a-f]{7}/g, (m) => (seen[m] ??= `ID${++k}`)); };
const page = (t) => t.replace(/<style[\s\S]*?<\/style>\n*/g, '').replace(/<script[\s\S]*?<\/script>\n*/g, '').replace(/^\n+/gm, '').split('\n')
  .filter((l) => !/pdfcreator|^% Created|generator"|<!-- |class="(?:creator|validation)"|^\[cut\]$|Emacs 30\.1|^\s*Serita$|Created: /.test(l)).join('\n');

for (const { docs, lines, cases } of fixtures) for (const [set, backend, doc, body, want] of cases) {
  test(`export variables: ${set || 'none'} | ${backend} ${doc}`, () => {
    const saved = { ...user };
    user.full = 'Test User'; user.login = 'tester';
    try {
      const vars = Object.fromEntries((readForms(`(${set})`, { integers: true })[0] ?? []).map(([name, v]) => [name.sym, printLisp(v?.quote !== undefined ? v.quote : v ?? null)]));
      const text = numbered(run[backend](docs[doc], { user: 'Test User', email: 'test@example.org', now: new Date(2026, 11, 24, 1, 18), body, charset: vars['org-ascii-charset'], packages: vars['org-latex-packages-alist']?.slice(1, -1), vars: exportVars((n) => vars[n]) }));
      assert.equal(same((body ? text : page(text)).trimEnd()), same(want.map((i) => lines[i]).join('\n')));
    } finally { Object.assign(user, saved); }
  });
}
