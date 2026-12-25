// What conformance 0.1.254 showed: widths of tags, options, unsorted agendas, comments in source blocks, counts; and the eclipses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { exportHtml } from '../core/export-html.js';
import { withTags } from '../core/outline-edit.js';
import { swidth } from '../core/width.js';
import { parseStrategy } from '../core/agenda-sort.js';
import { todoList } from '../core/agenda.js';
import { orgComment, orgCommentKill } from '../core/lisp-mode.js';
import { backwardSentence, forwardSentence } from '../core/motionkeys.js';
import { moonPhases } from '../core/moon.js';

test('tags are lined up by the columns they take, and a word that is no tag follows one space', () => {
  const wide = withTags('* 日本', ['漢字'], -77);
  assert.equal(swidth(wide), 77);
  assert.equal(withTags('* One', ['a-b'], -77), '* One :a-b:');
});

test('a bare :nil takes the option after it with it', () => {
  const body = (o) => exportHtml(`#+OPTIONS: toc:nil ${o}\na \\alpha b[fn:1]\n\n[fn:1] note\n`, { body: true });
  assert.match(body(':nil e:nil'), /&alpha;/);
  assert.doesNotMatch(body('e:nil'), /&alpha;/);
  assert.match(body(':nil e:nil f:nil'), /&alpha;/);
  assert.doesNotMatch(body(':nil e:nil f:nil'), /footref/);
});

test('a sorting strategy of nil keeps the order of the file', () => {
  const files = [{ name: 'f.org', category: 'f', text: '* TODO b\n* TODO [#A] a\n* TODO [#C] c\n* TODO d\n' }];
  const titles = (s) => todoList(files, { sorting: parseStrategy(s) }).entries.map((e) => e.title).join(' ');
  assert.equal(titles('nil'), 'b a c d');
  assert.equal(titles(''), 'a b d c');
});

test('M-; in an Emacs Lisp block, and C-u M-; on an empty line', () => {
  const t = '#+begin_src emacs-lisp\n(a)\n\n(b) ; x\n#+end_src\n';
  assert.deepEqual(orgComment(t, t.indexOf('\n\n') + 1), { text: '#+begin_src emacs-lisp\n  (a)\n  ;; \n  (b) ; x\n#+end_src\n', pos: 34 });
  assert.deepEqual(orgCommentKill('a\n\nb\n', 2), { text: 'a\n# \nb\n', pos: 4 });
});

test('M-a and M-e with a number', () => {
  const t = 'abcdef one two. Three four.\n* TODO [#A] Head one :tag:\nbody line here\nx\n  indented text goes on\n** Sub two\nlast body line\nend\n';
  const at = (p) => { const b = t.slice(0, p).split('\n'); return `${b.length}:${b.at(-1).length}`; };
  const from = t.indexOf('line here');
  assert.equal(at(backwardSentence(t, from, 9).pos), '3:0');
  assert.equal(at(backwardSentence(t, from, -2).pos), '6:0');
  assert.equal(at(forwardSentence(t, from, 2).pos), '6:10');
  assert.equal(at(forwardSentence(t, from, -2).pos), '2:26');
});

test('the eclipses agree with the lists of NASA', () => {
  // eclipse.gsfc.nasa.gov: LEdecade2021 for the moon, the yearly pages of 2024 to 2028 for the sun; universal time
  const solar = ['2024-04-08', '2024-10-02', '2025-03-29', '2025-09-21', '2026-02-17', '2026-08-12', '2027-02-06', '2027-08-02', '2028-01-26', '2028-07-22'];
  const lunar = ['2021-05-26', '2021-11-19', '2022-05-16', '2022-11-08', '2023-10-28', '2024-09-18', '2025-03-14', '2025-09-07', '2026-03-03', '2026-08-28', '2028-01-12', '2028-07-06', '2028-12-31', '2029-06-26', '2029-12-20', '2030-06-15'];
  const faint = ['2023-05-05', '2024-03-25', '2027-02-20', '2027-07-18', '2027-08-17', '2030-12-09'];
  const of = (name, from, to) => moonPhases(Date.UTC(from, 0, 1), Date.UTC(to, 0, 1)).filter((p) => p.eclipse === name).map((p) => new Date(p.at).toISOString().slice(0, 10));
  assert.deepEqual(of('Solar Eclipse', 2024, 2029), solar);
  assert.deepEqual(of('Lunar Eclipse', 2021, 2031), lunar);
  assert.deepEqual(of('Penumbral Lunar Eclipse', 2021, 2031), faint);
});
