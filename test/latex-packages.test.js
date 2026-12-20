import test from 'node:test';
import assert from 'node:assert/strict';
import { loadInit } from '../core/init.js';
import { exportLatex } from '../core/export-latex.js';

const init = (src) => loadInit({ file: 'init.el', read: async () => src, trusted: async () => true });
const lines = (packages, extra = {}) => exportLatex('#+LATEX_HEADER: \\usepackage{booktabs}\n* A\nbody\n', { packages, now: new Date(2026, 0, 1), ...extra }).split('\n');

test('add-to-list inside with-eval-after-load sets org-latex-packages-alist', async () => {
  const r = await init(`(with-eval-after-load 'ox-latex\n  (add-to-list 'org-latex-packages-alist '("document" "ragged2e" t)))`);
  assert.deepEqual(r.report, []);
  assert.equal(r.settings['org-latex-packages-alist'], '("document" "ragged2e" t)');
});

test('the packages follow the default packages and come before #+LATEX_HEADER', async () => {
  const l = lines('("document" "ragged2e" t)');
  const at = (x) => l.indexOf(x);
  assert.ok(at('\\usepackage{hyperref}') < at('\\usepackage[document]{ragged2e}'));
  assert.ok(at('\\usepackage[document]{ragged2e}') < at('\\usepackage{booktabs}'));
});

test('a cell without options, a string, and a compilers list', () => {
  const l = lines('("" "microtype") "\\\\usepackage{xcolor}" ("" "only-xe" nil ("xelatex"))');
  assert.ok(l.includes('\\usepackage{microtype}'));
  assert.ok(l.includes('\\usepackage{xcolor}'));
  assert.ok(!l.includes('\\usepackage{only-xe}'));
  assert.ok(lines('("" "only-xe" nil ("xelatex"))', {}).every((x) => x !== '\\usepackage{only-xe}'));
});

test('several add-to-list calls put the newest entry first, as in Emacs', async () => {
  const r = await init(`(add-to-list 'org-latex-packages-alist '("" "a"))\n(add-to-list 'org-latex-packages-alist '("" "b"))`);
  assert.equal(r.settings['org-latex-packages-alist'], '("" "b") ("" "a")');
});

test('setq works and a bad entry is reported', async () => {
  assert.equal((await init(`(setq org-latex-packages-alist '(("document" "ragged2e")))`)).settings['org-latex-packages-alist'], '("document" "ragged2e")');
  assert.match((await init(`(setq org-latex-packages-alist '(1))`)).report[0].message, /Expected/);
});

test('with-eval-after-load runs only for a feature Serita has', async () => {
  const r = await init(`(with-eval-after-load 'ox-nothing (setq org-html-head "NO"))\n(with-eval-after-load 'ox-html (setq org-html-head "<b>"))`);
  assert.deepEqual(r.report, []);
  assert.equal(r.settings['org-html-head'], '<b>');
});
