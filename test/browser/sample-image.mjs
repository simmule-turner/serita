// The outline sample shows its picture in the Document view, from the examples that come with the app.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('FAIL: page error', e.message));
await p.goto(`${base}/`); await p.waitForSelector('.tab.current');
const s = p.locator('.sheet'); const b = (n) => s.last().getByRole('button', { name: n, exact: true });
await p.click('#btn-files'); await b('Sample documents').click();
await s.last().locator('.item', { hasText: 'Outline and folding' }).click();
await p.waitForSelector('.tab.current');
await p.click('#btn-view'); await b('Document').click();
await p.waitForTimeout(1500);
const ok = await p.evaluate(() => [...document.querySelectorAll('img')].some((i) => i.naturalWidth > 0 && /^blob:/.test(i.src)));
console.log(ok ? 'ok: the sample draws its picture' : `FAIL: no picture; message: ${await p.locator('#message').innerText()}`);
await close();
