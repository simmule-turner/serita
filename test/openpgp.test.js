import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encryptSymmetric, decryptToText, decryptSymmetric, dearmor, isArmored } from '../core/openpgp.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/openpgp-symmetric.json', import.meta.url)));

test('decrypts messages written by Emacs EasyPG and gpg', async () => {
  for (const c of cases) assert.equal(await decryptToText(c.armor, c.passphrase), c.text, c.name);
});

test('round trip: text mode and binary mode', async () => {
  const text = 'first line\nüñí ✓\n\nlast';
  const a = await encryptSymmetric(text, 'pw');
  assert.ok(isArmored(a) && a.endsWith('-----END PGP MESSAGE-----\n'));
  assert.equal(await decryptToText(a, 'pw'), text);
  const bin = await encryptSymmetric(text, 'pw', { textMode: false, binary: true });
  assert.ok(bin instanceof Uint8Array);
  const r = await decryptSymmetric(bin, 'pw');
  assert.equal(r.format, 'b');
  assert.equal(new TextDecoder().decode(r.bytes), text);
});

test('written messages have the packet layout gpg writes', async () => {
  const b = dearmor(await encryptSymmetric('x\n', 'pw'));
  assert.deepEqual([...b.slice(0, 6)], [0x8c, 0x0d, 4, 9, 3, 2]);
  assert.equal(b[14], 255);
  assert.equal(b[15], 0xd2);
});

test('wrong passphrase and damaged data are refused', async () => {
  const a = await encryptSymmetric('secret\n', 'pw');
  await assert.rejects(decryptToText(a, 'other'), /Bad passphrase/);
  const b = dearmor(a); b[b.length - 5] ^= 1;
  await assert.rejects(decryptToText(b, 'pw'), /integrity/);
  await assert.rejects(decryptToText('plain text', 'pw'), /Not an OpenPGP/);
});
