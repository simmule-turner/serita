// Babel against the Emacs oracle: each case runs the block (or #+CALL line) of an input buffer and compares the whole buffer after.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeLisp } from '../core/elisp.js';
import { blocks, executeBlock, executeCall, sha1, cacheInput, headerArgs, resultLines, tangle, writeBack, removeResult, executeInline, prepareExport, executeRange } from '../core/babel.js';
import { createLispFiles } from '../core/lisp-files.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/oracle/babel.json', import.meta.url), 'utf8'));
const ctx = () => ({ lisp: makeLisp([]), ask: async () => true, confirm: true, buffer: { name: 'FILE.org', file: 'FILE.org', modified: false } });

for (const c of cases) {
  test(`oracle: ${c.id}`, async () => {
    let text = c.input;
    const lines = text.split('\n');
    let r;
    if (c.id === 'call-ctrlcc') r = await executeCall(text, lines.findIndex((l) => /^#\+CALL:/i.test(l)), ctx());
    else if (c.id === 'pl-defun') r = await executeRange(text, 0, Infinity, ctx());
    else r = await executeBlock(text, blocks(text)[c.second ? 1 : 0].begin, ctx());
    text = r.text;
    assert.equal(text, c.expect.replace(/\[\[file:c111\//g, '[[file:'));
  });
}

test('sha1 matches Emacs for the default cache input', () => {
  assert.equal(sha1('"yes":"code":"no":"no":"no":value:"":"none":"no"-(+ 1 2)\n'), '586a44a2338b46beaa9b995888fe5b88f6bab392');
});

const blk = (body, hdr = '', name = null) => `${name ? `#+NAME: ${name}\n` : ''}#+begin_src emacs-lisp ${hdr}\n${body}\n#+end_src\n`;
const run = async (text, line = 1, c = ctx()) => (await executeBlock(text, line, c));

test(':cache yes: the second run finds the hash and does not run the block', async () => {
  const c = ctx(); let asked = 0; c.ask = async () => { asked++; return true; };
  const first = await run(blk('(+ 1 2)', ':cache yes'), 1, c);
  assert.match(first.text, /#\+RESULTS\[586a44a2338b46beaa9b995888fe5b88f6bab392\]:\n: 3\n/);
  const second = await run(first.text, 1, c);
  assert.equal(second.cached, true); assert.equal(second.text, first.text); assert.equal(asked, 1);
});

test(':cache hash input follows the sorted arguments and the variables', async () => {
  const t = blk('(+ x 1)', ':cache yes :var x=1');
  const b = blocks(t)[0];
  const p = headerArgs(t, b);
  assert.equal(cacheInput(p, [['x', 1]], b.body), '"yes":"code":"no":"no":"no":value:"":"none":"no":(x . 1)-(let ((x \'1))\n(+ x 1)\n)');
});

test('confirmation: declined, :eval no, :eval query', async () => {
  const c = ctx(); c.ask = async () => false;
  const t = blk('(+ 1 2)');
  assert.deepEqual(await run(t, 1, c), { text: t, message: 'Evaluation of this emacs-lisp code block is aborted.' });
  const calls = []; const d = ctx(); d.confirm = false; d.ask = async (q) => { calls.push(q); return true; };
  await run(t, 1, d); assert.equal(calls.length, 0);
  await run(blk('(+ 1 2)', ':eval query'), 1, d); assert.deepEqual(calls, ['Evaluate this emacs-lisp code block on your system? ']);
  const e = ctx(); e.ask = async () => assert.fail('asked');
  assert.deepEqual(await run(blk('(+ 1 2)', ':eval no'), 1, e), { text: blk('(+ 1 2)', ':eval no'), message: 'Evaluation of this emacs-lisp code block is disabled.' });
});

test('Calc blocks', async () => {
  for (const [src, out] of [['1+2', '3'], ['sqrt(2)', '1.41421356237'], ['1/3', '0.333333333333'], ['[1,2,3]*2', '[2, 4, 6]'], ['1\n2+3', '5']]) {
    const r = await run(`#+begin_src calc\n${src}\n#+end_src\n`);
    assert.equal(r.text, `#+begin_src calc\n${src}\n#+end_src\n\n#+RESULTS:\n: ${out}\n`);
  }
});

test('an unknown language is an error; the elisp alias works', async () => {
  await assert.rejects(run('#+begin_src nosuchlang\nx\n#+end_src\n'), /No org-babel-execute function for nosuchlang!/);
  assert.match((await run('#+begin_src elisp\n(+ 1 2)\n#+end_src\n')).text, /: 3\n$/);
});

test('inline blocks and calls', async () => {
  const dbl = blk('(* n 2)', ':var n=1', 'dbl');
  let r = await executeInline(`${dbl}\ntext src_emacs-lisp{(+ 1 2)} more\n`, 5, 8, ctx());
  assert.equal(r.text, `${dbl}\ntext src_emacs-lisp{(+ 1 2)} {{{results(=3=)}}} more\n`);
  r = await executeInline(r.text, 5, 8, ctx());
  assert.equal(r.text, `${dbl}\ntext src_emacs-lisp{(+ 1 2)} {{{results(=3=)}}} more\n`);
  r = await executeInline(`${dbl}\ntext call_dbl(n=4) more\n`, 5, 7, ctx());
  assert.equal(r.text, `${dbl}\ntext call_dbl(n=4) {{{results(=8=)}}} more\n`);
  r = await executeInline(`${dbl}\ncall_dbl[:results raw](n=4)\n`, 5, 2, ctx());
  assert.equal(r.text, `${dbl}\ncall_dbl[:results raw](n=4) 8\n`);
  await assert.rejects(executeInline("src_emacs-lisp{'(1 2)}\n", 0, 2, ctx()), /Inline error: list result cannot be used/);
});

test('a #+CALL line with an unknown name does nothing', async () => {
  const t = `${blk('1', '', 'a')}\n#+CALL: nope(n=4)\n`;
  assert.equal((await executeCall(t, 5, ctx())).text, t);
});

test('tangle: yes writes beside the source, blocks joined by a blank line, comments link', async () => {
  assert.deepEqual(await tangle('#+begin_src emacs-lisp :tangle yes\n(+ 1 2)\n#+end_src\n#+begin_src emacs-lisp :tangle yes\n(* 2 3)\n#+end_src\n', 'tg.org', ctx()), [['tg.el', '(+ 1 2)\n\n(* 2 3)\n']]);
  assert.deepEqual(await tangle('* H\n#+begin_src emacs-lisp :tangle yes :comments link\n(+ 1 2)\n#+end_src\n', 'tgsrc.org', ctx()), [['tgsrc.el', ';; [[file:tgsrc.org::*H][H:1]]\n(+ 1 2)\n;; H:1 ends here\n']]);
  assert.deepEqual(await tangle(blk('1'), 'x.org', ctx()), []);
  assert.deepEqual(await tangle(blk('1', ':tangle out/a.el'), 'x.org', ctx()), [['out/a.el', '1\n']]);
});

test('C-c \': code goes back indented two spaces; remove-result drops the results', () => {
  assert.equal(writeBack('#+begin_src emacs-lisp \n(+ 1 2)\n#+end_src\n', 0, '(+ 1 2)\n(* 2 3)\n'), '#+begin_src emacs-lisp \n  (+ 1 2)\n  (* 2 3)\n#+end_src\n');
  assert.equal(removeResult(`${blk('(+ 1 2)')}\n#+RESULTS:\n: 3\n\nafter\n`, 1), `${blk('(+ 1 2)')}\nafter\n`);
});

test('export: :exports both, results and none; #+CALL becomes its results', async () => {
  const t = '* H\n#+begin_src emacs-lisp :exports both\n(+ 1 2)\n#+end_src\ntext\n';
  assert.equal(await prepareExport(t, ctx()), '* H\n#+begin_src emacs-lisp :exports both\n(+ 1 2)\n#+end_src\n\n: 3\ntext\n');
  assert.equal(await prepareExport('#+begin_src emacs-lisp :exports results\n(+ 1 2)\n#+end_src\n', ctx()), ': 3\n');
  assert.equal(await prepareExport('#+begin_src emacs-lisp :exports none\n(+ 1 2)\n#+end_src\nx\n', ctx()), 'x\n');
  const dbl = blk('(* n 2)', ':var n=1', 'dbl');
  assert.equal(await prepareExport(`${dbl}\n#+CALL: dbl(n=4)\n`, ctx()), `${dbl}\n: 8\n`);
  const declined = ctx(); declined.ask = async () => false;
  assert.equal(await prepareExport(t, declined), t);
});

test('examples/babel.org: the moon block gives the oracle times, and the rest of the file runs', async () => {
  const t = readFileSync(new URL('../examples/babel.org', import.meta.url), 'utf8');
  const b = blocks(t).find((x) => x.name === 'moon');
  const lisp = makeLisp([]);
  const times = async (lat, lng, date, tz) => {
    const t2 = t.replace(':var lat=40.71 :var lng=-74.01 :var date="2026-12-03" :var tz=-5', `:var lat=${lat} :var lng=${lng} :var date="${date}" :var tz=${tz}`);
    return (await executeBlock(t2, b.begin, { lisp, ask: async () => true, confirm: true })).value;
  };
  // New York: PyEphem 4.2.1 gives these times, and the block's short formulas come within six minutes of them
  const minutes = (x) => +x.slice(0, 2) * 60 + +x.slice(3);
  for (const [day, tz, theirs] of [['2026-12-03', -5, ['01:42', '13:14']], ['2026-06-21', -4, ['12:49', '00:29']], ['2026-12-04', -5, ['02:47', '13:38']]]) (await times(40.71, -74.01, day, tz)).forEach((x, i) => assert.ok(Math.abs(minutes(x) - minutes(theirs[i])) <= 6, `${day}: ${x} and ${theirs[i]}`));
  assert.deepEqual(await times(51.5, -0.12, '2026-12-03', 0), ['01:35', '13:09']);
  assert.deepEqual(await times(-33.87, 151.21, '2026-12-03', 11), ['01:51', '14:28']);
  assert.deepEqual(await times(64.15, -21.94, '2026-06-21', 0), ['12:58', '01:23']);
  assert.deepEqual(await times(-0.18, -78.47, '2026-12-03', -5), ['01:41', '14:05']);
  assert.deepEqual(await times(35.68, 139.69, '2026-12-03', 9), ['00:43', '12:54']);
  assert.deepEqual(await times(69.65, 18.96, '2026-12-03', 1), ['01:31', '12:19']);
  assert.deepEqual(await times(69.65, 18.96, '2026-06-21', 2), ['11:57', '00:54']);
  const agendaFiles = createLispFiles({ agenda: ['local:p.org'], texts: new Map([['local:p.org', '* TODO Pay\nDEADLINE: <2026-12-24 Thu>\n* WAIT Reply\n#+TODO: TODO WAIT | DONE\n']]) }); // for the blocks that go through the agenda files
  const all = await executeRange(t, 0, Infinity, { ...ctx(), files: agendaFiles });
  assert.deepEqual(all.messages, []);
  assert.match(all.text, /#\+RESULTS:\n: 25\.75\n/);
  assert.match(all.text, /#\+RESULTS: moon\n\| 01:39 \| 13:19 \|\n/);
  assert.match(all.text, /#\+CALL: double\(n=21\)\n\n#\+RESULTS:\n: 42\n/);
});
