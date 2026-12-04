// Emacs Lisp in Babel blocks against the Emacs oracle (conformance v0.1.129, x24-*, and v0.1.130, x25-*: pp layout, the buffer, entry-property and time functions): pp, pp-to-string, buffer-name and the buffer
// functions, time-convert, org-version, and org-get-heading with its arguments, org-current-level, org-entry-get and the rest.
// org-version's long form ends with the directory Org is installed in; Serita has none, so the fixtures leave it out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeLisp } from '../core/elisp.js';
import { blocks, executeBlock } from '../core/babel.js';

const cases = ['babel-lisp.json', 'babel-lisp-buffer.json'].flatMap((f) => JSON.parse(readFileSync(new URL(`./fixtures/oracle/${f}`, import.meta.url), 'utf8')));
const ctx = () => ({ lisp: makeLisp([]), ask: async () => true, confirm: true, buffer: { name: 'FILE.org', file: 'FILE.org', modified: false } });

for (const c of cases) {
  test(`oracle: ${c.id}`, async () => {
    const run = () => executeBlock(c.input, blocks(c.input)[0].begin, ctx());
    if (c.error) await assert.rejects(run, (e) => e.message.startsWith(c.error));
    else assert.equal((await run()).text, c.expect);
  });
}

test('buffer-name and buffer-file-name follow the buffer the block is in', async () => {
  const c = { ...ctx(), buffer: { name: 'home.org', file: 'notes/home.org', modified: true } };
  const t = '#+begin_src emacs-lisp\n(list (buffer-name) buffer-file-name (buffer-modified-p))\n#+end_src\n';
  assert.match((await executeBlock(t, 0, c)).text, /#\+RESULTS:\n\| home\.org \| \/notes\/home\.org \| t \|\n/);
});
