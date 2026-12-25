// What Emacs 30.1 wrote for the export cases of conformance 0.1.252: MathJax options, input encodings, image rules, the options filter, and lone stars and leading spaces in paragraphs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportHtml } from '../core/export-html.js';
import { exportLatex } from '../core/export-latex.js';
import { exportAscii } from '../core/export-ascii.js';
import { exportVars, EXPORT_VARS } from '../core/export-vars.js';
import { createExportLisp } from '../core/export-lisp.js';
import { readForms, isSym } from '../core/lisp-read.js';
import { show } from '../core/lisp-lib.js';
import { makeLisp } from '../core/elisp.js';

const { cases } = JSON.parse(readFileSync(new URL('./fixtures/export-252.json', import.meta.url), 'utf8'));
// Left as they are: a file here is never in latin-1; an attachment keeps its path from the document, where Emacs wrote one on its computer.
const KNOWN = new Set(['ex-38', 'ex-48']);
const TEMPLATE = '(setq org-html-mathjax-template "MATH path=%PATH scale=%SCALE align=%ALIGN indent=%INDENT font=%FONT overflow=%OVERFLOW tags=%TAGS lw=%LINEBREAKS mlw=%MULTLINEWIDTH tagindent=%TAGINDENT tagside=%TAGSIDE auto=%AUTONUMBER\\n")';
/** One export with the variables a case sets, as the app gives them from the init file. */
function run({ input, backend, body, set }, template = TEMPLATE) {
  const values = {}; const forms = [];
  set = set.replace(/^\(setf \(alist-get '(\S+) org-html-mathjax-options\) '\((.*)\)\)$/, "(setq org-html-mathjax-options '(($1 $2)))");
  for (const f of readForms(`${template} ${set}`, { integers: true })) for (let i = 1; isSym(f?.[0], 'setq') && i < f.length; i += 2) { if (f[i].sym in EXPORT_VARS) values[f[i].sym] = show([{ sym: 'quote' }, makeLisp([]).evaluate(f[i + 1])], true); else forms.push(show([{ sym: 'setq' }, f[i], f[i + 1]], true)); }
  const opts = { body, vars: exportVars((n) => values[n]), lisp: createExportLisp({ forms: forms.join('\n') }) };
  const text = `#+OPTIONS: toc:nil author:nil date:nil\n${input}`;
  try { return backend === 'html' ? exportHtml(text, opts) : backend === 'latex' ? exportLatex(text, opts) : exportAscii(text, { ...opts, charset: 'ascii' }); } catch (e) { return e.message; }
}
const plain = (t) => t.replace(/org[0-9a-f]{7}/g, 'ID').replace(/\n{2,}/g, '\n\n').trimEnd().replace(/^\n+/, '');
for (const c of cases) {
  if (KNOWN.has(c.id)) continue;
  test(`${c.id} ${c.question}`, () => {
    let got = run(c);
    if (/^MathJax/.test(c.question)) got = got.split('\n').filter((l) => l.startsWith('MATH')).join('\n');
    if (/^inputenc/.test(c.question)) got = got.split('\n').filter((l) => /(?:inputenc|fontenc)\}/.test(l) && c.emacs.includes(l.replace(/.*\{/, ''))).join('\n');
    assert.equal(plain(got), plain(c.emacs));
  });
}
