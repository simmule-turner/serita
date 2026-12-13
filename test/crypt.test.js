import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decryptToText, encryptSymmetric } from '../core/openpgp.js';
import { plainOf, withEncrypted, armoredOf, withDecrypted, isEncrypted, cryptHeadings, withoutDecrypted } from '../core/crypt.js';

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

test('an entry with an empty body, then another heading, as Emacs 30.1 gave it (0.1.149)', () => {
  const armor = '-----BEGIN PGP MESSAGE-----\n\nxx\n=yy\n-----END PGP MESSAGE-----\n';
  const roundtrip = (t, enc) => {
    const r = plainOf(t, 0);
    const e = withEncrypted(t, 0, armor);
    assert.equal(e, enc);
    assert.equal(withDecrypted(e, 0, r.plain), t);
  };
  roundtrip('* H :crypt:\n* Next\ntext\n', `* H :crypt:\n${armor}* Next\ntext\n`);
  roundtrip('* H :crypt:\n\n* Next\n', `* H :crypt:\n${armor}* Next\n`); // a body of only blank lines is encrypted whole
  roundtrip('* H :crypt:\n** C\n* Next\n', `* H :crypt:\n${armor}* Next\n`);
  roundtrip('* H :crypt:\n* M :crypt:\n* Next\n', `* H :crypt:\n${armor}* M :crypt:\n* Next\n`);
  roundtrip('* H :crypt:\n:PROPERTIES:\n:ID: x\n:END:\n* Next\n', `* H :crypt:\n:PROPERTIES:\n:ID: x\n:END:\n${armor}* Next\n`);
});

test('blank lines around the text of an entry, as Emacs 30.1 gave them (0.1.151)', () => {
  const armor = '-----BEGIN PGP MESSAGE-----\n\nxx\n=yy\n-----END PGP MESSAGE-----\n';
  const same = (t, enc) => {
    const r = plainOf(t, 0);
    const e = withEncrypted(t, 0, armor);
    assert.equal(e, enc.replace('PGP\n', armor), t);
    assert.equal(withDecrypted(e, 0, r.plain), t);
    assert.equal(isEncrypted(e, 0), true);
  };
  same('* H :crypt:\n\n\n* Next\n', '* H :crypt:\nPGP\n* Next\n');
  same('* H :crypt:\n\n\n\n* Next\n', '* H :crypt:\nPGP\n* Next\n');
  same('* H :crypt:\n  \n* Next\n', '* H :crypt:\nPGP\n* Next\n');
  same('* H :crypt:\n\t\n* Next\n', '* H :crypt:\nPGP\n* Next\n');
  same('* H :crypt:\n\n', '* H :crypt:\nPGP\n');
  same('* H :crypt:\nsecret\n\n', '* H :crypt:\nPGP\n\n');
  same('* H :crypt:\n\nsecret\n\n* Next\n', '* H :crypt:\n\nPGP\n\n* Next\n'); // a blank line before the text stays outside
  same('* H :crypt:\n\n** C\n* Next\n', '* H :crypt:\n\nPGP\n* Next\n');
  same('* H :crypt:\nsecret\n  \n\n* Next\n', '* H :crypt:\nPGP\n  \n\n* Next\n');
  same('* H :crypt:\n:PROPERTIES:\n:ID: x\n:END:\n\n* Next\n', '* H :crypt:\n:PROPERTIES:\n:ID: x\n:END:\nPGP\n* Next\n');
});

test('a heading with no line break at the end of the buffer gets one, so the block starts a line and can be found again (0.1.155)', () => {
  const armor = '-----BEGIN PGP MESSAGE-----\n\nxx\n=yy\n-----END PGP MESSAGE-----\n';
  const e = withEncrypted('* H :crypt:', 0, armor);
  assert.equal(e, `* H :crypt:\n${armor}`);
  assert.equal(isEncrypted(e, 0), true);
  assert.equal(withDecrypted(e, 0, ''), '* H :crypt:\n');
});

test('entry layouts of run 0.1.177: where the message goes and which blank lines stay (Emacs 30.1, Org 9.7.11)', () => {
  const cases = JSON.parse(readFileSync(new URL('./fixtures/oracle/crypt-layouts.json', import.meta.url)));
  for (const c of cases) {
    const a = armoredOf(c.encrypted, 0);
    assert.ok(a, c.id);
    const { plain } = plainOf(c.decrypted, 0);
    assert.equal(withEncrypted(c.decrypted, 0, a.armored), c.encrypted, `${c.id}: encrypting`);
    assert.equal(withDecrypted(c.encrypted, 0, plain), c.decrypted, `${c.id}: decrypting`);
  }
});

test('a copy kept for a restart has the decrypted entries put back as they were', () => {
  const armored = '-----BEGIN PGP MESSAGE-----\n\nabc\n=x\n-----END PGP MESSAGE-----\n';
  const typed = '* A :crypt:\nsecret edited\n* B :crypt:\nother\n* C\ntext\n';
  const out = withoutDecrypted(typed, [{ head: '* A :crypt:', armored }]);
  assert.equal(out, `* A :crypt:\n${armored}* B :crypt:\nother\n* C\ntext\n`);
  assert.ok(!out.includes('secret'));
  assert.equal(withoutDecrypted(typed, [{ head: '* Gone :crypt:', armored }]), typed); // a heading that changed cannot be matched
  assert.equal(withoutDecrypted(out, [{ head: '* A :crypt:', armored }]), out); // an entry that is encrypted again is left alone
});
