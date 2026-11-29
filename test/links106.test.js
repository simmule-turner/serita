// Broken links, other link types, links inside code, included files and macros against Emacs 30.1 / Org 9.7.11 (fixture emacs-export-links106.json, conformance v0.1.106).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { exportAscii } from '../core/export-ascii.js';
import { exportHtml } from '../core/export-html.js';
import { exportLatex } from '../core/export-latex.js';

const fixture = JSON.parse(fs.readFileSync(new URL('./fixtures/emacs-export-links106.json', import.meta.url), 'utf8'));
const files = {
  '/tmp/a106.org': '* AA\n#+INCLUDE: "b106.org"\n', '/tmp/sub106/b106.org': '* BB\n#+INCLUDE: "c106.org"\n', '/tmp/sub106/c106.org': '* CC\ntext\n',
  '/tmp/b106.org': '* BB top\n', '/tmp/c106.org': '* CC top\n', '/tmp/set106.org': '#+TITLE: S\n',
};
const run = { html: exportHtml, ascii: exportAscii, latex: exportLatex };
const norm = (s) => s.replace(/org[0-9a-f]{7}/g, 'ORG').replace(/\s+$/, '').replace(/oracle\w{6}\.org/g, 'FILE');
// Cases the oracle could not run (mark was given as a variable name, not a symbol) or that need parts not built yet.
const SKIP = new Set(['bl-html-mark', 'bl-ascii-mark', 'bl-latex-mark', 'inc-badsearch', 'inc-relative']);

for (const [id, c] of Object.entries(fixture)) {
  if (SKIP.has(id)) continue;
  test(`links106: ${id}`, () => {
    const input = c.bl && c.bl !== 'nil' ? `#+OPTIONS: broken-links:${c.bl}\n${c.input}` : c.input;
    const opts = { body: c.body, user: 'simmuleturner', now: new Date('2026-11-28'), readFile: (p) => files[p], base: '/tmp/oracle6VCTo8.org', modified: new Date('2026-06-01') };
    let got;
    try { got = run[c.be](input, opts); } catch (e) { got = `ERR:${e.message}`; }
    const err = /^\(\(err /.exec(c.result);
    if (err) {
      const want = /\((?:user-)?error "((?:[^"\\]|\\.)*)"/s.exec(c.result)[1].replace(/\\"/g, '"');
      assert.equal(got, `ERR:${want}`);
      return;
    }
    assert.equal(norm(got), norm(c.out));
  });
}
