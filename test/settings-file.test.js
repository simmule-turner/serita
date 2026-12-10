import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportSettings, importSettings, inspectSettingsFile, settingsFileName, SettingsFileError } from '../core/settings-file.js';

const settings = { 'editor.tab-width': '8', 'ui.note': 'a "quoted"\nline ✓' };
const secrets = { 'github.token': 'ghp_example', 'webdav.password': 'pä ss' };
const date = '2026-11-21';

test('file name carries the date', () => {
  assert.equal(settingsFileName(date), 'serita-settings-2026-11-21.org');
});

test('without a passphrase: plain Org, round trip, secrets readable', async () => {
  const t = await exportSettings({ settings, secrets, date });
  assert.match(t, /^#\+TITLE: Serita settings\n#\+EXPORTED: 2026-11-21\n/);
  assert.match(t, /:github\.token: "ghp_example"/);
  assert.deepEqual(inspectSettingsFile(t), { settings, encrypted: false, secretCount: 2 });
  assert.deepEqual(await importSettings(t), { settings, secrets });
});

test('with a passphrase: secrets are not in the text and need the passphrase', async () => {
  const t = await exportSettings({ settings, secrets, passphrase: 'correct horse', date });
  assert.ok(!t.includes('ghp_example') && !t.includes('ss'.repeat(3)));
  assert.match(t, /\n\* Secrets :crypt:\n-----BEGIN PGP MESSAGE-----\n/);
  assert.deepEqual(inspectSettingsFile(t), { settings, encrypted: true, secretCount: null });
  assert.deepEqual(await importSettings(t, { passphrase: 'correct horse' }), { settings, secrets });
});

test('encrypting twice gives different text (fresh salt)', async () => {
  const a = await exportSettings({ settings, secrets, passphrase: 'x', date });
  const b = await exportSettings({ settings, secrets, passphrase: 'x', date });
  assert.notEqual(a, b);
});

test('missing or wrong passphrase stops with a clear code', async () => {
  const t = await exportSettings({ settings, secrets, passphrase: 'right', date });
  await assert.rejects(importSettings(t), (e) => e instanceof SettingsFileError && e.code === 'needs-passphrase');
  await assert.rejects(importSettings(t, { passphrase: 'wrong' }), (e) => e.code === 'bad-passphrase');
});

test('a damaged ciphertext is reported as a bad passphrase, never half-applied', async () => {
  const t = await exportSettings({ settings, secrets, passphrase: 'right', date });
  const bad = t.replace(/\n([A-Za-z0-9+/])/, (m, c) => '\n' + (c === 'A' ? 'B' : 'A'));
  await assert.rejects(importSettings(bad, { passphrase: 'right' }), (e) => e.code === 'bad-passphrase');
});

test('other files and bad keys are refused', async () => {
  await assert.rejects(importSettings('* Notes\nhello\n'), (e) => e.code === 'not-settings');
  await assert.rejects(importSettings('#+TITLE: Serita settings\n* Settings\n'), (e) => e.code === 'not-settings');
  await assert.rejects(exportSettings({ settings: { 'bad key': '1' }, secrets: {}, date }), (e) => e.code === 'bad-key');
});

test('the encrypted secrets are a symmetric OpenPGP message that decrypts with the passphrase', async () => {
  const { decryptToText } = await import('../core/openpgp.js');
  const t = await exportSettings({ settings, secrets, passphrase: 'correct horse', date });
  const armored = t.slice(t.indexOf('-----BEGIN PGP MESSAGE-----'));
  assert.match(await decryptToText(armored, 'correct horse'), /^:PROPERTIES:\n:github\.token: "ghp_example"/);
});

test('a file from 0.17.40 or earlier, with its own encrypted block, still imports', async () => {
  const b64 = (u8) => Buffer.from(u8).toString('base64');
  const salt = Uint8Array.from({ length: 16 }, (_, i) => i);
  const iv = Uint8Array.from({ length: 12 }, (_, i) => i + 20);
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode('old pass'), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 1000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(':PROPERTIES:\n:github.token: "ghp_old"\n:END:')));
  const t = `#+TITLE: Serita settings\n#+EXPORTED: ${date}\n\n* Settings\n:PROPERTIES:\n:END:\n\n* Secrets\n#+begin_encrypted PBKDF2-SHA256 1000 AES-GCM\n:salt: ${b64(salt)}\n:iv: ${b64(iv)}\n${b64(sealed)}\n#+end_encrypted\n`;
  assert.equal(inspectSettingsFile(t).encrypted, true);
  assert.deepEqual((await importSettings(t, { passphrase: 'old pass' })).secrets, { 'github.token': 'ghp_old' });
});

test('empty maps and CRLF files work', async () => {
  const t = await exportSettings({ settings: {}, secrets: {}, date });
  assert.deepEqual(await importSettings(t.replace(/\n/g, '\r\n')), { settings: {}, secrets: {} });
});
