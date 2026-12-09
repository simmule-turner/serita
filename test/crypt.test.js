import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decryptToText, encryptSymmetric } from '../core/openpgp.js';
import { plainOf, withEncrypted, armoredOf, withDecrypted, isEncrypted, cryptHeadings } from '../core/crypt.js';

const cases = JSON.parse(readFileSync(new URL('./fixtures/emacs-crypt.json', import.meta.url))).filter((c) => c.name !== 'cr-gpgfile');

test('entry layout matches org-encrypt-entry and org-decrypt-entry in Emacs 30.1 (Org 9.7.11)', async () => {
  for (const c of cases) {
    const { plain } = plainOf(c.decrypted, 0);
    const a = armoredOf(c.encrypted, 0);
    assert.ok(a, c.name);
    assert.equal(await decryptToText(a.armored, 'secret'), plain, `${c.name}: what is encrypted`);
    assert.equal(withEncrypted(c.decrypted, 0, a.armored), c.encrypted, `${c.name}: encrypting`);
    assert.equal(withDecrypted(c.encrypted, 0, plain), c.decrypted, `${c.name}: decrypting`);
    assert.equal(isEncrypted(c.encrypted, 0), true);
    assert.equal(isEncrypted(c.decrypted, 0), false);
  }
});

test('an encrypted entry is not encrypted again', () => {
  assert.equal(plainOf(cases[0].encrypted, 0), null);
  assert.equal(armoredOf(cases[0].decrypted, 0), null);
});

test('org-encrypt-entries picks the headings tagged crypt, not their children', async () => {
  const text = '* A :crypt:\nfirst\n** Inner :crypt:\nx\n* B\n** C :crypt:\nc\n* D :crypt:\nd\n';
  assert.deepEqual(cryptHeadings(text, { encrypted: false }), [0, 5, 7]);
  const armored = await encryptSymmetric('x\n', 'pw');
  let t = text;
  for (const line of cryptHeadings(t, { encrypted: false }).reverse()) t = withEncrypted(t, line, armored);
  assert.equal(cryptHeadings(t, { encrypted: true }).length, 3);
  assert.deepEqual(cryptHeadings(t, { encrypted: false }), []);
});
