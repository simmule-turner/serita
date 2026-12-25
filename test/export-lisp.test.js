// Lisp functions in exports: settings that are functions, filters, hooks, link types and macros, against Emacs 30.1 (conformance 0.1.247).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportHtml } from '../core/export-html.js';
import { exportLatex } from '../core/export-latex.js';
import { exportAscii } from '../core/export-ascii.js';
import { EXPORT_VARS, exportVars } from '../core/export-vars.js';
import { createExportLisp } from '../core/export-lisp.js';
import { editScope } from '../core/export-common.js';
import { loadInit, printLisp } from '../core/init.js';
import { makeLisp } from '../core/elisp.js';
import { readForms } from '../core/lisp-read.js';

const { helpers, docs, plain, rows } = JSON.parse(readFileSync(new URL('./fixtures/export-lisp-247.json', import.meta.url), 'utf8'));
const run = { html: exportHtml, latex: exportLatex, ascii: exportAscii };
const numbered = (s) => { const seen = {}; let k = 0; return s.replace(/org[0-9a-f]{7}/g, (m) => (seen[m] ??= `ID${++k}`)); };

/** Exports a document with settings written as Lisp: "(VARIABLE VALUE) ...", or (xl FORM) for a form that is run. */
function withSettings(set, backend, text, body = true) {
  const vars = {};
  let forms = helpers;
  for (const { form, start, end } of readForms(set, { spans: true })) {
    const name = form[0].sym;
    const value = set.slice(start, end).replace(/^\(\S+\s+/, '').replace(/\)$/, '');
    if (name === 'xl') forms += `\n${value}`;
    else if (name in EXPORT_VARS) vars[name] = value.startsWith('(list') ? `'${printLisp(makeLisp([]).evaluate(readForms(value)[0]))}` : value;
    else forms += `\n(setq ${name} ${value})`;
  }
  const lisp = createExportLisp({ functions: '(defun org-element-type (x) (car x))', forms });
  lisp.begin(backend);
  const t = lisp.hasProcessing() ? lisp.beforeProcessing(text) : text;
  return numbered(run[backend](t, { user: 'Test User', email: 'test@example.org', now: new Date('2026-12-24T05:05:00Z'), body, lisp, vars: exportVars((n) => (n === 'org-modules' ? 'org-inlinetask' : vars[n])) }));
}
const answer = (r) => { const out = []; const lines = plain[`${r.be},${r.doc}`].split('\n'); let at = 0; for (const [from, gone, added] of r.diff) { out.push(...lines.slice(at, from), ...added); at = from + gone; } return [...out, ...lines.slice(at)].join('\n'); };

for (const [k, r] of rows.entries()) {
  test(`Lisp in an export as Emacs has it, ${k + 1}: ${r.be} ${r.set.slice(0, 90)}`, () => {
    if (r.err) assert.throws(() => withSettings(r.set, r.be, docs[r.doc], r.body), (e) => { assert.equal(e.message, r.err); return true; });
    else assert.equal(`${withSettings(r.set, r.be, docs[r.doc]).trimEnd()}\n`, answer(r));
  });
}

test('preamble, postamble and meta tags take functions', () => {
  const page = (set) => withSettings(set, 'html', '#+TITLE: The /title/\ntext\n', false);
  assert.match(page('(org-html-preamble (lambda (info) "PRE\\n\\n"))'), /<div id="preamble" class="status">\nPRE\n<\/div>/);
  assert.doesNotMatch(page('(org-html-postamble (lambda (info) nil))'), /id="postamble"/);
  assert.match(page('(org-html-postamble (lambda (info) (plist-get info :email)))'), /<div id="postamble" class="status">\ntest@example\.org\n<\/div>/);
  const tags = page('(org-html-meta-tags (lambda (info) (list (list "name" "t" (org-export-data (plist-get info :title) info)))))');
  assert.match(tags, /<meta name="t" content="The &lt;i&gt;title&lt;\/i&gt;" \/>/);
  assert.doesNotMatch(tags, /name="author"/);
  assert.match(tags, /<h1 class="title">The <i>title<\/i><\/h1>/);
});

