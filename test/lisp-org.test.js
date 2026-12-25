// org-map-entries and the Org functions that Lisp uses on a buffer: what each gives, the text it leaves, point and the messages, against Emacs 30.1 (conformance
// 0.1.248). Not in the fixture, because Serita does otherwise on purpose: setting tags away from a heading (an error here; Emacs writes them on that line).
// That Emacs could not edit text inside org-map-entries, nor use its tree scope (a fault of its build); those follow the manual, in the tests below.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeLisp } from '../core/elisp.js';
import { readForms } from '../core/lisp-read.js';
import { errorMessage, show } from '../core/lisp-lib.js';
import { createLispFiles, lispFileName, mapsEntries, NeedFile, tryLisp, withLispFiles } from '../core/lisp-files.js';

const { text, rows } = JSON.parse(readFileSync(new URL('./fixtures/lisp-org-248.json', import.meta.url), 'utf8'));
const TODO = '#+TODO: TODO NEXT WAIT | DONE CANCELED\n'; // the last line; Emacs had the keywords from org-todo-keywords
const read = (s) => readForms(s)[0];
const make = (log = []) => makeLisp([], { onMessage: (m) => log.push(m), now: () => new Date(Date.UTC(2026, 11, 24, 6, 49)) });

test('the Org functions do what they do in Emacs', () => {
  for (const r of rows) {
    const log = [];
    const l = make(log);
    l.define('xt', (f) => { try { return l.inner(f, []); } catch (e) { return [{ sym: 'err' }, errorMessage(e)]; } });
    l.evaluate(read('(setq xn 0)'));
    l.setBuffer(text, 1, { name: 'M.org', file: 'M.org' });
    if (r.at) l.evaluate(read(`(progn (re-search-forward ${JSON.stringify(r.at)}) ${r.at[0] === '^' ? '(beginning-of-line)' : ''})`));
    let v;
    try { v = l.funcall(l.evaluate(read(r.run)), []); } catch (e) { v = [{ sym: 'err' }, errorMessage(e)]; }
    const after = l.bufferText();
    assert.ok(after.endsWith(TODO), r.id);
    const got = show([v, after === text ? { sym: 'same' } : after.slice(0, -TODO.length), l.point(), log.length ? log : null], true);
    const end = text.length + 1; // positions at the end count the keyword line
    assert.equal(got.replace(/#\[.*?\]/g, '#<lambda>').replace(new RegExp(`\\b(?:${end}|${end - 1})\\b`, 'g'), (x) => String(x - TODO.length)), r.want, r.id);
  }
  assert.ok(rows.length > 330);
});

const edit = (doc, code, at = 1) => { const l = make(); l.setBuffer(doc, at, { name: 'a.org' }); const v = l.evaluate(read(code)); return [show(v, true), l.bufferText()]; };
const DOC = '* TODO a :x:\n** b\n* c :ARCHIVE:\n* COMMENT d\n* e\n';

test('org-map-entries edits as it goes, in every heading once', () => {
  assert.equal(edit(DOC, "(org-map-entries (lambda () (org-set-property \"P\" \"1\")) \"x\")")[1], '* TODO a :x:\n:PROPERTIES:\n:P:        1\n:END:\n** b\n:PROPERTIES:\n:P:        1\n:END:\n* c :ARCHIVE:\n* COMMENT d\n* e\n');
  assert.equal(edit(DOC, "(org-map-entries (lambda () (org-todo \"DONE\")) \"LEVEL=2\")")[1], DOC.replace('** b', '** DONE b'));
  assert.equal(edit('* a\n* b :x:\nt\n* c\n', "(org-map-entries (lambda () (org-cut-subtree) (setq org-map-continue-from (point))) \"x\")")[1], '* a\n* c\n');
});

test('org-map-entries: a subtree, and what is left out', () => {
  const titles = (args, at) => edit(DOC, `(org-map-entries (lambda () (org-get-heading t t t t)) ${args})`, at)[0];
  assert.equal(titles("nil 'tree", 3), '("a" "b")');
  assert.equal(titles("nil nil 'archive"), '("a" "b" "d" "e")');
  assert.equal(titles("nil nil 'comment"), '("a" "b" "c" "e")');
  assert.equal(titles("nil nil 'archive 'comment"), '("a" "b" "e")');
  assert.throws(() => titles("nil 'agenda"), /the scope agenda opens other files/);
  assert.throws(() => titles("nil 'nosuch"), (e) => errorMessage(e) === 'Wrong type argument: listp, nosuch');
});

test('thing-at-point gives the line, word, symbol or number at point', () => {
  assert.equal(edit('one two-x 12\nnext\n', "(list (thing-at-point 'line t) (thing-at-point 'word) (progn (goto-char 6) (thing-at-point 'symbol)) (progn (goto-char 12) (thing-at-point 'number)))")[0], '("one two-x 12\n" "one" "two-x" 12)');
});

const ONE = 'github:org/one.org', TWO = 'github:org/two.org', OLD = 'github:org/one.org_archive';
const library = (o = {}) => createLispFiles({ agenda: [ONE, TWO], texts: new Map([[ONE, '* A :x:\n** B\n'], [TWO, '* C\n* TODO D :x:\n'], [OLD, '* Old\n']]), archiveOf: (n) => (n === ONE ? OLD : null), ...o });
const across = (files, code, own = { text: '* Here\n', name: 'github:org/here.org' }) => {
  const l = make();
  l.setBuffer(own.text, 3, { name: own.name, file: own.name });
  const v = withLispFiles(files, () => l.evaluate(read(code)));
  assert.equal(l.point(), 3); assert.equal(l.get('buffer-file-name'), `/${own.name}`);
  return [show(v, true), l.bufferText()];
};
const EACH = '(lambda () (list (org-get-heading t t t t) (point) (file-name-nondirectory (buffer-file-name))))';

test('org-map-entries goes through other files as Emacs does', () => { // the answers of conformance 0.1.250, ma-24 to ma-31
  const all = '(("A" 1 "one.org") ("B" 9 "one.org") ("C" 1 "two.org") ("D" 5 "two.org"))';
  const x = '(("A" 1 "one.org") ("B" 9 "one.org") ("D" 5 "two.org"))';
  const one = '(("A" 1 "one.org") ("B" 9 "one.org"))';
  for (const [args, want] of [["nil 'agenda", all], ['nil org-agenda-files', all], ['nil (list (car org-agenda-files))', one], ["\"x\" 'agenda", x], ['"x" org-agenda-files', x], ['"x" (list (car org-agenda-files))', one]])
    assert.deepEqual(across(library(), `(org-map-entries ${EACH} ${args})`), [want, '* Here\n'], args);
});

test('archives come after their files, from the manual: that Emacs failed on them', () => {
  const titles = (scope, own) => across(library(), `(org-map-entries (lambda () (org-get-heading t t t t)) nil ${scope})`, own)[0];
  assert.equal(titles("'agenda-with-archives"), '("A" "B" "Old" "C" "D")');
  assert.equal(titles("'file-with-archives", { text: '* A2\n', name: ONE }), '("A2" "Old")'); // the buffer it runs in, with its own text
  assert.equal(titles('\'("two.org" "/github:org/one.org")'), '("C" "D" "A" "B")');
});

test('changes in other files are kept for the caller, and only when there are any', () => {
  const files = library();
  across(files, "(org-map-entries (lambda () (org-todo \"DONE\")) \"x\" 'agenda)");
  assert.deepEqual(files.changes(), [
    { name: ONE, before: '* A :x:\n** B\n', text: files.text(ONE) }, { name: TWO, before: '* C\n* TODO D :x:\n', text: files.text(TWO) }]);
  assert.match(files.text(ONE), /^\* DONE A.*\n\*\* DONE B\n$/); assert.match(files.text(TWO), /^\* C\n\* DONE D/);
  const same = library();
  across(same, `(org-map-entries ${EACH} nil 'agenda)`);
  assert.deepEqual(same.changes(), []);
  assert.throws(() => across(library({ readOnly: true }), "(org-map-entries (lambda () (insert \"x\")) nil 'agenda)"), /A skip function cannot change github:org\/one\.org/);
});

const DISK = { [ONE]: '* A :x:\n** B\n', [TWO]: '* C\n* TODO D :x:\n', [OLD]: '* Old\n' };
/** Files that are read when Lisp asks: the runs that takes are in `asked`. */
const onDemand = (asked = [], o = {}) => createLispFiles({ agenda: [ONE, TWO], archiveOf: (n) => `${n}_archive`, read: async (n) => { asked.push(n); if (n.endsWith('locked.org')) throw new Error('no connection'); return DISK[n] ?? null; }, ...o });
const again = async (files, code, l = make(), own = 'github:org/here.org') => { if (own) l.setBuffer('* Here\n', 3, { name: own, file: own }); return show(await tryLisp(files, [l], () => l.evaluate(read(code))), true); };

test('files are read when Lisp asks for them, all of a scope at once', async () => {
  const asked = [];
  assert.equal(await again(onDemand(asked), "(org-map-entries (lambda () (org-get-heading t t t t)) nil 'agenda-with-archives)"), '("A" "B" "Old" "C" "D")');
  assert.deepEqual(asked, [`${ONE}_archive`, `${TWO}_archive`, ONE, TWO]);
  assert.equal(await again(onDemand(), '(let ((dir "/github:org")) (length (org-map-entries #\'point nil (list (concat dir "/t" "wo.org")))))'), '2');
  await assert.rejects(again(onDemand(), '(org-map-entries #\'point nil \'("no.org"))'), /Cannot read github:org\/no\.org \(not found\)/);
  await assert.rejects(again(onDemand(), '(org-map-entries #\'point nil \'("locked.org"))'), /Cannot read github:org\/locked\.org \(no connection\)/);
});

test('a run that stopped to read a file leaves nothing behind: the run after it does everything once', async () => {
  const said = [];
  const l = make(said);
  for (const f of readForms('(setq n 0 l (list 1 2) h (make-hash-table)) (setq same l) (let ((k 0)) (fset \'count-up (lambda () (setq k (1+ k)))))')) l.evaluate(f);
  const files = onDemand();
  const v = await again(files, `(progn (setq n (1+ n)) (message "run") (setcar l (+ 10 (car l))) (puthash 'a (1+ (gethash 'a h 0)) h) (insert "x") (defun new-one () 1)
    (condition-case nil (ignore-errors (unwind-protect (org-map-entries (lambda () (org-todo "DONE")) "x" '("one.org")) (setq n (+ n 100)))) (error nil))
    (org-map-entries (lambda () (org-todo "DONE")) "x" '("two.org"))
    (list n l (eq l same) (gethash 'a h) (count-up)))`, l);
  assert.equal(v, '(101 (11 2) t 1 1)');
  assert.deepEqual(said.filter((m) => m === 'run'), ['run']);
  assert.equal(l.bufferText(), '* xHere\n');
  assert.deepEqual(files.changes().map((c) => c.name), [ONE, TWO]);
  assert.equal(files.changes()[1].text.match(/DONE/g).length, 1);
});

test('an error stops the run at once and keeps what Emacs keeps: the variables', async () => {
  const said = []; const l = make(said); l.evaluate(read('(setq n 0)'));
  await assert.rejects(again(onDemand(), "(progn (org-map-entries #'point nil 'agenda) (setq n (1+ n)) (message \"here\") (error \"Boom\"))", l), (e) => errorMessage(e) === 'Boom');
  assert.equal(l.get('n'), 1); assert.deepEqual(said, ['here']);
});

test('without a caller that reads, the file is asked for by name', () => {
  assert.throws(() => across(onDemand(), "(org-map-entries #'point nil 'agenda)"), (e) => e instanceof NeedFile && e.files.join() === `${ONE},${TWO}`);
});

test('the names of files in Lisp', () => {
  assert.ok(mapsEntries("(org-map-entries 'f)")); assert.ok(!mapsEntries('(org-map-region 1 2)'));
  assert.equal(lispFileName('../b.org', 'github:x/y/a.org'), 'github:x/b.org');
  assert.equal(lispFileName('/github:x/a.org'), 'github:x/a.org');
});

test("the scope file is the whole buffer when it is narrowed, and nil the narrowed part", () => {
  const run = (scope) => edit(DOC, `(progn (org-narrow-to-subtree) (list (length (org-map-entries #'point nil ${scope})) (buffer-narrowed-p)))`)[0];
  assert.equal(run('nil'), '(2 t)');
  assert.equal(run("'file"), '(5 t)');
});
