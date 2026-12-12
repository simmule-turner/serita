import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runContract } from './contract.js';
import { createNativeInterface } from '../app/interface/native.js';
import { createLocalProvider } from '../app/storage/local.js';
import { createMemoryKv } from '../app/storage/kv-memory.js';
import { CapabilityUnavailable } from '../app/interface/contract.js';
import { createMockShell } from './native-mock.js';

const local = () => createLocalProvider(createMemoryKv());
async function make(opts) {
  const shell = createMockShell(opts);
  const bridge = await shell.connect();
  const i = createNativeInterface({ providers: { local: local(), github: local() }, bridge, env: {} });
  return { i, shell };
}

// The same suite the browser and memory implementations pass; it needs a fresh interface per test, and the mock's answers are ready after one tick.
const pending = [];
runContract('native (mock shell)', () => {
  const shell = createMockShell();
  const hello = shell.bridge.call('hello'); // the page's first request; the key it returns goes with every later one
  const bridge = { call: async (...a) => { await hello; return shell.bridge.call(...a); }, on: shell.bridge.on, info: { platform: 'android', capabilities: { notify: { available: true }, links: { available: true }, clipboard: { available: true }, files: { available: true } } } };
  const i = createNativeInterface({ providers: { local: local(), github: local() }, bridge, env: {} });
  pending.push(i);
  return i;
});

test('native: capabilities follow what the shell reports', async () => {
  const { i } = await make({ capabilities: { notify: { available: false, reason: 'notifications are turned off for this app' } } });
  const c = i.capabilities();
  assert.equal(c.notify.available, false);
  assert.equal(c.notify.reason, 'notifications are turned off for this app');
  assert.equal(c.files.available, true);
  await assert.rejects(i.notify.schedule({ id: 'a', at: new Date(), title: 't' }), (e) => e instanceof CapabilityUnavailable && e.capability === 'notify');
});

test('native: a reminder is scheduled once per id and can be cancelled', async () => {
  const { i, shell } = await make();
  await i.notify.schedule({ id: 'a', at: new Date(5000), title: 'one', body: 'b' });
  await i.notify.schedule({ id: 'a', at: new Date(6000), title: 'two' });
  assert.equal(shell.log.notifications.size, 1);
  assert.deepEqual(shell.log.notifications.get('a'), { at: 6000, title: 'two', body: undefined });
  await i.notify.cancel('a');
  assert.equal(shell.log.notifications.size, 0);
});

test('native: links, clipboard and the pickers go to the shell', async () => {
  const { i, shell } = await make();
  await i.links.open('mailto:a@example.org');
  assert.deepEqual(shell.log.links, ['mailto:a@example.org']);
  await i.clipboard.write('héllo');
  assert.equal(await i.clipboard.read(), 'héllo');
  shell.willPickOpen('x.org', '* A\n');
  assert.deepEqual(await i.files.pickOpen(), { name: 'x.org', text: '* A\n' });
  assert.equal(await i.files.pickOpen(), null);
  shell.willPickSave(true);
  assert.equal(await i.files.pickSave('y.org', 'text'), true);
  assert.equal(await i.files.pickSave('y.org', 'text'), false);
  assert.deepEqual(shell.log.saved, [{ name: 'y.org', text: 'text' }]);
  // a file the page made goes to the shell as bytes, and backing out is false
  shell.willPickSave(true);
  assert.equal(await i.files.save('table.csv', new Blob(['a,é\n'])), true);
  assert.equal(await i.files.save('table.csv', new Blob(['x'])), false);
  assert.deepEqual(shell.log.saved.at(-1), { name: 'table.csv', text: 'a,é\n' });
  // a file to look at goes to the phone's viewer
  assert.equal(await i.files.open('pic.png', new Blob(['abc'])), true);
  assert.deepEqual(shell.log.opened, [{ name: 'pic.png', text: 'abc' }]);
});

test('native: a folder the user grants shows its files under its name', async () => {
  const { i, shell } = await make();
  shell.willPickFolder('Notes', { 'a.org': '* A\n', 'sub/b.org': 'héllo' });
  assert.equal(await i.files.pickFolder(), 'Notes');
  assert.deepEqual(await i.storage.list('device:'), ['device:Notes/a.org', 'device:Notes/sub/b.org']);
  assert.deepEqual((await i.storage.entries('device:Notes/')).map((e) => [e.name, e.size]), [['device:Notes/a.org', 4], ['device:Notes/sub/b.org', 6]]);
  assert.deepEqual((await i.storage.entries('device:Notes/', { shallow: true })).map((e) => [e.name, e.folder ?? false]), [['device:Notes/a.org', false], ['device:Notes/sub/', true]]);
  assert.equal((await i.storage.read('device:Notes/sub/b.org')).text, 'héllo');
  assert.equal(await i.storage.read('device:Notes/none.org'), null);
});