test('what an export cannot do with Lisp stops it by name', () => {
  assert.throws(() => withSettings('(org-export-filter-parse-tree-functions (list (lambda (tree b i) tree)))', 'html', 'x\n'), /org-export-filter-parse-tree-functions/);
  assert.throws(() => withSettings('(org-export-before-parsing-hook (list (lambda (b) (org-publish-all))))', 'html', 'x\n'), /org-publish-all/);
});

test('an options filter changes the title, the options and the export variables, and the functions after it see that', () => {
  const out = withSettings('(org-export-filter-options-functions (list (lambda (o b) (plist-put (plist-put (plist-put o :title "New") :with-todo-keywords nil) :html-container "section")))) (org-html-format-headline-function (lambda (todo type pri text tags info) (concat text "/" (plist-get info :title))))', 'html', '#+TITLE: Old\n* TODO One\n');
  assert.match(out, /<section id="outline-container/);
  assert.doesNotMatch(out, /TODO/);
  assert.match(out, /One\/New/);
});

test('a function before an export goes through the headings', () => {
  const hook = '(org-export-before-processing-functions (list (lambda (b) (org-map-entries (lambda () (let ((e (org-entry-get nil "EFFORT"))) (when e (org-edit-headline (format "%s (%s)" (org-get-heading t t t t) e)))))))))';
  const out = withSettings(hook, 'ascii', '* One\n:PROPERTIES:\n:EFFORT: 1:00\n:END:\n* Two\n');
  assert.match(out, /One \(1:00\)/);
  assert.match(out, /Two\n/);
});

test('a function before an export works on the part that is exported', () => {
  const text = '* One\na\n* Two\nb\n** Sub\nc\n* Three\n';
  const add = (t) => `#+OPTIONS: toc:nil\n${t.replace('b', 'B')}`;
  assert.deepEqual(editScope(text, { subtree: 2 }, add), { text: '* One\na\n#+OPTIONS: toc:nil\n* Two\nB\n** Sub\nc\n* Three\n', subtree: 3, visible: null });
  assert.deepEqual(editScope(text, { subtree: 2, visible: new Set([0, 2, 3, 6]) }, (t) => t), { text: '* One\n* Two\nb\n* Three', subtree: 1, visible: null });
});

test('the init file’s functions, hooks, filters and link types reach the export', async () => {
  const init = `(defun my-head (todo type pri text tags info) (concat "<<" text ">>"))
(setq org-html-format-headline-function 'my-head)
(defvar my-count 3)
(setq my-count 4)
(add-hook 'org-export-before-processing-hook (lambda (b) (goto-char (point-max)) (insert "Added by the hook.\\n")))
(add-to-list 'org-export-filter-bold-functions (lambda (s b i) (concat (number-to-string my-count) s)))
(org-link-set-parameters "yt" :export (lambda (path desc backend) (format "[%s|%s]" path desc)))
(setq org-html-format-drawer-function (let ((k 0)) (lambda (name contents) (setq k (1+ k)) (format "%d %s" k name))))
(add-to-list 'org-latex-classes '("mine" "\\\\documentclass{mine}" ("\\\\a{%s}" . "\\\\a*{%s}")))
(setq org-export-global-macros (list (cons "g" (lambda (x) (upcase x)))))
`;
  const r = await loadInit({ file: 'init.el', read: async () => init, trusted: async () => true });
  assert.deepEqual(r.report, []);
  const lisp = createExportLisp({ functions: r.functions, forms: r.exports });
  lisp.begin('html');
  const text = lisp.beforeProcessing('* Head\n*b* {{{g(me)}}} yt:abc [[yt:x][D]]\n:A:\na\n:END:\n:B:\nb\n:END:\n');
  const out = exportHtml(text, { body: true, lisp, vars: exportVars((n) => r.settings[n]) });
  assert.match(out, /<<Head>>/);
  assert.match(out, /4<b>b<\/b> ME \[abc\|nil\] \[x\|D\]/);
  assert.match(out, /1 A[\s\S]*2 B/);
  assert.match(out, /Added by the hook\./);
  assert.match(exportLatex('* H\n', { body: true, vars: exportVars((n) => (n === 'org-latex-default-class' ? '"mine"' : r.settings[n])) }), /\\a\{H\}/);
  assert.match(exportLatex('* H\n', { body: true, vars: exportVars((n) => r.settings[n]) }), /\\section\{H\}/, 'the classes Emacs has stay');
});
