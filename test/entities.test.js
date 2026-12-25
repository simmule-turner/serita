// The entity table, which is made from HTML 4's names, Unicode and LaTeX's commands (core/entities.js): what each form is for a sample of every kind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTITIES } from '../core/entities.js';
import { exportHtml } from '../core/export-html.js';
import { exportLatex } from '../core/export-latex.js';
import { exportAscii } from '../core/export-ascii.js';

test('each kind of name in every form', () => {
  const rows = [ // name, character, HTML, LaTeX, mathematics, ASCII
    ['alpha', 'α', '&alpha;', '\\alpha', true, 'alpha'], ['Alpha', 'Α', '&Alpha;', 'A', false, 'Alpha'], ['varsigma', 'ς', '&sigmaf;', '\\varsigma', true, 'sigma'],
    ['eacute', 'é', '&eacute;', "\\'{e}", false, 'e'], ['uuml', 'ü', '&uuml;', '\\"{u}', false, 'ue'], ['Scaron', 'Š', '&Scaron;', '\\v{S}', false, 'S'], ['amacr', 'ā', '&#257;', '\\={a}', false, 'a'], ['szlig', 'ß', '&szlig;', '\\ss{}', false, 'ss'],
    ['rarr', '→', '&rarr;', '\\rightarrow', true, '->'], ['to', '→', '&rarr;', '\\to', true, '->'], ['le', '≤', '&le;', '\\le', true, '<='], ['isin', '∈', '&isin;', '\\in', true, '[element of]'], ['nexists', '∄', '&#8708;', '\\nexists', true, '[there does not exist]'],
    ['copy', '©', '&copy;', '\\textcopyright{}', false, '(c)'], ['mdash', '—', '&mdash;', '---', false, '--'], ['euro', '€', '&euro;', '\\texteuro{}', false, 'EUR'], ['amp', '&', '&amp;', '\\&', false, '&'], ['tilde', '~', '~', '\\textasciitilde{}', false, '~'],
    ['sin', 'sin', 'sin', '\\sin', true, 'sin'], ['check', '✓', '&#10003;', '\\checkmark', true, '[check mark]'], ['spades', '♠', '&spades;', '\\spadesuit', true, 'spades'],
    ['_   ', '\u2002\u2002\u2002', '&ensp;&ensp;&ensp;', '\\hspace*{1.5em}', false, '   '],
  ];
  for (const [name, utf8, html, latex, math, ascii] of rows) { const e = ENTITIES[name]; assert.deepEqual([e.utf8, e.html, e.latex, e.math, e.ascii], [utf8, html, latex, math, ascii], name); }
  assert.equal(ENTITIES.eacute.latin1, 'é'); assert.equal(ENTITIES.euro.latin1, 'EUR'); assert.equal(ENTITIES.copy.texinfo, '@copyright{}'); assert.equal(ENTITIES.alpha.texinfo, 'α');
});

test('every name has every form, in the letters the form allows', () => {
  const all = Object.entries(ENTITIES);
  assert.equal(all.length, 412);
  for (const [name, e] of all) {
    for (const f of ['latex', 'html', 'texinfo', 'utf8', 'ascii', 'latin1']) assert.ok(typeof e[f] === 'string' && !/undefined|null/.test(e[f]), `${name} ${f}`);
    assert.match(e.ascii, /^[\x20-\x7e]*$/, name); assert.match(e.latin1, /^[\x20-\x7e\xa0-\xff]*$/, name); assert.match(e.html, /^[\x20-\x7e]*$/, name); assert.match(e.latex, /^[\x20-\x7e]*$/, name);
    assert.ok(!/[<>]|&(?!#?\w+;)/.test(e.html), name);
  }
});

test('entities in exports', () => {
  const t = 'A \\alpha{}s \\rarr \\copy{} \\infin, \\eacute\n';
  assert.match(exportHtml(t, { body: true }), /A &alpha;s &rarr; &copy; &infin;, &eacute;/);
  assert.match(exportLatex(t, { body: true }), /A \\\(\\alpha\\\)s \\\(\\rightarrow\\\) \\textcopyright\{\} \\\(\\infty\\\), \\'\{e\}/);
  assert.match(exportAscii(t, { body: true }), /A alphas -> \(c\) \[infinity\], e/);
  assert.match(exportAscii(t, { body: true, charset: 'utf-8' }), /A αs → © ∞, é/);
});