test('native: a file over 16 MB is refused with a message, not read', async () => {
  const { i, shell } = await make();
  shell.willPickFolder('Notes', { 'big.org': 'x'.repeat(16 * 1024 * 1024 + 1), 'ok.org': 'fine' });
  await i.files.pickFolder();
  await assert.rejects(() => i.storage.read('device:Notes/big.org'), /larger than 16 MB/);
  assert.equal((await i.storage.read('device:Notes/ok.org')).text, 'fine');
});

test('native: saving into a granted folder checks the version, and a new file needs none', async () => {
  const { i, shell } = await make();
  shell.willPickFolder('Notes', { 'a.org': 'one' });
  await i.files.pickFolder();
  const r = await i.storage.read('device:Notes/a.org');
  assert.equal((await i.storage.write('device:Notes/a.org', 'two', { baseVersion: r.version })).ok, true);
  const stale = await i.storage.write('device:Notes/a.org', 'mine', { baseVersion: r.version });
  assert.equal(stale.ok, false);
  assert.equal(stale.conflict.theirs, 'two');
  shell.touch('Notes/a.org', 'changed elsewhere');
  const late = await i.storage.write('device:Notes/a.org', 'again', { baseVersion: (await i.storage.read('device:Notes/a.org')).version.replace(/^\d+/, '1') });
  assert.equal(late.ok, false);
  const fresh = await i.storage.write('device:Notes/new/c.org', 'made');
  assert.equal(fresh.ok, true);
  assert.equal((await i.storage.read('device:Notes/new/c.org')).text, 'made');
  assert.equal((await i.storage.write('device:Notes/new/c.org', 'x')).ok, false);
  await i.storage.remove('device:Notes/new/c.org');
  assert.equal(await i.storage.read('device:Notes/new/c.org'), null);
});

test('native: a picked file keeps its name here, a second file of that name gets <2>, and Open does not delete', async () => {
  const { i, shell } = await make();
  shell.willPickFile('todo.org', 'a');
  shell.willPickFile('todo.org', 'b');
  const device = i.storage;
  assert.ok(device);
  const a = await (await import('../app/interface/native.js')).createNativeDeviceProvider(shell.bridge.call).pickOpen();
  const b = await (await import('../app/interface/native.js')).createNativeDeviceProvider(shell.bridge.call).pickOpen();
  assert.deepEqual([a, b], ['todo.org', 'todo.org<2>']);
  assert.equal((await i.storage.read('device:todo.org<2>')).text, 'b');
  await assert.rejects(i.storage.remove('device:todo.org'), CapabilityUnavailable);
});

test('native: attachments are bytes written into a granted folder, never over a file', async () => {
  const { i, shell } = await make();
  shell.willPickFolder('Notes', {});
  await i.files.pickFolder();
  const bytes = new Blob([Uint8Array.from([0, 255, 10, 13, 128])]);
  assert.deepEqual(await i.storage.writeBytes('device:Notes/data/pic.bin', bytes), { ok: true });
  assert.deepEqual(await i.storage.writeBytes('device:Notes/data/pic.bin', bytes), { ok: false, exists: true });
  const back = await i.storage.readBytes('device:Notes/data/pic.bin');
  assert.deepEqual([...new Uint8Array(await back.arrayBuffer())], [0, 255, 10, 13, 128]);
  assert.equal(await i.storage.readBytes('device:Notes/data/none.bin'), null);
});

test('native: a file outside what the user granted is unavailable, not local', async () => {
  const { i } = await make();
  await assert.rejects(i.storage.write('device:Other/x.org', 'q'), CapabilityUnavailable);
});

test('native: files opened and text shared by other apps are taken once, oldest first', async () => {
  const { i, shell } = await make();
  const seen = [];
  i.incoming.onArrive(() => seen.push('event'));
  const path = shell.sendOpen('plan.org', '* Plan\n');
  shell.sendShare('buy milk');
  assert.deepEqual(seen, ['event', 'event']);
  assert.deepEqual(await i.incoming.take(), [{ kind: 'open', path }, { kind: 'share', text: 'buy milk' }]);
  assert.deepEqual(await i.incoming.take(), []);
  // the opened file reads and writes as a picked file
  assert.equal((await i.storage.read(`device:${path}`)).text, '* Plan\n');
});

test('native: a file picked from the device has no folder beside it, so a tangle file is refused until a folder is granted', async () => {
  const { i, shell } = await make();
  const path = shell.sendOpen('plan.org', '* Plan\n');
  await assert.rejects(i.storage.write('device:plan.js', 'x'), (e) => e instanceof CapabilityUnavailable || e.code === 'unavailable');
  shell.willPickFolder('Code');
  const label = await i.files.pickFolder();
  assert.equal(label, 'Code');
  assert.equal((await i.storage.write(`device:${label}/plan.js`, 'x')).ok !== false, true);
  assert.equal(path, 'plan.org');
});

test('native: a request without the key from hello is refused, as one from a sandboxed preview frame would be', async () => {
  const { i, shell } = await make();
  assert.equal((await shell.postWithoutKey('clipboard.read')).ok, false);
  assert.equal((await shell.postWithoutKey('fs.remove', { path: 'Notes/a.org' })).payload.code, 'denied');
  assert.equal((await i.clipboard.read()) !== undefined, true);
});
