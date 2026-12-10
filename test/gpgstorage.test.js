import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withCrypt, PassphraseCanceled } from '../app/storage/crypt.js';
import { encryptSymmetric, decryptToText } from '../core/openpgp.js';

const gpgCli = JSON.parse(readFileSync(new URL('./fixtures/openpgp-symmetric.json', import.meta.url))).find((c) => c.name === 'x47-cr-gpgcli');

/** A storage that keeps text and, for binary files, bytes. */
function memory(files = {}) {
  let n = 0;
  return {
    files,
    async read(name) { const f = files[name]; return f === undefined ? null : { text: typeof f === 'string' ? f : new TextDecoder('utf-8').decode(f), version: String(n) }; },
    async readBytes(name) { const f = files[name]; return f === undefined ? null : new Blob([typeof f === 'string' ? new TextEncoder().encode(f) : f]); },
    async write(name, text) { files[name] = text; n++; return { ok: true, version: String(n) }; },
  };
}

test('other files pass through untouched', async () => {
  const base = memory({ 'a.org': '* A\n' });
  const s = withCrypt(base, () => { throw new Error('asked'); });
  assert.equal((await s.read('a.org')).text, '* A\n');
  await s.write('b.org', 'x');
  assert.equal(base.files['b.org'], 'x');
});

test('a .gpg file written by gpg (armored) opens with its passphrase and each save asks again, as Emacs does', async () => {
  const base = memory({ 'n.org.gpg': gpgCli.armor });
  const asked = [];
  const s = withCrypt(base, async (o) => { asked.push(o); return 'secret'; });
  assert.equal((await s.read('n.org.gpg')).text, gpgCli.text);
  await s.write('n.org.gpg', 'new text\n');
  assert.deepEqual(asked.map((o) => o.encrypting), [false, true]);
  await s.write('n.org.gpg', 'newer text\n');
  assert.equal(asked.length, 3);
  assert.match(base.files['n.org.gpg'], /^-----BEGIN PGP MESSAGE-----\n/);
  assert.equal(await decryptToText(base.files['n.org.gpg'], 'secret'), 'newer text\n');
});

test('a binary .gpg file opens', async () => {
  const bytes = await encryptSymmetric('binary file\n', 'pw', { textMode: false, binary: true });
  const s = withCrypt(memory({ 'n.gpg': bytes }), async () => 'pw');
  assert.equal((await s.read('n.gpg')).text, 'binary file\n');
});

test('a wrong passphrase asks again, and canceling stops', async () => {
  const base = memory({ 'n.gpg': await encryptSymmetric('x\n', 'right') });
  const tries = [];
  const s = withCrypt(base, async (o) => { tries.push(o.retry); return tries.length === 1 ? 'wrong' : 'right'; });
  assert.equal((await s.read('n.gpg')).text, 'x\n');
  assert.deepEqual(tries, [false, true]);
  const t = withCrypt(base, async () => undefined);
  await assert.rejects(t.read('n.gpg'), PassphraseCanceled);
});

test('a read that must not ask fails when the passphrase is not known', async () => {
  const base = memory({ 'n.gpg': await encryptSymmetric('x\n', 'pw') });
  const s = withCrypt(base, async () => { throw new Error('asked'); });
  await assert.rejects(s.read('n.gpg', { cached: true }), PassphraseCanceled);
});

test('an empty .gpg file is an empty text', async () => {
  const s = withCrypt(memory({ 'n.gpg': '' }), () => { throw new Error('asked'); });
  assert.equal((await s.read('n.gpg')).text, '');
});
