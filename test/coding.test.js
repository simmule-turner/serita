// Files that are not plain UTF-8 come back to storage with the same bytes, in every storage that keeps bytes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CodingCanceled, decodeBytes, encodeText, unwritable, withCoding } from '../core/coding.js';
import { createCachedProvider } from '../app/storage/cached.js';
import { createGithubProvider } from '../app/storage/github.js';
import { createMemoryKv } from '../app/storage/kv-memory.js';
import { createNativeDeviceProvider } from '../app/interface/native.js';
import { createWebdavProvider } from '../app/storage/webdav.js';
import { createFakeWebdav } from './fake-webdav.js';

const by = (...x) => Uint8Array.from(x.flatMap((v) => (typeof v === 'string' ? [...v].map((c) => c.charCodeAt(0)) : [v])));
const FILES = {
  'utf-8': [new TextEncoder().encode('* Café – 你\n'), '* Café – 你\n', undefined],
  'utf-8-dos': [by('* A\r\nb\r\n'), '* A\nb\n', 'utf-8-dos'],
  'latin-1-dos': [by('* Caf', 0xe9, '\r\nb'), '* Café\nb', 'latin-1-dos'],
  'utf-8-mac': [by('* A\rb\r'), '* A\nb\n', 'utf-8-mac'],
  'utf-8-cr': [by('* A\r\nb\nc\r\n'), '* A␍\nb\nc␍\n', 'utf-8-cr'],
  'latin-1-cr': [by(0xe9, '\r\nb\n'), 'é␍\nb\n', 'latin-1-cr'],
  'utf-8-bom': [by(0xef, 0xbb, 0xbf, '* A\n'), '* A\n', 'utf-8-bom'],
  'latin-1': [by('* Caf', 0xe9, '\n'), '* Café\n', 'latin-1'],
  'windows-1252': [by('* ', 0x93, 'Caf', 0xe9, 0x94, ' ', 0x80, '5\n'), '* “Café” €5\n', 'windows-1252'],
  'utf-16le': [by(0xff, 0xfe, '*', 0, ' ', 0, 0x60, 0x4f, '\n', 0), '* 你\n', 'utf-16le'],
  'utf-16be': [by(0xfe, 0xff, 0, '*', 0x4f, 0x60), '*你', 'utf-16be'],
};

test('every encoding is recognized, and the text gives the same bytes again', () => {
  for (const [name, [bytes, text, coding]] of Object.entries(FILES)) {
    const got = decodeBytes(bytes);
    assert.deepEqual([got.text, got.coding], [text, coding], name);
    assert.deepEqual(encodeText(got.text, got.coding), bytes, name);
  }
});
test('no file of any bytes changes by being read and written', () => {
  let seed = 7; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const all = Uint8Array.from({ length: 256 }, (_, i) => i);
  const files = [all, by(0xff, 0xfe, 0, 0xd8), by(0xff, 0xfe, 1), by(0xef, 0xbb, 0xbf), by(0xef, 0xbb, 0xbf, 0xe9), new Uint8Array(), ...Array.from({ length: 400 }, () => Uint8Array.from({ length: rnd(40) }, () => (rnd(3) ? rnd(256) : [0xff, 0xfe, 0xef, 0xbb, 0xbf, 0xc3, 0xa9, 13, 10][rnd(9)])))];
  for (const f of files) { const { text, coding } = decodeBytes(f); assert.deepEqual(encodeText(text, coding), f, `${coding}: ${f}`); }
});
test('what an encoding cannot write is named', () => {
  assert.deepEqual(unwritable('é € 😀 €', 'latin-1'), ['€', '😀']);
  assert.deepEqual(unwritable('é € 😀', 'windows-1252'), ['😀']);
  assert.deepEqual(unwritable('😀', undefined), []);
  assert.throws(() => encodeText('€', 'latin-1'), /Latin-1 has no €/);
});

