// 0.17.44 in headless Chrome: who gets a key. A sheet or a question that opens ends god-mode; with god-mode off the Info reader answers to its own keys,
// and with it on the keys are read once, by god-mode, and not also by the reader.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}keyrouter: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const pad = page.locator('#godpad');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click();
await btn('‹ Settings').click().catch(() => {}); await btn('Dismiss').click().catch(() => {});
await page.fill('#editor', 'one\ntwo\n');
await page.evaluate(() => document.getElementById('editor').focus());

await page.keyboard.press('Escape');
ok(await pad.isVisible(), 'Esc turns god-mode on in the Text view');
await page.click('#btn-menu');
ok(await pad.isHidden(), 'a sheet that opens ends god-mode');
await page.keyboard.press('Escape');
await page.evaluate(() => document.getElementById('editor').focus());

await page.keyboard.press('Escape');
await page.keyboard.press('h'); await page.keyboard.press('k'); // C-h k: the Describe key prompt
await page.waitForSelector('#findbar:not([hidden])');
ok(await pad.isHidden(), 'a question in the minibuffer ends god-mode');
await page.keyboard.press('Escape');
await page.waitForSelector('#findbar', { state: 'hidden' });

await page.click('#btn-menu');
await page.locator('.sheet').getByRole('button', { name: /^Info/ }).click();
await page.waitForSelector('#infopane .infoview');
const text = () => page.locator('#infopane').innerText();
const top = await text();
await page.keyboard.press(']');
await page.waitForTimeout(150);
ok((await text()) !== top, 'with god-mode off, ] is Info-forward-node from the keyboard');
ok(await pad.isHidden(), 'and god-mode stayed off');
await page.keyboard.press('Escape');
ok(await pad.isVisible(), 'Esc turns god-mode on in the Info tab');
const here = await text();
await page.keyboard.press(']'); // C-]: not an Info key; god-mode reads it, the reader does not also move
await page.waitForTimeout(150);
ok((await text()) === here, 'with god-mode on, a key is read once, by god-mode');
await page.keyboard.press('Escape');
ok(await pad.isHidden(), 'Esc turns god-mode off in the Info tab');
ok(errors.length === 0, 'no page errors: ' + errors.join(';'));
await close();
process.exit(failed ? 1 : 0);
