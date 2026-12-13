// 0.17.39 in headless Chrome: org-encrypt-entry and org-decrypt-entry with a passphrase, and C-' / C-, cycling through the agenda files.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}cryptcycle: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
const msg = () => page.evaluate(() => document.getElementById('message').textContent);
const value = () => page.inputValue('#editor');
const cmd = async (name) => { await page.evaluate(() => document.getElementById('editor').focus()); await page.keyboard.press('Alt+x'); await page.keyboard.type(name); await page.keyboard.press('Enter'); };
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click();
await btn('‹ Settings').click().catch(() => {}); await btn('Dismiss').click().catch(() => {});
await page.waitForTimeout(200);

// entry encryption
const body = '* H :crypt:\nsecret body\n* Next\ntext\n';
await page.fill('#editor', body);
await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(3, 3); });
await cmd('org-encrypt-entry');
await page.waitForSelector('input[type=password]', { timeout: 5000 }).catch(async () => { console.log('MSG', await msg(), '|', await page.evaluate(() => document.body.innerText.slice(-300))); throw new Error('no prompt'); });
await page.keyboard.type('pw'); await page.keyboard.press('Enter');
await page.waitForTimeout(150);
await page.keyboard.type('pw'); await page.keyboard.press('Enter');
await page.waitForFunction(() => document.getElementById('editor').value.includes('BEGIN PGP MESSAGE'), null, { timeout: 15000 });
let v = await value();
ok(v.startsWith('* H :crypt:\n-----BEGIN PGP MESSAGE-----\n\n') && v.includes('-----END PGP MESSAGE-----\n* Next\ntext\n') && !v.includes('secret'), 'the body is replaced by an armored message and the next heading is untouched');
ok(/No crypt key set/.test(await msg()), 'the message says symmetric encryption is used');
await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(3, 3); });
await cmd('org-decrypt-entry');
await page.waitForSelector('input[type=password]');
await page.keyboard.type('wrong'); await page.keyboard.press('Enter');
await page.waitForFunction(() => /Decryption failed/.test(document.getElementById('message').textContent), null, { timeout: 15000 });
ok((await value()).includes('BEGIN PGP MESSAGE'), 'a wrong passphrase leaves the entry encrypted');
await cmd('org-decrypt-entry');
await page.waitForSelector('input[type=password]');
await page.keyboard.type('pw'); await page.keyboard.press('Enter');
await page.waitForFunction(() => !document.getElementById('editor').value.includes('BEGIN PGP'), null, { timeout: 15000 });
ok(await value() === body, 'decrypting restores the entry exactly');
// all entries tagged crypt
await page.fill('#editor', '* A :crypt:\none\n* B\n** C :crypt:\nthree\n');
await cmd('org-encrypt-entries');
await page.waitForSelector('input[type=password]');
for (let i = 0; i < 2; i++) { // a prompt, and its confirmation, for each entry (Emacs asks for each one)
  await page.waitForSelector('input[type=password]');
  await page.keyboard.type('pw'); await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  await page.keyboard.type('pw'); await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
}
await page.waitForFunction(() => (document.getElementById('editor').value.match(/BEGIN PGP/g) ?? []).length === 2, null, { timeout: 20000 });
ok(true, 'org-encrypt-entries encrypts every entry tagged crypt');
await cmd('org-decrypt-entries');
for (let i = 0; i < 2; i++) { await page.waitForSelector('input[type=password]'); await page.keyboard.type('pw'); await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
await page.waitForFunction(() => !document.getElementById('editor').value.includes('BEGIN PGP'), null, { timeout: 20000 });
ok(await value() === '* A :crypt:\none\n* B\n** C :crypt:\nthree\n', 'org-decrypt-entries restores them');

// cycling through the agenda files
const saveAs = async (name, text) => { await page.fill('#editor', text); await page.click('#btn-files'); await btn('Save as').click(); await sheet.getByLabel('File name').fill(name); await btn('Save').click(); await page.waitForFunction((n) => document.getElementById('message').textContent.startsWith('Wrote'), name); };
await saveAs('a.org', '* In a\n');
await page.click('#btn-files'); await btn('New').click();
await saveAs('b.org', '* In b\n');
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); s['org-agenda-files'] = '("a.org" "b.org")'; localStorage.setItem('serita.settings', JSON.stringify(s)); });
await page.reload(); await page.waitForSelector('.tab.current');
const tab = () => page.evaluate(() => document.querySelector('.tab.current').textContent);
await page.evaluate(() => document.getElementById('editor').focus());
await page.keyboard.press('Control+,');
await page.waitForTimeout(300);
const first = await tab();
await page.keyboard.press("Control+'");
await page.waitForTimeout(300);
const second = await tab();
await page.keyboard.press('Control+,');
await page.waitForTimeout(300);
const third = await tab();
ok(/^a\.org|^b\.org/.test(first) && second !== first && third === first, `C-' and C-, step to the next agenda file and wrap (${first} / ${second} / ${third})`);
// epa-file-cache-passphrase-for-symmetric-encryption t: the passphrase typed once serves the next entry
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); s['epa-file-cache-passphrase-for-symmetric-encryption'] = 't'; localStorage.setItem('serita.settings', JSON.stringify(s)); });
await page.reload(); await page.waitForSelector('.tab.current');
await page.fill('#editor', '* A :crypt:\none\n* B :crypt:\ntwo\n');
await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(3, 3); });
await cmd('org-encrypt-entry');
await page.waitForSelector('input[type=password]');
await page.keyboard.type('pw'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
await page.keyboard.type('pw'); await page.keyboard.press('Enter');
await page.waitForFunction(() => document.getElementById('editor').value.includes('BEGIN PGP MESSAGE'), null, { timeout: 15000 });
await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); const i = e.value.indexOf('* B'); e.setSelectionRange(i + 3, i + 3); });
await cmd('org-encrypt-entry');
await page.waitForFunction(() => !document.getElementById('editor').value.includes('two'), null, { timeout: 15000 });
ok(!(await page.locator('input[type=password]').count()) && (await value()).split('BEGIN PGP MESSAGE').length === 3, 'with the setting on, the second entry is encrypted without asking again');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
