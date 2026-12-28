// Inside a native shell the Settings screen shows one Version line: the web version and the shell's own, as the shell reports it.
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
  await page.locator('.sheet').getByRole('button', { name: 'Settings', exact: true }).click();
  const text = await page.locator('.sheet .item', { hasText: shell ? /^Version/ : /^Latest\/installed/ }).first().innerText();
  if (shell) ok(/Version\s+0\.17\.52\+shell\.0\.1\.0/.test(text), `in the shell the line reads "${text.replace(/\s+/g, ' ')}"`);
  else ok(/^Latest\/installed\s+[\d.]+\/[\d.]+$/.test(text.trim()), `in a browser the line has the latest and the installed version: "${text.replace(/\s+/g, ' ')}"`);
  await page.close();
}
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
process.exit(failed ? 1 : 0);
