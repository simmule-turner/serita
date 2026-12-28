import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDeviceProvider } from '../app/storage/device.js';
import { createMemoryKv } from '../app/storage/kv-memory.js';
import { CapabilityUnavailable } from '../app/interface/contract.js';

class Handle {
  constructor(name, text = '') { this.name = name; this.text = text; this.mtime = 1000; this.granted = 'granted'; this.asked = 0; }
  async queryPermission() { return this.granted; }
  async requestPermission() { this.asked++; return this.granted; }
  async isSameEntry(o) { return o === this; }
  async getFile() { return { lastModified: this.mtime, arrayBuffer: async () => this.raw.slice().buffer }; }
  async createWritable() { let buf = new Uint8Array(); return { write: async (x) => { buf = x; }, close: async () => { this.raw = buf; this.mtime += 1; } }; }
  get text() { return new TextDecoder().decode(this.raw); }
  set text(t) { this.raw = new TextEncoder().encode(t); }
}
const make = (opts = {}) => {
  const env = { showOpenFilePicker: async () => [opts.open], showSaveFilePicker: async () => opts.save, ...opts.env };
  return createDeviceProvider({ kv: createMemoryKv(), env });
};

test('pick, read, write, and a stale version is refused', async () => {
  const h = new Handle('notes.org', 'one');
  const p = make({ open: h });
  const path = await p.pickOpen();
  assert.equal(path, 'notes.org');
  const r = await p.read(path);
  assert.deepEqual(r, { text: 'one', version: '1000' });
  const w = await p.write(path, 'two', { baseVersion: r.version });
  assert.deepEqual(w, { ok: true, version: '1001' });
  assert.equal(h.text, 'two');
  h.text = 'changed outside'; h.mtime = 5000;
  const stale = await p.write(path, 'three', { baseVersion: '1001' });
  assert.deepEqual(stale, { ok: false, conflict: { theirs: 'changed outside', theirsVersion: '5000' } });
  assert.equal(h.text, 'changed outside');
});

test('the same file picked twice is one name; a different file with the same name gets <2>', async () => {
  const a = new Handle('n.org'); const b = new Handle('n.org');
  let next = a;
  const p = make({ env: { showOpenFilePicker: async () => [next] } });
  assert.equal(await p.pickOpen(), 'n.org');
  assert.equal(await p.pickOpen(), 'n.org');
  next = b;
  assert.equal(await p.pickOpen(), 'n.org<2>');
  assert.deepEqual(await p.list(), ['n.org', 'n.org<2>']);
  assert.deepEqual(await p.entries('n.org<'), [{ path: 'n.org<2>', size: null }]);
});

test('a cancelled picker gives null, and an unsupported browser says so', async () => {
  const p = make({ env: { showOpenFilePicker: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); } } });
  assert.equal(await p.pickOpen(), null);
  const none = createDeviceProvider({ kv: createMemoryKv(), env: {} });
  await assert.rejects(none.pickOpen(), CapabilityUnavailable);
});

test('permission is asked for again, and refusing stops the read and the write', async () => {
  const h = new Handle('n.org', 'x');
  const p = make({ open: h });
  const path = await p.pickOpen();
  h.granted = 'prompt';
  await assert.rejects(p.read(path), CapabilityUnavailable);
  await assert.rejects(p.write(path, 'y', { baseVersion: '1000' }), CapabilityUnavailable);
  assert.equal(h.asked, 2);
  assert.equal(h.text, 'x');
});

test('save as: the picked new file reads empty and takes the first write', async () => {
  const h = new Handle('new.org', '');
  const p = make({ save: h });
  const path = await p.pickSave('new.org');
  const r = await p.read(path);
  assert.equal(r.text, '');
  assert.equal((await p.write(path, 'hello', { baseVersion: r.version })).ok, true);
  assert.equal(h.text, 'hello');
});

test('unknown names read as missing, write throws, and remove is not offered', async () => {
  const p = make({ open: new Handle('a.org') });
  assert.equal(await p.read('nope.org'), null);
  await assert.rejects(p.write('nope.org', 'x'), /not picked/);
  await assert.rejects(p.remove('nope.org'), CapabilityUnavailable);
});

// ---- folders (showDirectoryPicker) ----

