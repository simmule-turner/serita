// Head lines and the print layouts of the HTML and LaTeX exports. These two are Serita's own additions (Emacs has #+HTML_HEAD but no print option), so the expected text is written here, not taken from the oracle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportHtml, PRINT_STYLE } from '../core/export-html.js';
import { exportLatex } from '../core/export-latex.js';

const head = (html) => html.slice(html.indexOf('<meta name="generator"'), html.indexOf('</head>'));

test('html: #+HTML_HEAD lines replace the head setting and #+HTML_HEAD_EXTRA lines follow', () => {
  const out = exportHtml('#+HTML_HEAD: <b>one</b>\n#+HTML_HEAD: <b>two</b>\n#+HTML_HEAD_EXTRA: <b>extra</b>\n* A\n', { head: '<b>setting</b>' });
  assert.match(head(out), /<b>one<\/b>\n<b>two<\/b>\n<b>extra<\/b>\n/);
  assert.ok(!out.includes('setting'));
  assert.ok(!/<body>[\s\S]*HTML_HEAD/.test(out));
});

test('html: an #+HTML_HEAD line inside a block is text, not a head line', () => {
  const out = exportHtml('#+HTML_HEAD: <b>real</b>\n* A\n#+begin_example\n#+HTML_HEAD: <b>shown</b>\n#+end_example\n');
  assert.ok(head(out).includes('<b>real</b>') && !head(out).includes('shown'));
});

test('html: the head setting is used when the document has no #+HTML_HEAD', () => {
  assert.match(head(exportHtml('* A\n', { head: '<b>setting</b>' })), /<b>setting<\/b>/);
  assert.ok(!head(exportHtml('* A\n')).includes('<b>'));
});

test('html: print puts paged.js and the page style in the head, and print:t does the same', () => {
  for (const [text, opts] of [['* A\n', { print: true }], ['#+OPTIONS: print:t\n* A\n', {}]]) {
    const h = head(exportHtml(text, { ...opts, pagedJs: 'var p="</script>";' }));
    assert.ok(h.includes('<script>var p="<\\/script>";</script>'));
    assert.ok(h.includes(PRINT_STYLE));
  }
  assert.throws(() => exportHtml('* A\n', { print: true }), /paged\.js/);
});

const table = '| Key | What it does |\n|-----+--------------|\n| a | b |\n| long-identifier-name | text |\n';

test('latex: the default layout is unchanged by the print code', () => {
  const out = exportLatex(`${table}\n#+begin_example\nx\n#+end_example\n`);
  assert.match(out, /\\usepackage\[T1\]\{fontenc\}/);
  assert.match(out, /\\begin\{tabular\}\{ll\}/);
  assert.match(out, /\\begin\{verbatim\}/);
  assert.ok(!out.includes('geometry'));
});

test('latex: print layout sets margins and fonts, wraps tables and code, and breaks code words', () => {
  const out = exportLatex(`#+LATEX_CLASS: report\n${table}\n#+begin_example\nx\n#+end_example\n\nSee ~org-complete-tags-always-offer~.\n`, { print: true });
  assert.match(out, /^% Intended LaTeX compiler: xelatex$/m);
  assert.match(out, /\\documentclass\[11pt\]\{article\}/);
  assert.match(out, /\\usepackage\[margin=1in\]\{geometry\}/);
  assert.match(out, /\\usepackage\{fontspec\}/);
  assert.ok(!out.includes('inputenc'));
  assert.match(out, /\\begin\{longtable\}\{>\{\\raggedright\\arraybackslash\}p\{\\dimexpr [0-9.]+\\linewidth-2\\tabcolsep\\relax\}/);
  assert.match(out, /\\endfirsthead[\s\S]*\\endhead/);
  assert.match(out, /\\begin\{Verbatim\}\nx\n\\end\{Verbatim\}/);
  assert.match(out, /\\texttt\{org-\\allowbreak\{\}complete-\\allowbreak\{\}tags-/);
});

test('latex: print:t in the document turns the layout on; a table with :align keeps it', () => {
  assert.match(exportLatex('#+OPTIONS: print:t\n* A\ntext\n'), /geometry/);
  const out = exportLatex(`#+ATTR_LATEX: :align lr\n${table}`, { print: true });
  assert.match(out, /\\begin\{tabular\}\{lr\}/);
});
