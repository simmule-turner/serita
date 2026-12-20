// The god-mode pad has a C-g key left of the up arrow; it quits a half-typed sequence.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('FAIL: page error', e.message));
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const ok = (c, m) => console.log(c ? `ok: ${m}` : `FAIL: ${m}`);
await page.click('#godbtn');
const pad = page.locator('#godpad'); await pad.waitFor();
const q = pad.locator('button[aria-label="Quit (C-g)"]'), up = pad.locator('button[aria-label="Up"]');
const [a, b] = [await q.boundingBox(), await up.boundingBox()];
ok(a && b && a.x + a.width <= b.x && Math.abs(a.y - b.y) < 2 && b.x - (a.x + a.width) < 12, 'C-g sits just left of the up arrow, on its row');
await pad.locator('button', { hasText: /^c$/ }).count();
await page.keyboard.press('c'); // C-c, a prefix
await page.waitForTimeout(100);
ok(await page.evaluate(() => document.querySelector('#godcard')?.hidden === false), 'the prefix shows its card');
await q.click();
await page.waitForTimeout(100);
ok(await pad.isVisible(), 'C-g leaves god-mode on');
ok(!(await page.evaluate(() => document.querySelector('#godcard')?.hidden === false)), 'C-g puts away the card of keys that could follow');
await page.screenshot({ path: '/tmp/godpad.png', clip: { x: 0, y: 380, width: 390, height: 300 } });
await close();
