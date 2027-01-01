// Inside a native shell the token goes to the shell's secure storage: an old copy in the page's storage moves there at the start,
// Settings says where it is kept, and a save the shell refuses is reported.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}shellsecrets: ${m}`); if (!c) failed++; };
const errors = [];
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  localStorage.setItem('serita.samples', 'seen');
  localStorage.setItem('serita.secrets', '{"github.token":"old"}');
  const caps = Object.fromEntries(['notify', 'links', 'clipboard', 'files'].map((c) => [c, { available: true }]));
  window.__vault = { text: null, fails: false };
  const methods = {
    hello: () => ({ platform: 'android', version: 'test', capabilities: caps }),
    'intents.take': () => [], 'fs.entries': () => [],
    'secrets.read': () => ({ text: window.__vault.text, lost: false }),
    'secrets.write': ({ text }) => { if (window.__vault.fails) throw new Error('no room'); window.__vault.text = text; return null; },
  };
  window.SeritaAndroid = { post(json) { const { id, method, args } = JSON.parse(json); setTimeout(() => { try { window.__seritaBridge.reply(id, true, methods[method]?.(args ?? {}) ?? null); } catch (e) { window.__seritaBridge.reply(id, false, { code: 'error', message: e.message }); } }, 0); } };
});
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
ok(await page.evaluate(() => window.__vault.text === '{"github.token":"old"}' && localStorage.getItem('serita.secrets') === null), 'the old copy moved to the shell');

const save = async (token) => {
  await page.click('#btn-menu');
  await page.locator('.sheet').getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('.sheet .item', { hasText: 'WebDAV' }).first().click();
  const sheet = page.locator('.sheet').last();
  await sheet.locator('input[type=password]').fill(token);
  const text = await sheet.innerText();
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  return text;
};
ok(/only this phone holds/.test(await save('pw-one')), 'the sheet says where the password is kept');
await page.waitForFunction(() => window.__vault.text.includes('pw-one'));
ok(await page.evaluate(() => JSON.parse(window.__vault.text)['github.token'] === 'old' && !JSON.stringify(localStorage).includes('pw-one')), 'a new password joins the token there, and nowhere else');
await page.keyboard.press('Escape');
await page.reload(); await page.waitForSelector('.tab.current');
await page.evaluate(() => { window.__vault.fails = true; });
await save('pw-two');
ok(await page.getByText(/Not saved in the phone's secure storage: no room/).first().waitFor({ timeout: 5000 }).then(() => true, () => false), 'a refused save is reported');
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
process.exit(failed ? 1 : 0);
