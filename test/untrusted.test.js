// What a file, a calendar or a name written by someone else must not do (the security review of 2026-12-26).
import test from 'node:test';
import assert from 'node:assert/strict';
import { executeBlock, expandBlock, blockHash } from '../core/babel.js';
import { makeLisp } from '../core/elisp.js';
import { evalLisp } from '../core/tblisp.js';
import { readForms } from '../core/lisp-read.js';
import { exportHtml } from '../core/export-html.js';
import { importIcs } from '../core/import-ics.js';
import { analyze } from '../core/outline.js';
import { insidePath } from '../core/names.js';
import { createWebdavProvider } from '../app/storage/webdav.js';

const OTHER = '#+NAME: other\n#+begin_src emacs-lisp\n(message "ran")\n#+end_src\n';
/** Runs `f` on a block with these header arguments; gives what Lisp said and what was asked, in order. */
async function trace(f, args, answer, body = '1') {
  const log = [];
  const ctx = { lisp: makeLisp([], { onMessage: (m) => log.push(m) }), confirm: true, buffer: {}, ask: async (p) => { log.push(/header/.test(p) ? 'ask header' : /"other"/.test(p) ? 'ask other' : 'ask'); return answer; } };
  await f(`#+begin_src emacs-lisp ${args}\n${body}\n#+end_src\n${OTHER}`, 0, ctx).catch(() => {});
  return log;
}
test('no code runs before the question, whatever the header arguments say', async () => {
  for (const args of ['', ':var x=other()', ':var x=(message "ran")', ':cache yes :var x=other()', ':cache yes :var x=other', ':cache yes :var x=(message "ran")']) assert.deepEqual(await trace(executeBlock, args, false), ['ask'], args);
  assert.deepEqual(await trace(executeBlock, ':cache yes :noweb yes', false, '<<other()>>'), ['ask']);
});
test('with yes, a block that is called is asked about by itself, once', async () => {
  assert.deepEqual(await trace(executeBlock, ':cache yes :var x=other()', true), ['ask', 'ask other', 'ran', 'ran']);
  assert.deepEqual(await trace(executeBlock, ':cache yes :var x=2', true), ['ask']);
});
test('the hash and the expanded code of a block ask before Lisp in its header runs', async () => {
  for (const f of [blockHash, expandBlock]) {
    assert.deepEqual(await trace(f, ':var x=(message "ran")', false), ['ask header']);
    assert.deepEqual(await trace(f, ':var x=other()', false), ['ask other']);
    assert.deepEqual(await trace(f, ":var x='(1 2)", false), []);
  }
});
test('a name every object has is no Lisp function and an ordinary macro', () => {
  for (const n of ['constructor', '__proto__', 'toString', 'valueOf']) {
    assert.throws(() => evalLisp(`(${n} 1)`), /void-function/);
    assert.throws(() => makeLisp([]).evaluateIn(readForms(`(${n} 1)`), new Map()), /void-function/);
    if (n.startsWith('_')) continue; // a macro's name starts with a letter
    const x = exportHtml(`#+MACRO: ${n} got $1\n{{{${n}(it)}}}\n`, {});
    assert.match(typeof x === 'string' ? x : x.html, /got it/);
  }
});
test('an event from a calendar stays one heading of text', () => {
  const t = importIcs('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20261226T100000Z\r\nSUMMARY:Lunch\\n* Two\r\nDESCRIPTION:one\\n* Three\\n#+begin_src emacs-lisp\\n(x)\\n#+end_src\\n%%(x)\\n<%%(x)>\\n:END:\\nlast\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n');
  const a = analyze(t);
  assert.deepEqual(a.heads.map((h) => h.title), ['Lunch * Two']);
  assert.equal(a.blocks.length, 0);
  assert.doesNotMatch(t, /^%%\(|<%%\(/m);
  assert.match(t, /\nlast\n$/);
});
test('a path stays inside the folder the storage keeps', async () => {
  assert.equal(insidePath('a/../b/./c.org'), 'b/c.org');
  assert.equal(insidePath('a/'), 'a/');
  assert.throws(() => insidePath('a/../../c.org'), /outside/);
  const asked = [];
  const p = createWebdavProvider({ baseUrl: 'https://h/dav/org/', getCredentials: async () => ({ username: 'u', password: 'p' }), fetch: async (u) => { asked.push(u); return { status: 404, headers: { get: () => null }, text: async () => '' }; } });
  await assert.rejects(p.read('../other/x.org'), /outside/);
  await assert.rejects(p.write('../other/x.org', 'x'), /outside/);
  assert.deepEqual(asked, []);
});