class FileH {
  constructor(name, text = '') { this.kind = 'file'; this.name = name; this.text = text; this.mtime = 1000; }
  async getFile() { return { lastModified: this.mtime, size: this.raw.length, arrayBuffer: async () => this.raw.slice().buffer }; }
  async createWritable() { let buf = new Uint8Array(); return { write: async (x) => { buf = x; }, close: async () => { this.raw = buf; this.mtime += 1; } }; }
  get text() { return new TextDecoder().decode(this.raw); }
  set text(t) { this.raw = new TextEncoder().encode(t); }
}
class DirH {
  constructor(name) { this.kind = 'directory'; this.name = name; this.kids = new Map(); this.granted = 'granted'; this.asked = 0; }
  async queryPermission() { return this.granted; }
  async requestPermission() { this.asked++; return this.granted; }
  async isSameEntry(o) { return o === this; }
  async *entries() { yield* this.kids.entries(); }
  async getFileHandle(n, { create } = {}) {
    const k = this.kids.get(n);
    if (k?.kind === 'file') return k;
    if (k) throw Object.assign(new Error('x'), { name: 'TypeMismatchError' });
    if (!create) throw Object.assign(new Error('x'), { name: 'NotFoundError' });
    const f = new FileH(n); this.kids.set(n, f); return f;
  }
  async getDirectoryHandle(n, { create } = {}) {
    const k = this.kids.get(n);
    if (k?.kind === 'directory') return k;
    if (k) throw Object.assign(new Error('x'), { name: 'TypeMismatchError' });
    if (!create) throw Object.assign(new Error('x'), { name: 'NotFoundError' });
    const d = new DirH(n); this.kids.set(n, d); return d;
  }
}
const tree = () => {
  const root = new DirH('Notes');
  root.kids.set('a.org', new FileH('a.org', '* A\n'));
  const sub = new DirH('sub'); sub.kids.set('b.org', new FileH('b.org', '* B\n'));
  root.kids.set('sub', sub);
  return root;
};

test('a picked folder lists, reads and writes under its name, and a stale version is refused', async () => {
  const root = tree();
  const p = make({ env: { showDirectoryPicker: async () => root } });
  assert.equal(await p.pickFolder(), 'Notes');
  assert.deepEqual(await p.entries(''), [{ path: 'Notes/a.org', size: 4 }, { path: 'Notes/sub/b.org', size: 4 }]);
  assert.deepEqual(await p.entries('Notes/', { shallow: true }), [{ path: 'Notes/a.org', size: 4 }, { path: 'Notes/sub/', size: null, folder: true }]);
  assert.deepEqual(await p.read('Notes/sub/b.org'), { text: '* B\n', version: '1000' });
  assert.equal(await p.read('Notes/none.org'), null);
  assert.equal(await p.read('Notes/sub/none/x.org'), null);
  assert.deepEqual(await p.write('Notes/a.org', 'two', { baseVersion: '1000' }), { ok: true, version: '1001' });
  assert.equal(root.kids.get('a.org').text, 'two');
  root.kids.get('a.org').text = 'outside'; root.kids.get('a.org').mtime = 5000;
  assert.deepEqual(await p.write('Notes/a.org', 'three', { baseVersion: '1001' }), { ok: false, conflict: { theirs: 'outside', theirsVersion: '5000' } });
});

test('a file written under a folder is created, with the folders on its way', async () => {
  const root = tree();
  const p = make({ env: { showDirectoryPicker: async () => root } });
  await p.pickFolder();
  assert.deepEqual(await p.write('Notes/new/deep/c.org', 'hi'), { ok: true, version: '1001' });
  assert.equal(root.kids.get('new').kids.get('deep').kids.get('c.org').text, 'hi');
  await assert.rejects(p.write('Other/x.org', 'x'), /not picked/);
});

test('the same folder picked twice is one name; permission is asked again after a restart, and refusing stops the call', async () => {
  const root = tree();
  const kv = createMemoryKv();
  const env = { showDirectoryPicker: async () => root };
  const p = createDeviceProvider({ kv, env });
  assert.equal(await p.pickFolder(), 'Notes');
  assert.equal(await p.pickFolder(), 'Notes');
  root.granted = 'prompt';
  await assert.rejects(p.read('Notes/a.org'), CapabilityUnavailable);
  assert.ok(root.asked >= 1);
  root.granted = 'granted';
  assert.equal((await p.read('Notes/a.org')).text, '* A\n');
});

test('folders need showDirectoryPicker, and cancelling gives null', async () => {
  await assert.rejects(make().pickFolder(), CapabilityUnavailable);
  const p = make({ env: { showDirectoryPicker: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); } } });
  assert.equal(await p.pickFolder(), null);
});
