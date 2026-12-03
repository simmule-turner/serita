// Result blocks (the ten-line threshold), noweb references and tangling with comments against the Emacs oracle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeLisp } from '../core/elisp.js';
import { blocks, executeBlock, expandBlock, tangle } from '../core/babel.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/oracle/babel-results.json', import.meta.url), 'utf8'));
const ctx = () => ({ lisp: makeLisp([]), ask: async () => true, confirm: false });

for (const c of cases) {
  test(`oracle: ${c.id}`, async () => {
    const bs = blocks(c.input);
    if (c.kind === 'run') assert.equal((await executeBlock(c.input, bs[0].begin, ctx())).text, c.expect);
    else if (c.kind === 'expand') assert.equal((await expandBlock(c.input, (c.last ? bs[bs.length - 1] : bs[0]).begin, ctx())).code, c.expect);
    else assert.equal((await tangle(c.input, 'tgsrc125.org', ctx())).map((x) => x[1]).join(''), c.expect);
  });
}
