// Settings, Emacs, Alerts, Repeat interval is appt-display-interval, between Clock sound and Sound.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('FAIL: page error', e.message));
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const ok = (c, m) => console.log(c ? `ok: ${m}` : `FAIL: ${m}`);
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'appt-display-interval': '5' })));
await page.reload(); await page.waitForSelector('.tab.current');
const s = page.locator('.sheet');
await page.click('#btn-menu'); await s.last().getByRole('button', { name: 'Settings', exact: true }).click();
await s.last().getByPlaceholder(/Search/i).fill('appointment minutes'); await page.waitForTimeout(300);
const t = await s.last().innerText();
ok(/Repeat interval/.test(t) && /Warning minutes/.test(t), 'the Alerts rows include Repeat interval');
ok(t.indexOf('Repeat interval') < t.indexOf('Warning minutes'), 'Repeat interval comes before Warning minutes');
ok(/Repeat interval\s*\n?\s*5/.test(t), 'it shows the value 5');
await close();
