// Results recorded from Emacs 30.1 / Org 9.7.11 (oracle runs v0.1.109 to v0.1.112) for the behavior added in 0.17.2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeLisp } from '../core/elisp.js';
import { readForms } from '../core/lisp-read.js';
import { matcher } from '../core/sparse.js';
import { analyze } from '../core/outline.js';
import { effortMinutes } from '../core/effort.js';
import { expand, parseTemplates, place } from '../core/capture.js';
import { exportIcs } from '../core/export-ics.js';

const TEXT = 'foo bar baz\nline two\nline three\n';
const lisp = (src, text = TEXT) => { const L = makeLisp([readForms(`(defun xx () (setq rr ${src}))`)[0]]); const r = L.call('xx', text, 1); return { value: L.get('rr'), point: r.point, text: r.text }; };

test('Lisp: string and list functions, lambda, funcall, condition-case', () => {
  assert.equal(lisp('(substring "hello" 1 3)').value, 'el');
  assert.equal(lisp('(string-match "b+" "abbc")').value, 1);
  assert.equal(lisp('(capitalize "ab cd")').value, 'Ab Cd');
  assert.equal(lisp('(string-to-number "12")').value, 12);
  assert.equal(lisp('(string-trim "  a  ")').value, 'a');
  assert.deepEqual(lisp('(split-string "a b  c")').value, ['a', 'b', 'c']);
  assert.equal(lisp('(mapconcat (quote identity) (quote ("a" "b")) "-")').value, 'a-b');
  assert.deepEqual(lisp('(mapcar (quote 1+) (quote (1 2)))').value, [2, 3]);
  assert.equal(lisp('((lambda (x) (* 2 x)) 4)').value, 8);
  assert.equal(lisp('(let ((f (lambda (x) (* 2 x)))) (funcall f 4))').value, 8);
  assert.equal(lisp('(apply (quote +) (quote (1 2 3)))').value, 6);
  assert.equal(lisp('(condition-case e (error "x") (error (cadr e)))').value, 'x');
  assert.equal(lisp('(ignore-errors (car 1))').value, null);
  assert.equal(lisp('(eq (quote a) (quote a))').value, true);
  assert.equal(lisp('(let ((s 0)) (dolist (x (quote (1 2 3)) s) (setq s (+ s x))))').value, 6);
  assert.throws(() => lisp('(car 1)'), /wrong-type-argument listp 1/);
  assert.throws(() => lisp('(error "boom %d" 3)'), /error boom 3/);
});

test('Lisp: format flags, groups after a search, case-fold-search, narrowing, encode-time', () => {
  assert.equal(lisp('(format "%5d|%-5d|%05d" 1 2 3)').value, '    1|2    |00003');
  assert.equal(lisp('(format "%x %o %e" 255 8 1.5)').value, 'ff 10 1.500000e+00');
  assert.equal(lisp('(format "%.2f" 3.14159)').value, '3.14');
  assert.equal(lisp('(format "%c" ?a)').value, 'a');
  assert.deepEqual(lisp('(progn (goto-char (point-min)) (re-search-forward "\\\\(ba\\\\)\\\\(.\\\\)") (list (match-string 1) (match-string 2) (match-beginning 2)))').value, ['ba', 'r', 7]);
  assert.equal(lisp('(let ((case-fold-search t)) (goto-char (point-min)) (re-search-forward "FOO" nil t))').value, 4);
  assert.equal(lisp('(let ((case-fold-search nil)) (goto-char (point-min)) (re-search-forward "FOO" nil t))').value, null);
  assert.equal(lisp('(progn (goto-char 3) (save-restriction (narrow-to-region 1 5) (point-max)))').value, 5);
  assert.equal(lisp('(format-time-string "%Y-%m-%d %a %H:%M" (encode-time 0 30 9 26 11 2026))').value, '2026-11-26 Thu 09:30');
  assert.equal(lisp('(progn (goto-char (point-min)) (re-search-forward "\\\\(ba\\\\)r") (replace-match "<\\\\1>") (buffer-string))').value, 'foo <ba> baz\nline two\nline three\n');
});

const MD = '#+TODO: TODO NEXT | DONE\n* TODO [#A] One :a:b:\n:PROPERTIES:\n:Effort: 1:00\n:P: x\n:END:\n** NEXT Two :c:\n:PROPERTIES:\n:P+: y\n:END:\n*** DONE Three :a:\nSCHEDULED: <2026-11-26 Thu>\n* Four :b:\n:PROPERTIES:\n:P: 5\n:N: 10\n:CATEGORY: cat4\n:END:\n** TODO [#C] Five\n:PROPERTIES:\n:N: 3\n:END:\n* TODO Six :a:c:\n:PROPERTIES:\n:Effort: 0:30\n:END:\n';
const titles = (expr) => { const a = analyze(MD); const f = matcher(expr, a); return a.heads.filter((h) => f(h, MD)).map((h) => h.title); };

