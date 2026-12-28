// Renaming, moving and copying files: each storage, from one storage to another, the open tab, and what is said first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBrowserInterface } from '../app/interface/browser.js';
import { createNativeInterface } from '../app/interface/native.js';
import { createMemoryInterface } from '../app/interface/memory.js';
import { NetworkUnavailable } from '../app/interface/contract.js';
import { createLocalProvider } from '../app/storage/local.js';
import { createMemoryKv } from '../app/storage/kv-memory.js';
import { createCachedProvider } from '../app/storage/cached.js';
import { createGithubProvider } from '../app/storage/github.js';
import { createWebdavProvider } from '../app/storage/webdav.js';
import { withCrypt } from '../app/storage/crypt.js';
import { withCoding } from '../core/coding.js';
import { folderBound, movingWarning } from '../core/moving.js';
import { createRecent } from '../app/ui/recent.js';
import { createSession } from '../app/ui/session.js';
import { createFakeGithub } from './fake-github.js';
import { createFakeWebdav } from './fake-webdav.js';
import { createMockShell } from './native-mock.js';

const github = (opts) => { const fake = createFakeGithub(opts); return { fake, p: createGithubProvider({ owner: 'me', repo: 'org', branch: 'main', getToken: async () => 'tok', fetch: fake.fetch }) }; };
const webdav = (opts) => { const fake = createFakeWebdav(opts); return { fake, p: createWebdavProvider({ baseUrl: 'https://dav.example/dav/', getCredentials: async () => ({ username: 'me', password: 'pw' }), fetch: fake.fetch }) }; };
const local = () => createLocalProvider(createMemoryKv());
const make = { local: () => local(), github: () => github().p, webdav: () => webdav().p };

test('rename-visited-file: the file, the tab, its mode, and its unsaved edits are as in Emacs 30.1', async () => {
  const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-rename.json', import.meta.url)));
  assert.ok(cases.length >= 14);
  for (const c of cases) {
    const app = createMemoryInterface();
    for (const [f, t] of Object.entries(c.files)) await app.storage.write(`local:${f}`, t);
    const s = createSession({ app });
    const { id } = await s.openFile('local:f.org');
    if (c.edit) s.setText(id, c.files['f.org'].replace('first', `${c.edit}first`));
    const r = await app.storage.move('local:f.org', `local:${c.to}`);
    if (r.ok) s.rename(id, `local:${c.to}`, r);
    assert.equal(r.ok ? null : `File already exists: ${c.to}`, c.error, c.id);
    const b = s.state().buffers[0];
    assert.deepEqual({ file: b.name.slice(6), mode: b.mode, modified: b.dirty, text: b.text }, { file: c.buffer.file, mode: c.buffer.mode, modified: c.buffer.modified, text: c.buffer.text }, c.id);
    const disk = {}; for (const e of await app.storage.entries()) disk[e.name.slice(6)] = (await app.storage.read(e.name)).text;
    assert.deepEqual(disk, c.disk, c.id);
  }
});

for (const [name, provider] of Object.entries(make)) {
  test(`${name}: move renames, moves into a folder, refuses a name that is taken unless told to replace it, and says when there is no file`, async () => {
    const p = provider();
    const a = await p.write('a.org', 'one'); await p.write('b.org', 'two');
    assert.deepEqual(await p.move('a.org', 'b.org'), { ok: false, reason: 'exists' });
    assert.equal((await p.read('a.org')).text, 'one'); assert.equal((await p.read('b.org')).text, 'two');
    const r = await p.move('a.org', 'deep/down/a é.org');
    assert.equal(r.ok, true); assert.equal(r.was, a.version);
    assert.equal(await p.read('a.org'), null);
    const now = await p.read('deep/down/a é.org');
    assert.equal(now.text, 'one'); assert.equal(now.version, r.version);
    assert.equal((await p.write('deep/down/a é.org', 'more', { baseVersion: r.version })).ok, true, 'the version it gives is good for the next save');
    assert.equal((await p.move('deep/down/a é.org', 'b.org', { replace: true })).ok, true);
    assert.deepEqual(await p.list(), ['b.org']); assert.equal((await p.read('b.org')).text, 'more');
    assert.deepEqual(await p.move('zz.org', 'y.org'), { ok: false, reason: 'missing' });
  });
}

