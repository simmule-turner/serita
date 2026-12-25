// Attachment links in exports: the folder each one is looked for in, against Emacs 30.1 (conformance 0.1.248). Emacs writes the full path of the file; Serita its path from the document.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAttach } from '../app/ui/attach.js';
import { propertyInheritanceFrom } from '../core/property-get.js';

const { docs, files, rows } = JSON.parse(readFileSync(new URL('./fixtures/attach-export-248.json', import.meta.url), 'utf8'));
const expand = (text, set = {}, provider = 'github') => {
  propertyInheritanceFrom(() => set['org-use-property-inheritance'] ?? 'nil');
  const storage = { entries: async (prefix) => { if (provider === 'local') throw new Error('not listed'); return files.map((f) => ({ name: `github:org/${f}`, size: 1 })).filter((e) => e.name.startsWith(prefix)); } };
  return createAttach({ setting: (n) => set[n], storage, bufferName: () => (provider === 'local' ? 'local:a.org' : 'github:org/a.org') }).expandLinks(text);
};
const links = (text) => [...text.replace(/^#\+begin_example[\s\S]*?^#\+end_example/gm, '').matchAll(/\[\[file:([^\]]*?)(?:::[^\]]*)?\]/g)].map((m) => m[1]);

test('an exported attachment link names the file Emacs names', async () => {
  for (const r of rows) assert.deepEqual(links(await expand(docs[r.doc], r.set)), r.want, `${r.doc} ${JSON.stringify(r.set ?? {})}`);
  assert.equal(rows.length, 20);
});

test('a link in an example block, and one that is a description, stay as they are', async () => {
  const out = await expand(docs.block);
  assert.match(out, /#\+begin_example\n\[\[attachment:pic\.png\]\]\n#\+end_example/);
  assert.match(out, /\[\[https:\/\/orgmode\.org\]\[attachment:pic\.png\]\]/);
  assert.match(await expand(docs.id), /pic\.png\]\[the picture\]\] and \[\[file:data\/8d\/e8ca1c-c362-4f3a-8b2d-1111\/note\.org::\*Head\]\[a note\]\]/);
});

test('on this device a DIR still names the folder, and an ID, whose folders cannot be listed, leaves the link as it is', async () => {
  assert.deepEqual(links(await expand(docs.dir, {}, 'local')), ['own/pic.png', 'own/x.txt', 'x.txt']);
  assert.match(await expand(docs.ts, {}, 'local'), /\[\[attachment:log\.txt\]\]/);
});
