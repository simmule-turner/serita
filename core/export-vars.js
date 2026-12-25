// The export variables: org-html-*, org-latex-* and org-ascii-*, the values each one takes and what it does when it is not set.
// Written from the Org manual's descriptions and results recorded from Emacs 30.1 (conformance 0.1.220, x22-v-*); no Emacs or Org source was read.

import { readForms, isSym } from './lisp-read.js';
import { show } from './lisp-lib.js';
import { emacsRegexp } from './regexp.js';

export class ExportError extends Error {}

const flag = { read: (v) => v !== null };
const on = { ...flag, dflt: true };
const off = { ...flag, dflt: false };
const fail = (takes) => { throw new Error(`Expected ${takes}`); };
const text = (dflt, what = 'a string') => ({ dflt, read: (v) => (typeof v === 'string' ? v : fail(what)) });
const count = (dflt) => ({ dflt, read: (v) => (Number.isInteger(v) && v >= 0 ? v : fail('a number of columns')) });
const oneOf = (dflt, ...names) => ({ dflt, read: (v) => { const n = v === null ? 'nil' : v === true ? 't' : isSym(v) ? v.sym : v; return names.includes(n) ? n : fail(names.join(', ')); } });
const pairs = (v, takes) => (Array.isArray(v) ? v.map((p) => (Array.isArray(p) && p.length ? [isSym(p[0]) ? p[0].sym : p[0], p.tail ?? (p.length === 2 ? p[1] : p.slice(1))] : fail(takes))) : fail(takes));
const tags = (dflt) => ({ dflt, read: (v) => (Array.isArray(v) && typeof v[0] === 'string' && typeof (v.tail ?? v[1]) === 'string' ? [v[0], v.tail ?? v[1]] : fail('a pair of strings such as ("<td%s>" . "</td>")')) });
/** A value that is a function: a name, a lambda, or a let around one; null for any other value. Whether the name has a function shows when the export calls it. */
export const exportFunction = (v) => {
  const f = v && v.quote !== undefined ? v.quote : v;
  if (isSym(f) && f.sym[0] !== ':') return { fn: f };
  return Array.isArray(f) && ['lambda', 'function', 'let', 'let*'].some((n) => isSym(f[0], n)) ? { fn: isSym(f[0], 'function') ? f[1] : f } : null;
};
/** A variable that is a function and nothing else; the documented default (as Lisp) is what the export does by itself. */
const USUAL = Object.freeze({ usual: true });
const func = (dflt) => { const own = show(readForms(dflt)[0].quote ?? readForms(dflt)[0], true); return { dflt: USUAL, read: (v) => (v === null ? { fn: { sym: 'nil' } } : show(v, true) === own ? USUAL : exportFunction(v) ?? fail('a function')) }; };
/** A variable that holds its own kind of value or a function. */
const orFunction = (rule) => ({ dflt: rule.dflt, read: (v) => exportFunction(v) ?? rule.read(v) });
const DIVS = { preamble: ['div', 'preamble'], content: ['div', 'content'], postamble: ['div', 'postamble'] };
const MARKUP = ['bold', 'code', 'italic', 'strike-through', 'underline', 'verbatim'];