test('github: a rename is one commit that never forces the branch, and is done again on top of a commit that came in between', async () => {
  const { p, fake } = github();
  await p.write('a.org', 'one'); fake.calls.length = 0;
  fake.interrupt(() => fake.setRaw('other.org', 'theirs'));
  assert.equal((await p.move('a.org', 'b.org')).ok, true);
  const moves = fake.calls.filter((c) => c.method === 'PATCH');
  assert.equal(moves.length, 2); assert.ok(moves.every((c) => c.body.force === false && c.path.endsWith('/git/refs/heads/main')));
  assert.deepEqual([...fake.files.keys()].sort(), ['b.org', 'other.org']);
  const made = fake.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/git/commits')).at(-1).body;
  assert.equal(made.message, 'Rename a.org to b.org');
  assert.ok(!fake.calls.some((c) => c.path.includes('/contents/')));
});

test('webdav: a server that does not let MOVE through is told apart from one that cannot be reached', async () => {
  const { p } = webdav({ moves: false });
  await p.write('a.org', 'one');
  await assert.rejects(p.move('a.org', 'b.org'), /not to MOVE.*Destination and Overwrite/);
  assert.equal((await p.read('a.org')).text, 'one');
});

test('cache: a rename takes the saved copy along, and is refused offline or while a change is unsent', async () => {
  const state = { on: true };
  const { p: remote } = github();
  const cache = createMemoryKv();
  const p = createCachedProvider({ remote, cache, isOnline: () => state.on });
  const w = await p.write('a.org', 'one');
  state.on = false;
  await assert.rejects(p.move('a.org', 'b.org'), NetworkUnavailable);
  await p.write('a.org', 'two', { baseVersion: w.version });
  state.on = true;
  await assert.rejects(p.move('a.org', 'b.org'), /a\.org has changes that are not sent yet/);
  await p.sync();
  assert.equal((await p.move('a.org', 'b.org')).ok, true);
  assert.deepEqual(await cache.keys(), ['b.org']);
  state.on = false;
  assert.equal((await p.read('b.org')).text, 'two');
});

test('from one storage to another the copy is checked before the original goes, and the bytes stay the same', async () => {
  const g = github(); const d = webdav(); const heard = [];
  const app = createBrowserInterface({ providers: { local: local(), github: g.p, webdav: d.p }, env: {} });
  const codings = new Map();
  app.storage = withCoding(app.storage, { kept: { get: (n) => codings.get(n) ?? null, set: (n, c) => codings.set(n, c) }, ask: async () => false });
  const bytes = Buffer.from('* Caf\xe9\r\nna\xefve\r\n', 'latin1');
  d.fake.setRaw('l.org', new Uint8Array(bytes));
  await app.storage.read('webdav:l.org');
  app.storage.watch('webdav:l.org', (n) => heard.push(n));
  assert.equal((await app.storage.move('webdav:l.org', 'webdav:m.org')).ok, true);
  assert.deepEqual(heard, ['webdav:l.org']); assert.equal(codings.get('webdav:m.org'), 'latin-1-dos'); assert.equal(codings.get('webdav:l.org'), null);
  assert.ok(Buffer.from(d.fake.files.get('m.org').raw).equals(bytes));
  await app.storage.write('local:a.org', 'one');
  const r = await app.storage.move('local:a.org', 'github:x/a.org');
  assert.equal(r.ok, true); assert.equal(g.fake.files.get('x/a.org').text, 'one'); assert.equal(await app.storage.read('local:a.org'), null);
  // a write that goes wrong leaves the original
  const write = d.p.write; d.p.write = async (path, text, o) => write(path, text.slice(1), o);
  await assert.rejects(app.storage.move('github:x/a.org', 'webdav:a.org'), /not written whole; x\/a\.org is still there/);
  assert.ok(g.fake.files.has('x/a.org'));
  d.p.write = write;
  assert.deepEqual(await app.storage.move('github:x/a.org', 'webdav:m.org'), { ok: false, reason: 'exists' });
  assert.equal((await app.storage.copy('github:x/a.org', 'local:c.org')).ok, true);
  assert.ok(g.fake.files.has('x/a.org')); assert.equal((await app.storage.read('local:c.org')).text, 'one');
  assert.deepEqual(await app.storage.copy('github:x/a.org', 'local:c.org'), { ok: false, reason: 'exists' });
});

test('app storage takes no file that is not text, and a browser cannot move a file picked on the device', async () => {
  const d = webdav(); d.fake.setRaw('p.gpg', new Uint8Array([0x8c, 0x0d, 4, 9, 3, 8]));
  const device = { read: async () => ({ text: 'x', version: '1' }) };
  const app = createBrowserInterface({ providers: { local: local(), webdav: d.p, device }, env: {} });
  await assert.rejects(app.storage.move('webdav:p.gpg', 'local:p.gpg'), /keeps only text files/); assert.ok(d.fake.files.has('p.gpg'));
  assert.equal(app.storage.canMove('device:n.org'), false); assert.equal(app.storage.canMove('local:n.org'), true);
  await assert.rejects(app.storage.move('device:n.org', 'local:n.org'), /cannot be renamed or moved/);
});

