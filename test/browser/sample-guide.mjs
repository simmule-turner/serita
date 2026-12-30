// The guide sample includes the other samples, so it exports from a new tab with nothing saved.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('PAGEERR', e.message));
await p.goto(`${base}/`); await p.waitForSelector('.tab.current');
const s = p.locator('.sheet'); const b = (n) => s.last().getByRole('button', { name: n, exact: true });
await p.click('#btn-files'); await b('Sample documents').click();
const names = await s.last().locator('.item > span:first-child').allInnerTexts();
const rest = names.slice(2, -1);
console.log(names[0] === 'first-steps.org' && names[1] === 'contents.org' && names.at(-1) === 'guide.org' && names.length === 40 && rest.every((n, i) => !i || rest[i - 1] < n) ? 'ok: first steps and the contents first, file names in order, the guide last' : `FAIL: ${names.length} ${rest.find((n, i) => i && rest[i - 1] >= n)}`);
const one = await s.last().locator('.item').evaluateAll((els) => els.every((e) => e.querySelector('.meta').scrollHeight <= e.querySelector('.meta').clientHeight + 1 && e.getBoundingClientRect().height < 60));
console.log(one ? 'ok: every row is one line' : 'FAIL: a row wraps');
await s.last().locator('.item', { hasText: 'guide.org' }).click();
await p.waitForTimeout(800);

const tabs = () => p.locator('#tabs .tab').count();
const before = await tabs();
await p.click('#btn-files'); await b('Sample documents').click(); await s.last().locator('.item', { hasText: 'habits.org' }).click(); await p.waitForTimeout(400);
await p.click('#btn-files'); await b('Sample documents').click(); await s.last().locator('.item', { hasText: 'guide.org' }).click(); await p.waitForTimeout(400);
const single = (await tabs()) === before + 1 && (await p.locator('.tab.current').innerText()).includes('guide.org');
console.log(single ? 'ok: a sample that is open is not opened again; its tab comes to the front' : 'FAIL: a sample opened twice');
if (!single) process.exitCode = 1;

await p.click('#btn-menu'); await b('Export').click();
await s.last().getByRole('button', { name: /Format/ }).click(); await b('HTML').click();
await s.last().getByRole('button', { name: /Page numbers for printing/ }).click();
await b('Export').click(); await p.waitForTimeout(6000);
const msg = await p.locator('#message').innerText();
console.log(/^Exported [\d,]+ characters/.test(msg) ? 'ok: the guide sample exports with its includes' : `FAIL: ${msg}`);
console.log('ok sheet:', (await s.last().innerText()).replace(/\n+/g, ' | ').slice(0, 120));
await close();