test('match strings compare absent properties as empty or zero, numbers as numbers, dates as dates', () => {
  assert.deepEqual(titles('P="y"'), ['Two']);
  assert.deepEqual(titles('P<>"x"'), ['Two', 'Three', 'Four', 'Five', 'Six']);
  assert.deepEqual(titles('N>5'), ['Four']);
  assert.deepEqual(titles('N<5'), ['One', 'Two', 'Three', 'Five', 'Six']);
  assert.deepEqual(titles('N>=3'), ['Four', 'Five']);
  assert.deepEqual(titles('N<>10'), ['One', 'Two', 'Three', 'Five', 'Six']);
  assert.deepEqual(titles('Effort<"1:00"'), ['Two', 'Three', 'Four', 'Five', 'Six']);
  assert.deepEqual(titles('CATEGORY="cat4"'), ['Four', 'Five']);
  assert.deepEqual(titles('SCHEDULED<"<2026-11-27>"'), ['Three']);
  assert.deepEqual(titles('SCHEDULED<>""'), ['Three']);
  assert.deepEqual(titles('a/+TODO'), ['One', 'Six']);
  assert.deepEqual(titles('a b'), ['One', 'Two', 'Three', 'Six']);
  assert.deepEqual(titles('a&&b'), ['One', 'Two', 'Three', 'Six']);
  assert.equal(effortMinutes(''), 0);
  assert.equal(effortMinutes(undefined), null);
});

const NOW = new Date(Date.UTC(2026, 10, 26, 9, 30));
test('capture escapes Emacs fills: links, tags, sexp, files, clipboard, epoch', () => {
  const link = '[[file:/x/y.org][Link Y]]';
  const run = (t, ctx = {}) => expand(t, { answers: [], now: NOW, link, ...ctx }).text;
  assert.equal(run('%l'), '[[file:/x/y.org]]');
  assert.equal(run('%L'), 'file:/x/y.org');
  assert.equal(run('%:annotation'), link);
  assert.equal(run('%A', { answers: ['A1'] }), '[[file:/x/y.org][A1]]');
  assert.equal(run('%^g', { answers: ['A1'] }), ':A1:');
  assert.equal(run('%^{Tags}g', { answers: ['a b'] }), ':a:b:');
  assert.equal(run('%^L', { answers: ['A1'] }), '[[A1]]');
  assert.equal(run('%c', { clipboard: 'CLIP' }), 'CLIP');
  assert.equal(run('%(format "x%s" "y")'), 'xy');
  assert.throws(() => run('%(+ 1 2)'), /must evaluate to string or nil/);
  assert.equal(run('%[a.txt]', { files: new Map([['a.txt', 'INC\n']]) }), 'INC');
  assert.match(run('%[none.txt]', { files: new Map() }), /^%!\[could not insert none.txt: \(file-missing/);
  assert.equal(run('%<>'), '%<>');
  assert.equal(run('%\\0'), '%\\0');
  assert.equal(run('%x%f%k'), '');
});

test('capture placement: plain text above the children, items prepended at the end, file+regexp, entries need a heading', () => {
  const tpl = (type, target, text, extra = '') => parseTemplates(`(setq org-capture-templates '(("k" "K" ${type} ${target} "${text}" ${extra})))`)[0];
  const doc = '* Inbox\n** Old\n* Other\n';
  assert.equal(place(doc, tpl('plain', '(file+headline "c.org" "Inbox")', 'plain'), 'plain ').text, '* Inbox\nplain \n** Old\n* Other\n');
  assert.equal(place(doc, tpl('item', '(file+headline "c.org" "Inbox")', '%?', ':prepend t'), '- ').text.split('\n').slice(0, 3).join('|'), '* Inbox|** Old|- ');
  assert.equal(place(doc, tpl('entry', '(file+regexp "c.org" "Other")', '* %?'), '** ').text, '* Inbox\n** Old\n* Other\n** \n');
  assert.throws(() => place(doc, tpl('entry', '(file "c.org")', 'no heading'), 'no heading'), /Template is not a valid Org entry or tree/);
});

test('ICS: a TODO with only SCHEDULED gives no event by default', () => {
  const ics = exportIcs('* TODO Task\nSCHEDULED: <2026-11-26 Thu 08:00>\n', { name: 'F', now: NOW });
  assert.ok(!ics.includes('BEGIN:VEVENT'));
});

import { tagInheritanceFrom, tagsOf } from '../core/inherit.js';
import { ensureDay } from '../core/datetree.js';
test('tag inheritance follows org-use-tag-inheritance and org-tags-exclude-from-inheritance', () => {
  const a = analyze(MD);
  const tags = (use, ex = '') => { tagInheritanceFrom(() => [use, ex]); const r = a.heads.map((h) => tagsOf(h).join(',')); tagInheritanceFrom(() => ['', '']); return r; };
  assert.deepEqual(tags('t'), ['a,b', 'a,b,c', 'b,c,a', 'b', 'b', 'a,c']);
  assert.deepEqual(tags('nil'), ['a,b', 'c', 'a', 'b', '', 'a,c']);
  assert.deepEqual(tags('a'), ['a,b', 'a,c', 'a', 'b', '', 'a,c']);
  assert.deepEqual(tags('"^a"'), ['a,b', 'a,c', 'a', 'b', '', 'a,c']);
  assert.deepEqual(tags('t', 'a'), ['a,b', 'b,c', 'b,c,a', 'b', 'b', 'a,c']);
});

test('datetree: a month or year put ahead of a later one is followed by a blank line when the finder is used alone', () => {
  const d = new Date(Date.UTC(2026, 9, 5));
  assert.equal(ensureDay('* 2026\n** 2026-11 November\n', d, { keepBlank: true }).text, '* 2026\n** 2026-10 October\n*** 2026-10-05 Monday\n\n** 2026-11 November\n');
  assert.equal(ensureDay('* 2026\n** 2026-11 November\n', d).text, '* 2026\n** 2026-10 October\n*** 2026-10-05 Monday\n** 2026-11 November\n');
});
