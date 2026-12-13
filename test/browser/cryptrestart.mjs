// 0.17.62 in headless Chrome: a decrypted entry is not in the copy kept for a restart.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}cryptrestart: ${m}`); if (!c) failed++; };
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

const pw = async () => { await page.waitForSelector('input[type=password]'); await page.keyboard.type('pw'); await page.keyboard.press('Enter'); };
await page.fill('#editor', '* H :crypt:\nsecret body\n* Next\ntext\n');
await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(3, 3); });
await cmd('org-encrypt-entry'); await pw(); await page.waitForTimeout(150); await pw();
await page.waitForFunction(() => document.getElementById('editor').value.includes('BEGIN PGP MESSAGE'), null, { timeout: 15000 });
await cmd('org-decrypt-entry'); await pw();
await page.waitForFunction(() => document.getElementById('editor').value.includes('secret body'), null, { timeout: 15000 });
await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); });
await page.keyboard.type('more words');
await page.waitForTimeout(900);
const kept = await page.evaluate(() => localStorage.getItem('serita.session'));
ok(kept !== null && !kept.includes('secret') && kept.includes('BEGIN PGP MESSAGE') && kept.includes('more words'), 'the copy kept for a restart holds the entry encrypted and the rest of the text');
await page.reload(); await page.waitForSelector('.tab.current');
const after = await page.inputValue('#editor');
ok(!after.includes('secret') && after.includes('BEGIN PGP MESSAGE'), 'after a restart the entry is encrypted');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