test('an encrypted file keeps .gpg in its name', async () => {
  const app = createMemoryInterface(); await app.storage.write('local:a.org', 'x'); await app.storage.write('local:b.org.gpg', '');
  const s = withCrypt(app.storage, async () => 'pw');
  await assert.rejects(s.move('local:a.org', 'local:a.org.gpg'), /Only an encrypted file can have \.gpg/);
  await assert.rejects(s.move('local:b.org.gpg', 'local:b.org'), /must keep \.gpg/);
  await assert.rejects(s.copy('local:b.org.gpg', 'local:b.org'), /must keep \.gpg/);
  assert.equal((await s.move('local:b.org.gpg', 'local:c.org.gpg')).ok, true);
});

test('Android: a file in a chosen folder is renamed by the shell, moved to another folder by copy, check and removal; a file picked by itself stays', async () => {
  const shell = createMockShell(); shell.willPickFolder('Notes', { 'a.org': 'one', 'b.org': 'two' }); shell.willPickFile('solo.org', 'x');
  const i = createNativeInterface({ providers: { local: local() }, bridge: await shell.connect(), env: {} });
  await i.files.pickFolder(); await shell.bridge.call('fs.pickFile', { mode: 'open' }).catch(() => {});
  assert.equal(i.storage.canMove('device:Notes/a.org'), true); assert.equal(i.storage.canMove('device:solo.org'), false); assert.equal(i.storage.canMove('device:Notes/'), false);
  assert.deepEqual(await i.storage.move('device:Notes/a.org', 'device:Notes/b.org'), { ok: false, reason: 'exists' });
  assert.equal((await i.storage.move('device:Notes/a.org', 'device:Notes/c.org')).ok, true);
  const r = await i.storage.move('device:Notes/c.org', 'device:Notes/old/c.org');
  assert.equal(r.ok, true); assert.equal((await i.storage.read('device:Notes/old/c.org')).version, r.version);
  assert.deepEqual((await i.storage.list('device:Notes/')).sort(), ['device:Notes/b.org', 'device:Notes/old/c.org']);
});

test('the tab: undo stays, a file with no copy in storage is still to be saved, and a copy that changed there is found at the next save', async () => {
  const app = createMemoryInterface(); await app.storage.write('local:a.org', 'one');
  const s = createSession({ app }); const { id } = await s.openFile('local:a.org');
  s.setText(id, 'one!'); await s.save(id);
  s.rename(id, 'local:b.org', await app.storage.move('local:a.org', 'local:b.org'));
  s.undo(id); assert.equal(s.state().buffers[0].text, 'one'); assert.equal((await s.save(id)).status, 'saved'); assert.equal((await app.storage.read('local:b.org')).text, 'one');
  const v = (await app.storage.read('local:b.org')).version; await app.storage.write('local:b.org', 'theirs', { baseVersion: v });
  s.rename(id, 'local:c.org', await app.storage.move('local:b.org', 'local:c.org'));
  s.setText(id, 'mine'); assert.equal((await s.save(id)).status, 'conflict');
  s.rename(id, 'local:d.org'); assert.equal(s.state().buffers[0].dirty, true); assert.equal(await app.storage.read('local:d.org'), null);
});

test('recent files keep their place under the new name', () => {
  const m = new Map(); const r = createRecent({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) });
  for (const n of ['c', 'b', 'a']) r.add(n);
  r.rename('b', 'c'); assert.deepEqual(r.list(), ['a', 'c']); r.rename('zz', 'y'); assert.deepEqual(r.list(), ['a', 'c']);
});

test('what depends on the folder: relative links, included and setup files, attachments; not addresses, headings and full paths', () => {
  const text = '#+SETUPFILE: setup.org\n#+include: "part.org" src\n* A :ATTACH:\n:PROPERTIES:\n:ID: 1\n:END:\n[[file:b.org::*X][b]] [[./c.png]] [[../d.org]] [[file:/x/e.org]] [[file:~/f.org]] [[file:github:g.org]] [[https://x.example/]] [[*A]]\n* B :ATTACH:\n:PROPERTIES:\n:DIR: /full\n:END:\n* C\n:PROPERTIES:\n:DIR: files\n:END:\n';
  assert.deepEqual(folderBound(text), { links: 5, attached: 2 });
  assert.equal(folderBound(text, { tag: null }).attached, 1);
  assert.equal(movingWarning('* A\n[[https://x.example/]]\n'), null);
  assert.match(movingWarning('[[file:b.org]]\n'), /^1 link in it is relative to its folder/);
  assert.match(movingWarning(text), /^5 links and the attachments of 2 headings in it are relative to its folder/);
});
