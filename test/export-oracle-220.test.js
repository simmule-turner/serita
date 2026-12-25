// Export (ASCII, HTML, LaTeX) against Emacs 30.1 / Org 9.7.11
// (fixture emacs-export-220.json, conformance v0.1.220; creator, dates and ids are masked).
import { same } from './our-tables.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { user } from '../core/timestamp.js';
import { exportHtml } from '../core/export-html.js';
import { exportLatex } from '../core/export-latex.js';
import { exportAscii } from '../core/export-ascii.js';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-export-220.json', import.meta.url), 'utf8'));
const ids = (s) => s.replace(/^[\t ]+(?:Emacs 30\.1 \(Org mode 9\.7\.11\)|Serita)$/m, 'CREATOR').replace(/Created: \d{4}-\d\d-\d\d( \w{3} \d\d:\d\d)?/g, 'Created: DATE').replace(/<!-- \d{4}-\d\d-\d\d \w{3} \d\d:\d\d -->\n?/g, '').replace(/% Created.*\n/, '').replace(/org[0-9a-f]{7}|orgID/g, 'ORG').replace(/oracle[A-Za-z0-9]{6}/g, 'FILE').replace(/Emacs 30\.1 \(Org mode 9\.7\.11\)/g, 'Serita').replace(/\r/g, '').replace(/[ \t]+$/gm, '').trim();
const run = { html: exportHtml, latex: exportLatex, ascii: exportAscii };
const part = {
  html: (t) => { const a = t.indexOf('<div id="content"'); const b = t.indexOf('<div id="postamble"'); return t.slice(Math.max(0, a), b < 0 ? undefined : b); },
  latex: (t) => t.replace(/^% Created.*\n/m, ''),
  ascii: (t) => t,
};

for (const [id, c] of Object.entries(fixture)) {
  test(`export 220: ${id}`, () => {
    const saved = { ...user };
    user.full = 'Test User'; user.login = 'tester';
    try {
      let got; let thrown = null;
      try { got = run[c.backend](c.text, { user: 'Test User', email: 'test@example.org', now: new Date(Date.UTC(2026, 10, 26, 9, 30)), base: 'x.org' }); } catch (e) { thrown = e; }
      if (c.want === null) assert.ok(thrown, 'Emacs reports an error here');
      else {
        assert.equal(thrown, null, thrown?.message);
        assert.equal(same(ids(part[c.backend](got))), same(c.want));
      }
    } finally { Object.assign(user, saved); }
  });
}
