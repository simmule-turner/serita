// The guide sample includes the other samples, so it exports from a new tab with nothing saved.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
await p.goto(`${base}/`); await p.waitForSelector('.tab.current');
const s = p.locator('.sheet'); const b = (n) => s.last().getByRole('button', { name: n, exact: true });
await p.click('#btn-files'); await b('Sample documents').click();
await s.last().locator('.item', { hasText: 'Examples guide' }).click();
await p.waitForTimeout(800);

await p.click('#btn-menu'); await b('Export').click();
await s.last().getByRole('button', { name: /Format/ }).click(); await b('HTML').click();
await s.last().getByRole('button', { name: /Page numbers for printing/ }).click();
await b('Export').click(); await p.waitForTimeout(6000);
const msg = await p.locator('#message').innerText();
console.log(/^Exported [\d,]+ characters/.test(msg) ? 'ok: the guide sample exports with its includes' : `FAIL: ${msg}`);
console.log('ok sheet:', (await s.last().innerText()).replace(/\n+/g, ' | ').slice(0, 120));
await close();
