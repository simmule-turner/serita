import { test } from 'node:test';
import assert from 'node:assert/strict';
import { idFolders, dirProblem, folderName, insideName, safeFileName, attachProps, prepare, appendToBody, attachConfig, linkName, attachmentLink, LAYOUT_SYMBOLS } from '../core/attach.js';
import { classify, scanLine } from '../core/links.js';
import { imageTarget } from '../core/images.js';
import { loadInit } from '../core/init.js';
import { createGithubProvider } from '../app/storage/github.js';
import { createWebdavProvider } from '../app/storage/webdav.js';
import { createMemoryInterface } from '../app/interface/memory.js';
import { createFakeGithub } from './fake-github.js';
import { createFakeWebdav } from './fake-webdav.js';

const ID = '8de8ca1c-c362-4a74-a3af-278ed5dac015';
const HEAD = `* meeting <2026-10-08 Thu 20:10> :ATTACH:\n:PROPERTIES:\n:ID: ${ID}\n:END:\ntext\n** child\n`;

test('attach: an ID becomes a folder in each layout, in the order of the list', () => {
  assert.deepEqual(idFolders(ID, 'data/', ['uuid', 'ts', 'fallback', 'prefix-id']),
    ['data/8d/e8ca1c-c362-4a74-a3af-278ed5dac015', 'data/8de8ca/1c-c362-4a74-a3af-278ed5dac015', `data/__/8/${ID}`, `data/8d/${ID}`]);
  assert.deepEqual(idFolders('my id', 'files', ['uuid', 'ts', 'fallback']), ['files/my/ id', 'files/__/m/my id']);
  assert.deepEqual(idFolders('ab', 'files', ['uuid', 'ts', 'fallback']), ['files/__/a/ab']);
  assert.deepEqual(idFolders(ID, '', ['prefix-id']), [`8d/${ID}`]);
});

test('attach: DIR rules and names that stay inside the folder', () => {
  for (const bad of ['~/x', 'a\\b', '/', '//']) assert.ok(dirProblem(bad), JSON.stringify(bad));
  assert.equal(dirProblem(''), null); // an empty DIR is the file's own folder, as in Emacs
  assert.equal(dirProblem('photos/2026'), null);
  assert.equal(dirProblem('/shared'), null);
  assert.equal(folderName('x', 'github:notes/a.org'), 'github:notes/x');
  assert.equal(folderName('../x', 'github:notes/a.org'), 'github:x');
  assert.equal(folderName('/x/y', 'github:notes/a.org'), 'github:x/y');
  assert.equal(insideName('sub/a.txt'), 'sub/a.txt');
  for (const bad of ['', '..', '../a', 'a/../b', '/a', '~/a', 'a\\b', 'a\u0001b', 'a//b']) assert.equal(insideName(bad), null, JSON.stringify(bad));
  assert.equal(safeFileName('a/b\\c.txt'), 'c.txt');
  for (const n of ['..', '.', '.git', 'CON', 'nul.txt', 'COM1', '']) assert.ok(safeFileName(n).startsWith('_'), n);
  assert.equal(safeFileName('report.pdf'), 'report.pdf');
});

test('attach: ID and DIR are read from the heading, or the nearest parent with inheritance', () => {
  assert.equal(attachProps(HEAD, 0).id.value, ID);
  assert.equal(attachProps(HEAD, 0).tagged, true);
  assert.equal(attachProps(HEAD, 5).id, null);
  assert.equal(attachProps(HEAD, 5, { inherit: true }).id.line, 0);
  const dir = '* a\n:PROPERTIES:\n:DIR: /x\n:END:\n** b\n:PROPERTIES:\n:ID: 1\n:END:\n';
  assert.equal(attachProps(dir, 4, { inherit: true }).dir.value, '/x');
  assert.equal(attachProps(dir, 4).dir, null);
});

test('attach: preparing a heading adds the ID and the tag, once', () => {
  const r = prepare('* x\n', 0, { newId: () => 'abc' });
  assert.match(r.text, /^\* x +:ATTACH:\n:PROPERTIES:\n:ID: +abc\n:END:\n$/);
  assert.equal(r.id, 'abc');
  assert.equal(prepare(r.text, 0, { newId: () => 'zzz' }).text, r.text);
  assert.equal(prepare('* x :a:\n', 0, { newId: () => 'q', tag: null }).text.includes(':ATTACH:'), false);
  assert.equal(prepare('* x\n', 0, { newId: () => 'q', needId: false }).text.includes(':ID:'), false);
});

