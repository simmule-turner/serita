// Export options, includes, links, lists, tables, macros and headline numbering against Emacs 30.1 / Org 9.7.11
// (fixture emacs-export-x9.json, conformance v0.1.113; ids, dates and file names are masked).
import { same } from './our-tables.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { user } from '../core/timestamp.js';
import { exportHtml } from '../core/export-html.js';
import { exportLatex } from '../core/export-latex.js';
import { exportAscii } from '../core/export-ascii.js';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-export-x9.json', import.meta.url), 'utf8'));
const ids = (s) => s.replace(/org[0-9a-f]{7}|orgID/g, 'ORG').replace(/\d{4}-\d\d-\d\d [A-Z][a-z]{2}( [\d:]+)?/g, 'DATE').replace(/oracle[A-Za-z0-9]+/g, 'FILE').replace(/Emacs 30\.1 \(Org mode 9\.7\.11\)/g, 'Serita').trim();
const loose = (s) => ids(s).replace(/\\ *,\s*$/gm, ',').replace(/\s+/g, ' ');
const run = { html: exportHtml, latex: exportLatex, ascii: exportAscii };
const part = { html: (t) => t.slice(t.indexOf('<body')), latex: (t) => t.replace(/^% Created.*\n/m, ''), ascii: (t) => t };

for (const [id, c] of Object.entries(fixture)) {
  test(`export x9: ${id}`, () => {
    const saved = { ...user };
    user.full = 'Test User'; user.login = 'tester';
    try {
      const opts = { user: 'Test User', body: c.body, base: 'x.org', coderefLabelFormat: c.coderefLabelFormat, readFile: (n) => c.files?.[n.replace(/^.*\//, '')] ?? c.files?.[n] };
      let got;
      try { got = run[c.backend](`#+OPTIONS: broken-links:t\n${c.input}`, opts); } catch (e) { got = `ERR ${e.message}`; }
      if (!c.body) got = part[c.backend](got);
      const norm = c.mode === 'exact' ? ids : loose;
      assert.equal(same(norm(got)), same(norm(c.want)));
    } finally { Object.assign(user, saved); }
  });
}
