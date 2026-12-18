import test from 'node:test';
import assert from 'node:assert/strict';
import { isSecureUrl, requireSecureUrl } from '../app/storage/secure-url.js';
import { createWebdavProvider } from '../app/storage/webdav.js';
import { createCollection } from '../app/storage/davsync.js';

test('https and this device are secure; other http is not', () => {
  for (const u of ['https://h.example/dav/', 'http://localhost:8080/dav/', 'http://127.0.0.1/x', 'http://[::1]:5232/']) assert.ok(isSecureUrl(u), u);
  for (const u of ['http://h.example/dav/', 'http://192.168.1.5/', 'ftp://h.example/', 'h.example/dav', '', 'http://localhost.evil.example/']) assert.ok(!isSecureUrl(u), u);
  assert.throws(() => requireSecureUrl('http://h.example/', 'Server address'), /Server address must start with https:\/\//);
});

test('WebDAV and CalDAV send nothing to an http address', async () => {
  let sent = 0;
  const fetch = async () => { sent++; return new Response('', { status: 200 }); };
  const dav = createWebdavProvider({ baseUrl: 'http://h.example/dav/', getCredentials: async () => ({ username: 'u', password: 'p' }), fetch });
  await assert.rejects(() => dav.list?.('') ?? dav.read('a.org'), /must start with https:\/\//);
  const col = createCollection({ url: 'http://h.example/cal/', username: 'u', password: 'p', fetch });
  await assert.rejects(() => col.list(), /must start with https:\/\//);
  assert.equal(sent, 0);
});