test('attach: a line goes after the property drawer, at the end of the file too', () => {
  assert.equal(appendToBody(HEAD, 0, '[[file:a]]'), `* meeting <2026-10-08 Thu 20:10> :ATTACH:\n:PROPERTIES:\n:ID: ${ID}\n:END:\n[[file:a]]\ntext\n** child\n`);
  assert.equal(appendToBody('* x', 0, 'y'), '* x\ny');
});

test('attach: settings take the Emacs defaults, and the init file symbols map to layouts', async () => {
  const c = attachConfig(() => undefined);
  assert.deepEqual({ ...c, layouts: undefined }, { idDir: 'data/', method: 'cp', newMethod: 'id', autoTag: 'ATTACH', relative: false, inherit: 'selective', storeLink: 'attached', archiveDelete: 'nil', expert: false, layouts: undefined, warnBytes: 20 * 1048576, maxBytes: 95 * 1048576 });
  assert.deepEqual(c.layouts, ['uuid', 'ts', 'fallback']);
  assert.equal(attachConfig((k) => ({ 'org-attach-auto-tag': 'nil' })[k]).autoTag, null);
  assert.equal(attachConfig((k) => ({ 'org-attach-use-inheritance': 't' })[k]).inherit, true);
  assert.deepEqual(Object.values(LAYOUT_SYMBOLS), ['uuid', 'ts', 'fallback', 'prefix-id']);
  const r = await loadInit({ file: 'local:init.el', trusted: async () => true, read: async () => '(setq org-attach-id-dir "files/" org-attach-auto-tag nil org-attach-id-to-path-function-list (quote (org-attach-id-uuid-folder-format serita-attach-id-prefix-folder-format)) org-attach-expert t)' });
  assert.equal(r.settings['org-attach-id-dir'], 'files/');
  assert.equal(r.settings['org-attach-auto-tag'], 'nil');
  assert.equal(r.settings['org-attach-id-to-path-function-list'], 'uuid prefix-id');
  assert.equal(r.settings['org-attach-expert'], 't');
});

test('attach: links classify as attachment and are images when they name one', () => {
  assert.deepEqual(classify('attachment:a.png'), { type: 'attachment', path: 'a.png' });
  assert.deepEqual(linkName('calendar.org::12'), { name: 'calendar.org', search: '12' });
  assert.equal(attachmentLink('a b.png'), '[[attachment:a b.png]]');
  const [o] = scanLine('see [[attachment:17915.jpg]] and [[attachment:calendar.org][calendar.org]]');
  assert.deepEqual(imageTarget(o), { attachment: '17915.jpg' });
  const second = scanLine('[[attachment:calendar.org][calendar.org]]')[0];
  assert.equal(imageTarget(second), null);
});

test('attach: GitHub creates a file from bytes and never replaces one', async () => {
  const fake = createFakeGithub();
  const p = createGithubProvider({ owner: 'me', repo: 'org', branch: 'main', getToken: async () => 'tok', fetch: fake.fetch });
  const blob = new Blob([new Uint8Array([0, 1, 2, 250])]);
  assert.deepEqual(await p.writeBytes('data/8d/x/a.bin', blob), { ok: true });
  assert.equal(fake.calls.at(-1).body.content, Buffer.from([0, 1, 2, 250]).toString('base64'));
  assert.deepEqual(await p.writeBytes('data/8d/x/a.bin', blob), { ok: false, exists: true });
});

test('attach: WebDAV creates a file from bytes, with its folders, and never replaces one', async () => {
  const fake = createFakeWebdav();
  const p = createWebdavProvider({ baseUrl: 'https://h.example/dav/', getCredentials: async () => ({ username: 'me', password: 'pw' }), fetch: fake.fetch });
  assert.deepEqual(await p.writeBytes('data/8d/x/a.bin', new Blob(['hi'])), { ok: true });
  assert.ok(fake.files.has('data/8d/x/a.bin'));
  assert.deepEqual(await p.writeBytes('data/8d/x/a.bin', new Blob(['again'])), { ok: false, exists: true });
});

test('attach: the memory interface keeps bytes, sizes them and refuses to replace', async () => {
  const app = createMemoryInterface();
  assert.deepEqual(await app.storage.writeBytes('github:data/a.png', new Blob(['12345'])), { ok: true });
  assert.deepEqual(await app.storage.writeBytes('github:data/a.png', new Blob(['x'])), { ok: false, exists: true });
  assert.equal((await app.storage.readBytes('github:data/a.png')).size, 5);
  assert.deepEqual((await app.storage.entries('github:data/')).map((e) => [e.name, e.size]), [['github:data/a.png', 5]]);
});
