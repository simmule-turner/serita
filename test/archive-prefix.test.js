// C-u C-c C-x C-a against the Emacs oracle (run 0.1.178): the finished entries below the heading go to the archive, one by one; the heading stays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { archiveFinished } from '../core/refile.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/oracle/archive-prefix.json', import.meta.url), 'utf8'));
const NOW = new Date(Date.UTC(2026, 10, 26, 9, 30));
const norm = (s) => s.replace(/\[\d{4}-\d\d-\d\d [A-Za-z]{3}( \d\d:\d\d)?\]/g, '[DATE]').replace(/(:ARCHIVE_TIME: ).*/g, '$1DATE');

for (const c of cases.filter((x) => x.id.endsWith('-l4'))) {
  test(`oracle: ${c.id}`, async () => {
    const r = await archiveFinished(c.input, c.line, { fileName: '/tmp/FILE.org', category: 'FILE', location: '/tmp/arch.org::', now: NOW, archiveText: null });
    assert.equal(norm(r.text), norm(c.text));
    assert.equal(r.archive ? norm(r.archive.text) : null, c.archive === null ? null : norm(c.archive));
  });
}

test('a heading with no children archives nothing', async () => {
  const c = cases.find((x) => x.id === 'archive-t2-2-l4');
  const r = await archiveFinished(c.input, c.line, { fileName: '/tmp/FILE.org', category: 'FILE', location: '/tmp/arch.org::', now: NOW, archiveText: null });
  assert.equal(r.count, 0);
  assert.equal(r.text, c.input);
  assert.equal(r.archive, null);
});

test('an entry with an open TODO inside stays, and so does that TODO (run 0.1.182)', async () => {
  const t = '* TODO P\n** DONE a\n*** TODO open under done\n** Plain b\n** DONE c\n';
  const r = await archiveFinished(t, 0, { fileName: '/tmp/FILE.org', category: 'FILE', location: '/tmp/arch.org::', now: NOW, archiveText: null });
  assert.equal(r.text, '* TODO P\n** DONE a\n*** TODO open under done\n');
  assert.equal(r.count, 2);
});

test('a no to the question leaves that entry and goes on (run 0.1.183)', async () => {
  const t = '* TODO P\n** Plain b\n** DONE c\n';
  const asked = [];
  const answers = [false, true];
  const r = await archiveFinished(t, 0, { fileName: '/tmp/FILE.org', category: 'FILE', location: '/tmp/arch.org::', now: NOW, archiveText: null, confirm: async (p) => { asked.push(p); return answers.shift(); } });
  assert.equal(r.text, '* TODO P\n** Plain b\n');
  assert.equal(r.count, 1);
  assert.deepEqual(asked, ['Move subtree to archive? (no open TODO items)', 'Move subtree to archive? (no open TODO items)']);
});
