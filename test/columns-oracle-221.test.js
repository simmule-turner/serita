// Column view (the columnview dynamic block) against Emacs 30.1 / Org 9.7.11
// (fixtures emacs-columns-221.json and emacs-columns-222.json, conformance v0.1.221 and v0.1.222; the file name is masked).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dynamicBlocks, updateBlock } from '../core/clocktable.js';

const norm = (s) => s.replace(/oracle[A-Za-z0-9]{6}/g, 'FILE').replace(/[ \t]+$/gm, '').trimEnd();

for (const name of ['221', '222']) {
  const fixture = JSON.parse(fs.readFileSync(new URL(`./fixtures/emacs-columns-${name}.json`, import.meta.url), 'utf8'));
  for (const [id, c] of Object.entries(fixture)) {
    test(`columns ${name}: ${id}`, () => {
      const b = dynamicBlocks(c.text).find((x) => x.name.toLowerCase() === 'columnview');
      const cx = { fileName: '/tmp/oracleAAAAAA.org', now: new Date(Date.UTC(2026, 10, 26, 9, 30)) };
      const s = c.setup ?? '';
      let mm;
      if ((mm = /org-columns-default-format "((?:[^"\\]|\\.)*)"/.exec(s))) cx.defaultFormat = mm[1];
      if (/org-columns-skip-archived-trees nil/.test(s)) cx.skipArchived = false;
      if ((mm = /org-archive-tag "([^"]*)"/.exec(s))) cx.archiveTag = mm[1];
      if ((mm = /org-duration-format '?(\(.*\)|h:mm(?::ss)?)\)$/.exec(s)) || (mm = /org-duration-format '(h:mm(?::ss)?)\)/.exec(s))) cx.durationFormat = mm[1];
      if (c.err !== undefined) { assert.throws(() => updateBlock(c.text, b.line, cx), 'Emacs reports an error here'); return; }
      assert.equal(norm(updateBlock(c.text, b.line, cx).text), c.want);
    });
  }
}