/** Characters for each character set: a list from ascii, latin1 and utf-8 to characters such as ?*. */
const charLists = (v, takes) => {
  const out = {};
  if (v === null) return { ascii: [], latin1: [], 'utf-8': [] };
  for (const item of Array.isArray(v) ? v : fail(takes)) {
    const name = item?.[0]?.sym;
    if (!['ascii', 'latin1', 'utf-8'].includes(name)) fail('ascii, latin1 and utf-8, each with characters');
    out[name] = [...item.slice(1), ...(item.tail === undefined ? [] : [item.tail])].map((c) => (Number.isInteger(c) ? String.fromCodePoint(c) : isSym(c) && /^\?\\?.$/su.test(c.sym) ? [...c.sym].at(-1) : fail('characters such as ?*')));
  }
  return out;
};
// the names listings and minted have for a language that the block names otherwise (conformance 0.1.245)
const langs = (dflt) => ({ dflt, read: (v) => (v === null ? {} : Object.fromEntries(pairs(v, 'a list such as ((python "Python"))').map(([k, x]) => [k, typeof x === 'string' ? x : fail('a language and its name, such as (python "Python")')]))) });
const options = { dflt: [], read: (v) => (v === null ? [] : Array.isArray(v) ? v.map((p) => (Array.isArray(p) && typeof p[0] === 'string' ? [p[0], p.tail ?? p[1] ?? ''] : fail('pairs such as ("frame" "lines")'))) : fail('a list such as (("frame" "lines"))')) };
const byLanguage = (dflt) => ({ dflt, read: (v) => (v === null ? [] : pairs(v, 'a list such as (("en" "text"))').map(([l, x]) => [l, typeof x === 'string' ? x : fail('a language and a text')])) });
/** Rules that say which links are images: a list of a link type and a regexp for its path, in which case does not matter (conformance 0.1.252). */
const imageRules = (dflt) => ({ dflt: dflt.map(([t, re]) => [t, emacsRegexp(re, true)]), read: (v) => (v === null ? [] : pairs(v, 'a list such as (("file" . "\\\\.png\\\\\'"))').map(([t, re]) => (typeof t === 'string' && typeof re === 'string' ? [t, emacsRegexp(re, true)] : fail('a link type and a regexp')))) });
const HTML_IMAGES = "\\.\\(?:avif\\|gif\\|jpe?g\\|png\\|svg\\|webp\\)\\'";
const LATEX_IMAGES = "\\.\\(?:bmp\\|e?ps\\|gif\\|jpe?g\\|pdf\\|pgf\\|png\\|svg\\|tiff?\\|tikz\\|webp\\)\\'";
/** The options of the formula script, with the values Emacs has (conformance 0.1.252); #+HTML_MATHJAX: sets the same ones. */
export const MATHJAX_OPTIONS = Object.freeze({ path: 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js', scale: '1.0', align: 'center', indent: '0em', font: 'mathjax-modern', overflow: 'overflow', tags: 'ams', multlinewidth: '85%', tagindent: '.8em', tagside: 'right' });
// The configuration block of MathJax's own documentation (docs.mathjax.org, options of the TeX input and of the output)
const MATHJAX_TEMPLATE = `<script>
window.MathJax = {
  tex: { tags: '%TAGS', tagSide: '%TAGSIDE', tagIndent: '%TAGINDENT', ams: { multlineWidth: '%MULTLINEWIDTH' } },
  chtml: { scale: %SCALE, displayAlign: '%ALIGN', displayIndent: '%INDENT' },
  svg: { scale: %SCALE, displayAlign: '%ALIGN', displayIndent: '%INDENT' },
  output: { font: '%FONT', displayOverflow: '%OVERFLOW' }
};
</script>
<script async="async" src="%PATH"></script>`;
const sections = (...names) => names.map((n) => [`\\${n}{%s}`, `\\${n}*{%s}`]);
// the classes and their headline commands (the Org manual names the three classes; the commands are those of LaTeX)
const DEFAULT_CLASSES = [['article', '\\documentclass[11pt]{article}', ...sections('section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph')],
  ['report', '\\documentclass[11pt]{report}', ...sections('part', 'chapter', 'section', 'subsection', 'subsubsection')],
  ['book', '\\documentclass[11pt]{book}', ...sections('part', 'chapter', 'section', 'subsection', 'subsubsection')]];
// the packages by compiler, in the order Emacs writes them (conformance 0.1.220 and earlier rounds)
const DEFAULT_PACKAGES = [['utf8', 'inputenc', true, ['pdflatex']], ['T1', 'fontenc', true, ['pdflatex']], ['', 'amsmath', true, ['lualatex']], ['', 'fontspec', true, ['lualatex']], ['', 'graphicx', true], ['', 'longtable', null], ['', 'wrapfig', null], ['', 'rotating', null],
  ['normalem', 'ulem', true], ['', 'amsmath', true, ['pdflatex']], ['', 'amssymb', true, ['pdflatex']], ['', 'capt-of', null], ['', 'hyperref', null]];

/** The variables that say for every document what a word in #+OPTIONS: says for one: variable -> [the word, its default as Lisp]. */
export const OPTION_VARS = Object.freeze({
  'org-export-headline-levels': ['H', '3'], 'org-export-preserve-breaks': ['\\n', 'nil'], 'org-export-with-archived-trees': ['arch', "'headline"], 'org-export-with-author': ['author', 't'], 'org-export-with-broken-links': ['broken-links', 'nil'],
  'org-export-with-creator': ['creator', 'nil'], 'org-export-with-date': ['date', 't'], 'org-export-with-drawers': ['d', '\'(not "LOGBOOK")'], 'org-export-with-email': ['email', 'nil'],
  'org-export-with-emphasize': ['*', 't'], 'org-export-with-entities': ['e', 't'], 'org-export-with-fixed-width': [':', 't'], 'org-export-with-footnotes': ['f', 't'], 'org-export-with-latex': ['tex', 't'], 'org-export-with-planning': ['p', 'nil'],
  'org-export-with-priority': ['pri', 'nil'], 'org-export-with-properties': ['prop', 'nil'], 'org-export-with-section-numbers': ['num', 't'], 'org-export-with-smart-quotes': ["'", 'nil'], 'org-export-with-special-strings': ['-', 't'],
  'org-export-with-statistics-cookies': ['stat', 't'], 'org-export-with-sub-superscripts': ['^', 't'], 'org-export-with-tables': ['|', 't'], 'org-export-with-tags': ['tags', 't'], 'org-export-with-tasks': ['tasks', 't'],
  'org-export-with-clocks': ['c', 'nil'], 'org-export-with-timestamps': ['<', 't'], 'org-export-with-title': ['title', 't'], 'org-export-with-toc': ['toc', 't'], 'org-export-with-todo-keywords': ['todo', 't'],
});
/** A value as the word #+OPTIONS: has for it. */
export const optionWord = (v) => (v === null ? 'nil' : v === true ? 't' : Number.isInteger(v) ? String(v) : isSym(v) ? v.sym : typeof v === 'string' ? JSON.stringify(v) : Array.isArray(v) && v.length ? `(${v.map(optionWord).join(' ')})` : fail('t, nil, a number, a symbol or a list of strings'));
/** The line that stands for the option variables that are set, before the text of the document, whose own #+OPTIONS: win; '' when none is. */
export function optionLine(v) {
  const words = Object.entries(OPTION_VARS).filter(([name]) => v[name] !== null && v[name] !== undefined).map(([name, [key]]) => `${key}:${v[name]}`);
  const line = (key, list) => (list ? `#+${key}: ${list.join(' ')}\n` : '');
  return `${words.length ? `#+OPTIONS: ${words.join(' ')}\n` : ''}${line('EXCLUDE_TAGS', v['org-export-exclude-tags'])}${line('SELECT_TAGS', v['org-export-select-tags'])}`;
}
const tagList = { dflt: null, read: (v) => (v === null ? [] : Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : fail('a list of tags')) };

/** Each variable: its default and how a Lisp value is read (an error says what it takes). */
export const EXPORT_VARS = Object.freeze({
  ...Object.fromEntries(Object.entries(OPTION_VARS).map(([name]) => [name, { dflt: null, read: optionWord }])), // null: not set, so the built-in default holds
  'org-export-default-language': text('en'),
  'org-export-exclude-tags': tagList,
  'org-export-select-tags': tagList,
  'org-export-allow-bind-keywords': off,
  'org-export-global-macros': { dflt: [], read: (v) => (v === null ? [] : Array.isArray(v) ? v.map((p) => { const x = Array.isArray(p) ? p.tail ?? (p.length === 2 ? p[1] : p.slice(1)) : undefined; return Array.isArray(p) && typeof p[0] === 'string' && (typeof x === 'string' || exportFunction(x)) ? [p[0], typeof x === 'string' ? x : exportFunction(x)] : fail('macros such as ("hello" . "Hello, $1")'); }) : fail('a list of macros')) },

  'org-html-checkbox-type': oneOf('ascii', 'ascii', 'html', 'unicode'),
  'org-html-container-element': text('div'),
  'org-html-divs': { dflt: DIVS, read: (v) => { const out = { ...DIVS }; for (const [k, r] of pairs(v, 'a list such as ((content "main" "content"))')) { if (!(k in DIVS) || !Array.isArray(r) || r.length !== 2 || r.some((x) => typeof x !== 'string')) fail('preamble, content and postamble, each with an element and an id'); out[k] = r; } return out; } },
  'org-html-doctype': { dflt: 'xhtml-strict', read: (v) => (typeof v === 'string' && (/^(?:html4-(?:strict|transitional|frameset)|xhtml-(?:strict|transitional|frameset|11)|x?html5)$/.test(v) || v[0] === '<') ? v : fail('html4-strict, html4-transitional, html4-frameset, xhtml-strict, xhtml-transitional, xhtml-frameset, xhtml-11, html5, xhtml5 or a DOCTYPE line')) },
  'org-html-format-drawer-function': func('(lambda (name contents) contents)'),
  'org-html-format-headline-function': func("'org-html-format-headline-default-function"),
  'org-html-format-inlinetask-function': func("'org-html-format-inlinetask-default-function"),
  'org-html-meta-tags': { dflt: USUAL, read: (v) => { if (isSym(v) && v.sym === 'org-html-meta-tags-default') return USUAL; const f = exportFunction(v); return f ?? (v === null || Array.isArray(v) ? { tags: v ?? [] } : fail('a list of tags or a function')); } },
  'org-html-footnote-format': text('<sup>%s</sup>'),
  'org-html-footnotes-section': text('<div id="footnotes">\n<h2 class="footnotes">%s: </h2>\n<div id="text-footnotes">\n%s\n</div>\n</div>', 'a string with two %s'),
  'org-html-head-include-default-style': on,
  'org-html-inline-images': on,
  'org-html-inline-image-rules': imageRules(['file', 'http', 'https'].map((t) => [t, HTML_IMAGES])),
  'org-html-mathjax-options': { dflt: { ...MATHJAX_OPTIONS }, read: (v) => (v === null ? {} : Object.fromEntries(pairs(v, 'a list such as ((scale "0.8") (align "left"))').map(([k, x]) => [String(k), typeof x === 'string' ? x : Number.isFinite(x) ? String(x) : fail('an option and a string, such as (scale "0.8")')]))) },
  'org-html-mathjax-template': text(MATHJAX_TEMPLATE),
  'org-html-link-home': text(''),
  'org-html-link-up': text(''),
  'org-html-postamble': { dflt: 'auto', read: (v) => (v === null || v === true ? v : isSym(v) && v.sym === 'auto' ? 'auto' : typeof v === 'string' ? v : exportFunction(v) ?? fail('nil, t, auto, a string or a function')) },
  'org-html-preamble': { dflt: true, read: (v) => (v === null || v === true || typeof v === 'string' ? v : exportFunction(v) ?? fail('nil, t, a string or a function')) },
  'org-html-preamble-format': byLanguage([['en', '']]),
  'org-html-postamble-format': byLanguage([['en', '<p class="author">Author: %a (%e)</p>\n<p class="date">Date: %d</p>\n<p class="creator">%c</p>\n<p class="validation">%v</p>']]),
  'org-html-allow-name-attribute-in-anchors': off,
  'org-html-content-class': text('content'),
  'org-html-equation-reference-format': text('\\eqref{%s}'),
  'org-html-footnote-separator': text('<sup>, </sup>'),
  'org-html-head-extra': text(''),
  'org-html-home/up-format': text('<div id="org-div-home-and-up">\n <a accesskey="h" href="%s"> UP </a>\n |\n <a accesskey="H" href="%s"> HOME </a>\n</div>', 'a string with two %s'),
  'org-html-html5-elements': { dflt: 'article aside audio canvas details figcaption figure footer header menu meter nav output progress section summary video'.split(' '), read: (v) => (v === null ? [] : Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : fail('a list of strings')) },
  'org-html-html5-fancy': off,
  'org-html-metadata-timestamp-format': text('%Y-%m-%d %a %H:%M'),
  'org-html-prefer-user-labels': off,
  'org-html-self-link-headlines': off,
  'org-html-table-caption-above': on,
  'org-html-table-use-header-tags-for-first-column': off,
  'org-html-text-markup-alist': { dflt: { bold: '<b>%s</b>', code: '<code>%s</code>', italic: '<i>%s</i>', 'strike-through': '<del>%s</del>', underline: '<span class="underline">%s</span>', verbatim: '<code>%s</code>' }, read: (v) => { const out = {}; if (v === null) return out; for (const [k, f] of pairs(v, 'a list such as ((bold . "<b>%s</b>"))')) { if (!MARKUP.includes(k)) fail(MARKUP.join(', ')); if (typeof f !== 'string') fail('a format such as "<b>%s</b>"'); out[k] = f; } return out; } },
  'org-html-validation-link': { dflt: null, read: (v) => (v === null || v === true || typeof v === 'string' ? v : fail('nil, t or a string')) },
  'org-html-viewport': { dflt: [['width', 'device-width'], ['initial-scale', '1'], ['minimum-scale', ''], ['maximum-scale', ''], ['user-scalable', '']], read: (v) => (v === null ? [] : pairs(v, 'a list such as ((width "device-width"))').map(([k, x]) => [k, String(x)])) },
  'org-html-wrap-src-lines': off,
  'org-html-table-align-individual-fields': on,
  'org-html-table-data-tags': tags(['<td%s>', '</td>']),
  'org-html-table-default-attributes': { dflt: [['border', '2'], ['cellspacing', '0'], ['cellpadding', '6'], ['rules', 'groups'], ['frame', 'hsides']],
    read: (v) => { if (v === null) return []; if (!Array.isArray(v) || v.length % 2) fail('a list such as (:border "2" :rules "all")'); const out = []; for (let i = 0; i < v.length; i += 2) { if (!isSym(v[i]) || v[i].sym[0] !== ':' || typeof v[i + 1] !== 'string') fail('a list such as (:border "2" :rules "all")'); out.push([v[i].sym.slice(1), v[i + 1]]); } return out; } },
  'org-html-table-header-tags': tags(['<th scope="%s"%s>', '</th>']),
  'org-html-table-row-open-tag': orFunction(text('<tr>', 'a string or a function')),
  'org-html-table-row-close-tag': orFunction(text('</tr>', 'a string or a function')),
  'org-html-tag-class-prefix': text(''),
  'org-html-todo-kwd-class-prefix': text(''),
  'org-html-toplevel-hlevel': { dflt: 2, read: (v) => (Number.isInteger(v) && v >= 1 && v <= 6 ? v : fail('a number from 1 to 6')) },
  'org-html-with-latex': { dflt: 't', read: (v) => (v === null ? 'nil' : v === true || (isSym(v) && v.sym === 'mathjax') ? 't' : isSym(v) && v.sym === 'verbatim' ? 'verbatim' : fail('t, nil, mathjax or verbatim')) },
  'org-html-xml-declaration': { dflt: '<?xml version="1.0" encoding="%s"?>', read: (v) => { if (v === null) return ''; const own = Array.isArray(v) ? pairs(v, 'a string').find(([ext]) => ext === 'html')?.[1] ?? '' : v; return typeof own === 'string' ? own : fail('a string; an empty one leaves the line out'); } },

  'org-latex-compiler': { dflt: 'pdflatex', read: (v) => (['pdflatex', 'xelatex', 'lualatex'].includes(v) ? v : fail('"pdflatex", "xelatex" or "lualatex"')) },
  'org-latex-default-class': text('article'),
  'org-latex-format-drawer-function': func('(lambda (name contents) contents)'),
  'org-latex-format-headline-function': func("'org-latex-format-headline-default-function"),
  'org-latex-format-inlinetask-function': func("'org-latex-format-inlinetask-default-function"),
  'org-latex-classes': { dflt: DEFAULT_CLASSES, read: (v) => (Array.isArray(v) ? v.map((c) => {
    if (!Array.isArray(c) || typeof c[0] !== 'string' || typeof c[1] !== 'string') fail('a list of classes, each a name, a header and its headline commands');
    return [c[0], c[1], ...c.slice(2).map((f) => { const own = exportFunction(f); if (own) return own; const all = Array.isArray(f) ? [...f, ...(f.tail === undefined ? [] : [f.tail])] : [f]; if (all.some((x) => typeof x !== 'string') || ![1, 2, 4].includes(all.length)) fail('headline commands such as ("\\\\section{%s}" . "\\\\section*{%s}"); a function is not supported'); return all.length === 1 ? all[0] : all; })];
  }) : fail('a list of classes')) },
  'org-latex-caption-above': { dflt: ['table'], read: (v) => { if (v === null || v === true) return v ?? []; if (!Array.isArray(v)) fail('nil, t or a list'); return v.map((x) => (['table', 'image', 'src-block', 'special-block', 'math'].includes(x?.sym) ? x.sym : fail('table, image, src-block, special-block and math'))); } },
  'org-latex-default-figure-position': text('htbp'),
  'org-latex-default-footnote-command': text('\\footnote{%s%s}'),
  'org-latex-default-table-mode': oneOf('table', 'table', 'math', 'inline-math', 'verbatim'),
  'org-latex-footnote-defined-format': text('\\textsuperscript{\\ref{%s}}'),
  'org-latex-footnote-separator': text('\\textsuperscript{,}\\,'),
  'org-latex-image-default-option': text(''),
  'org-latex-image-default-scale': { dflt: '', read: (v) => (v === null ? '' : typeof v === 'string' ? v : fail('a string such as "0.7"')) },
  'org-latex-images-centered': on,
  'org-latex-inline-image-rules': imageRules(['file', 'https'].map((t) => [t, LATEX_IMAGES])),
  'org-latex-inputenc-alist': { dflt: [], read: (v) => (v === null ? [] : pairs(v, 'a list such as (("utf8" . "utf8x"))').map(([a, b]) => (typeof a === 'string' && typeof b === 'string' ? [a, b] : fail('pairs of strings')))) },
  'org-latex-listings-langs': langs({ python: 'Python', 'emacs-lisp': 'Lisp', lisp: 'Lisp', clojure: 'Lisp', c: 'C', html: 'HTML', xml: 'XML', sql: 'SQL', sqlite: 'sql', perl: 'Perl', cperl: 'Perl', ruby: 'Ruby', R: 'r', ocaml: '{[Objective]Caml}', caml: 'Caml', makefile: 'make', latex: '{[LaTeX]TeX}', tex: 'TeX', gnuplot: 'Gnuplot' }),
  'org-latex-listings-options': options,
  'org-latex-minted-langs': langs({ 'emacs-lisp': 'common-lisp', C: 'c', 'C++': 'c++', D: 'd', cperl: 'perl', R: 'r', caml: 'ocaml' }),
  'org-latex-minted-options': options,
  'org-latex-reference-command': text('\\ref{%s}'),
  'org-latex-subtitle-format': text('\\\\\\medskip\n\\large %s'),
  'org-latex-subtitle-separate': off,
  'org-latex-table-scientific-notation': { dflt: null, read: (v) => (v === null || typeof v === 'string' ? v : fail('nil or a format such as "%s\\\\times10^{%s}"')) },
  'org-latex-active-timestamp-format': text('\\textit{%s}'),
  'org-latex-inactive-timestamp-format': text('\\textit{%s}'),
  'org-latex-diary-timestamp-format': text('\\textit{%s}'),
  'org-latex-default-packages-alist': { dflt: DEFAULT_PACKAGES, read: (v) => (v === null ? [] : Array.isArray(v) && v.every((e) => typeof e === 'string' || (Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string')) ? v : fail('a list such as (("" "graphicx"))')) },
  'org-latex-default-table-environment': text('tabular'),
  'org-latex-hyperref-template': { dflt: '\\hypersetup{\n pdfauthor={%a},\n pdftitle={%t},\n pdfkeywords={%k},\n pdfsubject={%d},\n pdfcreator={%c}, \n pdflang={%L}}\n', read: (v) => (v === null ? null : typeof v === 'string' ? v : fail('nil or a string')) },
  'org-latex-image-default-height': text(''),
  'org-latex-image-default-width': text('.9\\linewidth'),
  'org-latex-prefer-user-labels': off,
  'org-latex-src-block-backend': oneOf('verbatim', 'verbatim', 'listings', 'minted'),
  'org-latex-tables-booktabs': off,
  'org-latex-tables-centered': on,
  'org-latex-text-markup-alist': { dflt: { bold: '\\textbf{%s}', code: { sym: 'protectedtexttt' }, italic: '\\emph{%s}', 'strike-through': '\\sout{%s}', underline: '\\uline{%s}', verbatim: { sym: 'protectedtexttt' } }, read: (v) => { const out = {}; if (v === null) return out; for (const [k, f] of pairs(v, 'a list such as ((code . verb))')) { if (!MARKUP.includes(k)) fail(MARKUP.join(', ')); const how = isSym(f) ? f.sym : f; if (typeof f !== 'string' && !(['code', 'verbatim'].includes(k) && (how === 'verb' || how === 'protectedtexttt'))) fail('a format such as "\\\\textbf{%s}"'); out[k] = isSym(f) ? { sym: how } : f; } return out; } },
  'org-latex-title-command': text('\\maketitle'),
  'org-latex-toc-command': { dflt: '\\tableofcontents\n\n', read: (v) => (v === null ? '' : typeof v === 'string' ? v : fail('nil or a string')) },

  'org-ascii-bullets': { dflt: {}, read: (v) => charLists(v, 'a list such as ((ascii ?* ?+ ?-))') },
  'org-ascii-caption-above': off,
  'org-ascii-format-drawer-function': func('(lambda (name contents width) contents)'),
  'org-ascii-format-inlinetask-function': func("'org-ascii-format-inlinetask-default"),
  'org-ascii-global-margin': count(0),
  'org-ascii-paragraph-spacing': { dflt: 'auto', read: (v) => (isSym(v) && v.sym === 'auto' ? 'auto' : Number.isInteger(v) && v >= 0 ? v : fail('auto or a number of blank lines')) },
  'org-ascii-underline': { dflt: {}, read: (v) => charLists(v, 'a list such as ((ascii ?= ?~ ?-))') },
  'org-ascii-headline-spacing': { dflt: [1, 2], read: (v) => { if (v === null) return null; const b = v?.tail ?? v?.[1]; return Array.isArray(v) && Number.isInteger(v[0]) && Number.isInteger(b) && v[0] >= 0 && b >= 0 ? [v[0], b] : fail('a pair such as (1 . 2)'); } },
  'org-ascii-indented-line-width': { dflt: 0, read: (v) => (v === null ? 0 : count(0).read(v)) },
  'org-ascii-inner-margin': count(2),
  'org-ascii-links-to-notes': on,
  'org-ascii-inlinetask-width': count(30),
  'org-ascii-list-margin': count(0),
  'org-ascii-quote-margin': count(6),
  'org-ascii-text-width': { dflt: 72, read: (v) => (Number.isInteger(v) && v >= 20 ? v : fail('a number of columns, 20 or more')) },
  'org-ascii-verbatim-format': text("`%s'"),
});

const plain = (v) => { if (typeof v === 'bigint') return Number(v); if (!Array.isArray(v)) return v; const out = v.map(plain); if (v.tail !== undefined) out.tail = plain(v.tail); return out; };
/** One variable's value from its Lisp value; an error says what it takes. */
export const readExportVar = (name, value) => { const v = EXPORT_VARS[name].read(plain(value && value.quote !== undefined ? value.quote : value)); return v?.fn ? { ...v, name } : v; };

/** The export settings in force. `get(name)` gives a variable's value as Lisp text, or nothing for its default. */
export function exportVars(get = () => null) {
  const out = {};
  for (const [name, { dflt }] of Object.entries(EXPORT_VARS)) { const t = get(name); if (t === undefined || t === null || t === '') out[name] = dflt; else { out[name] = readExportVar(name, readForms(t, { integers: true })[0]); (out.source ??= {})[name] = /^['("0-9]|^(?:nil|t)$/.test(t) ? t.replace(/^\((?!lambda|let|function)/, "'(") : `'${t}`; } }
  out.inlineTasks = /(?:^|[\s(])org-inlinetask(?=[\s)]|$)/.test(get('org-modules') ?? ''); // the module has to be on, as in Emacs
  return out;
}
export const DEFAULT_EXPORT_VARS = Object.freeze(exportVars());

/** Puts values in the %s places of a format, one after the other; %% is a percent sign. */
export const fillIn = (format, ...values) => { let i = 0; return format.replace(/%%|%s/g, (m) => (m === '%%' ? '%' : String(values[i++] ?? ''))); };
/** The scripts that show the formulas of a page: the template with the options in it, the document's own #+HTML_MATHJAX: lines last. */
export function mathjaxScript(v, lines = []) {
  const set = { ...MATHJAX_OPTIONS };
  const put = (k, x) => { if (k in MATHJAX_OPTIONS) set[k] = k === 'scale' ? mathScale(x) : k === 'font' && x === 'TeX' ? 'mathjax-tex' : x; };
  for (const [k, x] of Object.entries(v['org-html-mathjax-options'])) put(k, x);
  for (const l of lines) for (const m of l.matchAll(/(?:^|\s)([a-z]+):[ \t]+(\S+)/g)) put(m[1], m[2]);
  return v['org-html-mathjax-template'].replace(/%([A-Z]+)/g, (m, k) => set[k.toLowerCase()] ?? m);
}
/** A size as MathJax takes it: 80 and 80% are 0.8 (conformance 0.1.252). */
const mathScale = (x) => { const n = parseFloat(x); return Number.isFinite(n) && (/%$/.test(x) || n >= 10) ? String(n / 100) : x; };

/** Puts named values in a format: %a, %t and so on; a letter that has none stays. */
export const fillNamed = (format, values) => format.replace(/%([%A-Za-z])/g, (m, c) => (c === '%' ? '%' : values[c] ?? m));
