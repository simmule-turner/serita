// The words an export writes itself, in the language of #+LANGUAGE (core/dictionary.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { translate } from '../core/dictionary.js';
import { updateBlock } from '../core/clocktable.js';
import { exportLatex } from '../core/export-latex.js';
import { exportHtml } from '../core/export-html.js';
import { exportAscii } from '../core/export-ascii.js';

const LANGUAGES = 'ar ca cs da de eo es et fa fi fr hu is it ja nl no nb nn pl pt pt_BR ro ru sl sv tr uk zh-CN zh-TW'.split(' ');
const KEYS = ['Author', 'Date', 'Created', 'Table of Contents', 'List of Tables', 'List of Listings', 'Table', 'Figure', 'Listing', 'Equation', 'Footnotes', 'References', 'See section %s', 'See table %s', 'See figure %s', 'See listing %s',
  'Continued from previous page', 'Continued on next page', 'Unknown reference', 'Table %d:', 'Figure %d:', 'Listing %d:'];

test('every language has every word, with its place for a number', () => {
  for (const lang of LANGUAGES) for (const key of KEYS) {
    const w = translate(key, lang, 'utf-8');
    assert.ok(w !== '' && w === w.trim() && !w.includes('|'), `${lang} ${key}`);
    assert.equal((w.match(/%[sd]/g) ?? []).join(), (key.match(/%[sd]/g) ?? []).join(), `${lang} ${key}`);
    assert.match(translate(key, lang, 'ascii'), /^[\x20-\x7e]+$/); assert.match(translate(key, lang, 'latin-1'), /^[\x20-\xff]+$/);
  }
  assert.notEqual(translate('Table of Contents', 'pt', 'utf-8'), 'Table of Contents');
});

test('letters that an encoding does not have are written as the language does', () => {
  assert.equal(translate('Footnotes', 'de', 'utf-8'), 'Fußnoten'); assert.equal(translate('Footnotes', 'de', 'latin-1'), 'Fußnoten'); assert.equal(translate('Footnotes', 'de', 'ascii'), 'Fussnoten');
  assert.equal(translate('Table of Contents', 'fi', 'ascii'), 'Sisallysluettelo'); assert.equal(translate('Table of Contents', 'ru', 'ascii'), 'Table of Contents');
  assert.equal(translate('Table %d:', 'fr', 'utf-8'), 'Tableau %d :'); assert.equal(translate('%e %n: %c', 'fr', 'utf-8'), '%e %n : %c');
});

test('a language that is not here, or a name of JavaScript, gives English', () => {
  for (const lang of ['xx', 'en', '', 'constructor']) assert.equal(translate('Footnotes', lang, 'utf-8'), 'Footnotes');
});

test('the words show in exports', () => {
  const t = '#+LANGUAGE: es\n#+AUTHOR: Ana\n* Uno\n#+CAPTION: Datos\n| a |\n\nTexto[fn:1]\n\n[fn:1] Nota\n';
  const page = exportHtml(t); assert.match(page, /<h2>Índice<\/h2>/); assert.match(page, />Notas al pie de página/); assert.match(page, /Tabla 1:/);
  const more = exportHtml('#+LANGUAGE: fr\n#+CAPTION: Un\n#+begin_src sh\nls\n#+end_src\n\n#+CAPTION: Deux\n[[file:a.png]]\n'); assert.match(more, /Programme 1 :/); assert.match(more, /Figure 1 :/);
  assert.match(exportAscii(t), /^Indice\n______$/m);
});

test('a clock table has its words in the language of :lang, and the PDF its language by its ISO 639 name', () => {
  const text = '* A\nCLOCK: [2026-11-26 Thu 08:00]--[2026-11-26 Thu 09:00] =>  1:00\n#+BEGIN: clocktable :lang "de"\n#+END:\n';
  const made = updateBlock(text, 2, { fileName: '/tmp/a.org', now: new Date(2026, 11, 2, 17, 1), durationFormat: 'h:mm' }).text;
  assert.match(made, /^#\+CAPTION: Zeitübersicht vom \[2026-12-02 /m);
  assert.match(made, /^\| Überschrift +\| Zeit +\|$/m);
  assert.match(made, /^\| \*Gesamtzeit\* +\| \*1:00\* \|$/m);
  for (const [code, name] of [['pt', 'Portuguese'], ['pt-br', 'Portuguese'], ['hu', 'Hungarian'], ['sl', 'Slovenian']]) assert.ok(exportLatex(`#+LANGUAGE: ${code}\n* A\n`).includes(`pdflang={${name}}`), code);
});
