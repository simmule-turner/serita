// The heading of the Menu: the app and its version; inside a native shell the shell's own version follows, as the shell reports it. Settings has none.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}shellversion: ${m}`); if (!c) failed++; };
const errors = [];

for (const shell of [true, false]) {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  if (shell) {
    await page.addInitScript(() => {
      const caps = { notify: { available: true }, links: { available: true }, clipboard: { available: true }, files: { available: true } };
      window.SeritaAndroid = { post(json) { const { id, method } = JSON.parse(json); setTimeout(() => window.__seritaBridge.reply(id, true, method === 'hello' ? { platform: 'android', version: '0.17.52+shell.0.1.0', capabilities: caps } : method === 'secrets.read' ? { text: null, lost: false } : method === 'intents.take' ? [] : null), 0); } };
    });
  }
  await page.goto(`${base}/`);
  await page.waitForSelector('.tab.current');
  await page.click('#btn-menu');
  const head = page.locator('.sheet h2');
  const text = (await head.innerText()).replace(/\s+/g, ' ').trim();
  if (shell) ok(text === 'Serita 0.17.52 Android 0.1.0' && (await page.locator('.sheet').getAttribute('aria-label')) === text, `in the shell the heading reads "${text}"`);
  else ok(/^Serita \d+\.\d+\.\d+$/.test(text), `in a browser it reads "${text}"`);
  ok(await head.evaluate((e) => e.getClientRects().length === 1 && e.offsetHeight < 40), 'on one line');
  await page.locator('.sheet').getByRole('button', { name: 'Settings', exact: true }).click();
  await page.locator('.sheet .item', { hasText: /^Settings file/ }).waitFor();
  ok(!/Version|Latest|\d+\.\d+\.\d+/.test(await page.locator('.sheet').innerText()), 'and Settings has no version');
  await page.close();
}
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
process.exit(failed ? 1 : 0);