const b64 = (b) => Buffer.from(b).toString('base64');
/** Each storage with one file of these bytes: { provider, bytes() }. */
const STORAGES = {
  github: (start) => {
    let now = start, n = 1;
    const reply = (json) => ({ status: 200, json: async () => json, headers: { get: () => null } });
    return { bytes: () => now, provider: createGithubProvider({ owner: 'o', repo: 'r', branch: 'main', getToken: async () => 't', fetch: async (u, o = {}) => {
      if (o.method === 'PUT') { now = new Uint8Array(Buffer.from(JSON.parse(o.body).content, 'base64')); return reply({ content: { sha: `s${++n}` } }); }
      return reply({ type: 'file', encoding: 'base64', content: b64(now), sha: `s${n}`, size: now.length });
    } }) };
  },
  webdav: (start) => {
    const fake = createFakeWebdav(); fake.setRaw('a.org', start);
    return { bytes: () => fake.files.get('a.org').raw, provider: createWebdavProvider({ baseUrl: 'https://h/dav/', getCredentials: async () => ({ username: 'me', password: 'pw' }), fetch: fake.fetch }) };
  },
  'the Android app': (start) => {
    let now = start, n = 1; // as Storage.kt answers
    return { bytes: () => now, provider: createNativeDeviceProvider(async (m, a) => {
      if (m === 'fs.read') { let t = null; try { t = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(now); } catch { /* not UTF-8 */ } return { ...(t === null || t.startsWith('\ufeff') ? { base64: b64(now) } : { text: t }), version: `v${n}` }; }
      now = a.base64 === undefined ? new TextEncoder().encode(a.text) : new Uint8Array(Buffer.from(a.base64, 'base64')); return { ok: true, version: `v${++n}` };
    }) };
  },
};
const memory = () => { const m = new Map(); return { get: (k) => m.get(k) ?? null, set: (k, v) => { if (v) m.set(k, v); else m.delete(k); }, m }; };

test('reading, editing and saving keeps the encoding in each storage, also through the saved copies', async () => {
  for (const [where, make] of Object.entries(STORAGES)) for (const cached of [false, true]) for (const [name, [bytes, text, coding]] of Object.entries(FILES)) {
    const s = make(bytes); const kept = memory();
    const storage = withCoding(cached ? createCachedProvider({ remote: s.provider, cache: createMemoryKv() }) : s.provider, { kept, ask: async () => assert.fail('asked') });
    const r = await storage.read('a.org');
    assert.equal(r.text, text, `${where} ${name}`);
    const w = await storage.write('a.org', r.text, { baseVersion: r.version });
    assert.deepEqual([w.ok, s.bytes()], [true, bytes], `${where} ${name} unchanged`);
    await storage.write('a.org', `${r.text}é`, { baseVersion: w.version });
    assert.deepEqual(s.bytes(), encodeText(`${text}é`, coding), `${where} ${name} edited`);
  }
});
test('an edit saved without a connection is sent in the encoding of the file', async () => {
  const s = STORAGES.github(FILES['latin-1'][0]); let online = true;
  const cached = createCachedProvider({ remote: s.provider, cache: createMemoryKv(), isOnline: () => online });
  const storage = withCoding(cached, { kept: memory(), ask: async () => false });
  const r = await storage.read('a.org'); online = false;
  await storage.write('a.org', '* Cafés\n', { baseVersion: r.version });
  assert.equal((await storage.read('a.org')).text, '* Cafés\n');
  online = true; await cached.sync();
  assert.deepEqual(s.bytes(), by('* Caf', 0xe9, 's\n'));
});
test('a letter the encoding lacks: asked, then UTF-8 or nothing', async () => {
  const s = STORAGES.github(FILES['latin-1'][0]); const kept = memory(); const asked = []; let yes = false;
  const storage = withCoding(s.provider, { kept, ask: async (q) => { asked.push(q); return yes; } });
  const r = await storage.read('a.org');
  await assert.rejects(storage.write('a.org', 'é €', { baseVersion: r.version }), CodingCanceled);
  assert.deepEqual([asked[0], s.bytes()], [{ name: 'a.org', coding: 'Latin-1', chars: ['€'] }, FILES['latin-1'][0]]);
  yes = true; await storage.write('a.org', 'é €', { baseVersion: r.version });
  assert.deepEqual([new TextDecoder().decode(s.bytes()), kept.get('a.org')], ['é €', null]);
});
test('saved under another name, the encoding goes along', async () => {
  const wrote = []; const kept = memory(); kept.set('old.org', 'latin-1');
  const storage = withCoding({ write: async (name, text, o) => { wrote.push([name, o]); return { ok: true, version: '1' }; } }, { kept, ask: async () => false });
  await storage.write('new.org', 'é', { from: 'old.org' }); await storage.write('other.org', 'é');
  assert.deepEqual(wrote, [['new.org', { coding: 'latin-1' }], ['other.org', {}]]);
  assert.equal(kept.get('new.org'), 'latin-1');
});
test('a copy kept before encodings were read is asked for again', async () => {
  const s = STORAGES.github(FILES['latin-1'][0]); const cache = createMemoryKv();
  await cache.update('a.org', () => ({ write: { base: { text: '* Caf\ufffd\n', version: 's1' }, seq: 0 }, result: undefined }));
  const p = createCachedProvider({ remote: s.provider, cache });
  assert.deepEqual([(await p.read('a.org', { cached: true })).text], ['* Café\n']);
});
