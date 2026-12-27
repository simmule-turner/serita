import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runContract } from './contract.js';
import { createBrowserInterface } from '../app/interface/browser.js';
import { createLocalProvider } from '../app/storage/local.js';
import { createMemoryKv } from '../app/storage/kv-memory.js';
import { CapabilityUnavailable } from '../app/interface/contract.js';

const fakeEnv = () => {
  let clip = '';
  return { navigator: { clipboard: { writeText: async (t) => { clip = t; }, readText: async () => clip } } };
};
const local = () => createLocalProvider(createMemoryKv());
// The contract suite stores to github: too, so the test configures a second provider.
const make = (extra = {}) => createBrowserInterface({ providers: { local: local(), github: local() }, env: fakeEnv(), ...extra });

runContract('browser', () => make());

test('browser: an unconfigured provider is unavailable, not silently local', async () => {
  const i = createBrowserInterface({ providers: { local: local() }, env: fakeEnv() });
  await assert.rejects(i.storage.read('github:home.org'), (e) => e instanceof CapabilityUnavailable && /github/.test(e.message));
  await assert.rejects(i.storage.write('webdav:x.org', 'q'), CapabilityUnavailable);
});

test('browser: capabilities follow what the environment has', () => {
  const none = createBrowserInterface({ providers: { local: local() }, env: {} }).capabilities();
  assert.equal(none.clipboard.available, false);
  assert.equal(none.links.available, false);
  assert.equal(none.files.available, false);
  assert.equal(none.notify.available, false);
  const some = make().capabilities();
  assert.equal(some.clipboard.available, true);
});

test('browser: links open in a new tab without an opener, and say whether the browser let them', async () => {
  const calls = []; let page = { opener: 'this page' };
  const app = createBrowserInterface({ providers: { local: createLocalProvider(createMemoryKv()) }, env: { open: (...a) => { calls.push(a); return page; } } });
  assert.equal(await app.links.open('https://example.com'), true);
  assert.deepEqual(calls, [['https://example.com', '_blank']]);
  assert.equal(page.opener, null);
  page = null;
  assert.equal(await app.links.open('https://example.org'), false);
});

test('browser: save hands the file to a download link', async () => {
  const log = [];
  const link = { click: () => log.push(['click', link.download, link.href]), remove: () => log.push(['remove']), };
  const env = {
    document: { createElement: () => link, body: { append: () => {} } },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL: (u) => log.push(['revoke', u]) },
    setTimeout: (f) => f(),
  };
  const i = createBrowserInterface({ providers: { local: local() }, env });
  assert.equal(await i.files.save('a.csv', new Blob(['1'])), true);
  assert.deepEqual(log, [['click', 'a.csv', 'blob:x'], ['remove'], ['revoke', 'blob:x']]);
  // a picture or PDF opens in another window, anything else is saved
  const opened = [];
  const j = createBrowserInterface({ providers: { local: local() }, env: { ...env, open: (...a) => opened.push(a) } });
  assert.equal(await j.files.open('p.png', new Blob(['x'], { type: 'image/png' })), true);
  assert.deepEqual(opened, [['blob:x', '_blank', 'noopener']]);
  log.length = 0;
  assert.equal(await j.files.open('d.docx', new Blob(['x'], { type: 'application/zip' })), true);
  assert.deepEqual(log.map((e) => e[0]), ['click', 'remove', 'revoke']);
  await assert.rejects(createBrowserInterface({ providers: { local: local() }, env: {} }).files.save('a', new Blob([])), /not available|unavailable|files/i);
});

test('browser: folders need the native apps', async () => {
  await assert.rejects(make().files.pickFolder(), CapabilityUnavailable);
});

test('browser: list with no prefix spans the configured providers only', async () => {
  const i = createBrowserInterface({ providers: { local: local() }, env: fakeEnv() });
  await i.storage.write('a.org', '1');
  assert.deepEqual(await i.storage.list(), ['local:a.org']);
});

test('browser: a watcher hears a change made in another tab, marked external, and not its own as external', async () => {
  const peers = new Set();
  class FakeChannel {
    constructor() { peers.add(this); }
    postMessage(data) { for (const p of peers) if (p !== this) p.onmessage?.({ data }); }
  }
  const tab = () => createBrowserInterface({ providers: { local: local() }, env: { ...fakeEnv(), BroadcastChannel: FakeChannel } });
  const a = tab();
  const b = tab();
  const seen = [];
  b.storage.watch('x.org', (n, external) => seen.push([n, external]));
  a.storage.watch('x.org', () => seen.push(['a heard']));
  await a.storage.write('x.org', '1');
  await b.storage.write('x.org', '2');
  assert.deepEqual(seen, [['a heard'], ['local:x.org', true], ['local:x.org', false], ['a heard']]);
});
