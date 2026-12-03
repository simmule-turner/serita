// The export gate of SPEC section 12: the export sample file produces every format.
// This checks that each exporter accepts examples/export.org and writes the parts that file shows; the formats' exact output is
// checked against Emacs in the other export tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { exportHtml } from '../core/export-html.js';
import { exportAscii } from '../core/export-ascii.js';
import { exportLatex } from '../core/export-latex.js';
import { exportSlides } from '../core/export-slides.js';
import { exportIcs } from '../core/export-ics.js';
import { exportVcard, importVcf } from '../core/vcard.js';

const sample = fs.readFileSync(new URL('../examples/export.org', import.meta.url), 'utf8');
const now = new Date('2026-12-02T12:00:00Z');
const readFile = () => undefined;
const TITLE = /^#\+TITLE:\s*(.+)$/m.exec(sample)?.[1];

test('the export sample has a title and a table to look for', () => {
  assert.ok(TITLE);
  assert.match(sample, /\| Apple \|/);
});
test('HTML: a page with the title and the table', () => {
  const out = exportHtml(sample, { now, readFile });
  assert.match(out, /<html/);
  assert.ok(out.includes(TITLE.replace(/&/g, '&amp;')));
  assert.match(out, /<table/);
  assert.match(out, /Apple/);
});
test('plain text: the title and the table rows', () => {
  const out = exportAscii(sample, { now, readFile });
  assert.ok(out.toLowerCase().includes(TITLE.toLowerCase()));
  assert.match(out, /Apple/);
  assert.match(out, /This line is copied as it is into the plain text export\./);
});
test('LaTeX: a document with the table', () => {
  const out = exportLatex(sample, { now, readFile });
  assert.match(out, /\\begin\{document\}/);
  assert.match(out, /\\begin\{tabular\}|\\begin\{longtable\}/);
  assert.match(out, /Apple/);
});
test('slides: a page with at least one slide', () => {
  const out = exportSlides(sample, { now, readFile });
  assert.match(out, /<section class="slide/);
});
test('iCalendar: the event and the task the sample describes', () => {
  const out = exportIcs(sample, { now, readFile, name: 'export.org' });
  assert.match(out, /BEGIN:VCALENDAR/);
  assert.match(out, /BEGIN:VEVENT/);
  assert.match(out, /SUMMARY:Dentist/);
});
test('vCard: the contact in the sample becomes a card, and reads back', () => {
  const vcf = exportVcard(sample, { style: 'flat' });
  assert.match(vcf, /BEGIN:VCARD/);
  assert.match(vcf, /FN:Ada Lovelace/);
  assert.match(importVcf(vcf, { style: 'flat' }), /\* Ada Lovelace/);
});
