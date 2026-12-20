// God-mode motion keys move point in the Text view and the tinted row in the Outline view: the buffer ends, pages, headings and elements.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
const page = await ctx.newPage(); page.on('pageerror', (e) => console.log('FAIL: page error', e.message));
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.emacsKeys': 'true' }))); await page.reload(); await page.waitForSelector('.tab.current');
const ok = (c, m) => console.log(c ? `ok: ${m}` : `FAIL: ${m}`);
await page.click('#btn-files'); await page.getByRole('button', { name: 'Sample documents', exact: true }).click();
await page.locator('.item', { hasText: 'outline.org' }).click(); await page.waitForTimeout(500);
const on = async () => { if (!(await page.locator('#godpad').isVisible())) await page.click('#godbtn'); await page.waitForTimeout(120); };
const send = async (keys) => { await on(); for (const k of keys.split(' ')) { if (k === 'M') await page.locator('#godpad button', { hasText: /^g$/ }).click(); else await page.keyboard.press(k); await page.waitForTimeout(100); } await page.waitForTimeout(200); };
const text = () => page.evaluate(() => { const e = document.querySelector('#editor'); const v = e.value, p = e.selectionStart; return { p, line: v.slice(0, p).split('\n').length - 1, len: v.length, v }; });
const put = (p) => page.evaluate((x) => { const e = document.querySelector('#editor'); e.setSelectionRange(x, x); document.dispatchEvent(new Event('selectionchange')); }, p);

// ---- Text view
await page.locator('#editor').focus(); await page.keyboard.press('Control+Home'); await on();
const m = (await text()).v;
const lineStart = (n) => m.split('\n').slice(0, n).join('\n').length + (n ? 1 : 0);
const heads = m.split('\n').map((l, i) => [l, i]).filter(([l]) => /^\*+ /.test(l)).map(([, i]) => i);
const mid = lineStart(heads[2]); // a heading in the middle
const at = async (p, keys) => { await put(p); const b = await text(); await send(keys); return [b, await text()]; };
let [b, a] = await at(mid, 'n'); ok(a.line === b.line + 1, 'Text: C-n goes down a line');
[b, a] = await at(mid, 'p'); ok(a.line === b.line - 1, 'Text: C-p goes up a line');
[b, a] = await at(mid, 'f'); ok(a.p === b.p + 1, 'Text: C-f goes forward a character');
[b, a] = await at(mid + 3, 'b'); ok(a.p === b.p - 1, 'Text: C-b goes back a character');
[b, a] = await at(mid + 3, 'e'); ok(m[a.p] === '\n' || a.p === m.length, 'Text: C-e goes to the end of the line');
[b, a] = await at(mid + 3, 'a'); ok(a.p === mid, 'Text: C-a goes to the start of the line');
[b, a] = await at(mid, 'M f'); ok(a.p > b.p && a.line === b.line, 'Text: M-f goes forward a word');
[b, a] = await at(mid + 6, 'M b'); ok(a.p < b.p && a.line === b.line, 'Text: M-b goes back a word');
[b, a] = await at(mid, 'v'); ok(a.line > b.line + 3, 'Text: C-v goes down a page');
[b, a] = await at(mid, 'M v'); ok(a.line < b.line - 3, 'Text: M-v goes up a page');
[b, a] = await at(mid, 'M <'); ok(a.p === 0, 'Text: M-< goes to the start');
[b, a] = await at(mid, 'M >'); ok(a.p === a.len, 'Text: M-> goes to the end');
[b, a] = await at(mid, 'c n'); ok(heads.includes(a.line) && a.line > b.line, 'Text: C-c C-n goes to the next heading');
[b, a] = await at(lineStart(heads[3]), 'c p'); ok(heads.includes(a.line) && a.line < b.line, 'Text: C-c C-p goes to the previous heading');
[b, a] = await at(mid, 'c f'); ok(heads.includes(a.line) && a.line > b.line, 'Text: C-c C-f goes to the next heading of the same level');
[b, a] = await at(lineStart(heads[3]), 'c b'); ok(heads.includes(a.line) && a.line < b.line, 'Text: C-c C-b goes to the previous heading of the same level');
const sub = heads.find((h, i) => i && /^\*\*/.test(m.split('\n')[h]));
[b, a] = await at(lineStart(sub), 'c u'); ok(heads.includes(a.line) && a.line < b.line && /^\*[^*]/.test(m.split('\n')[a.line]), 'Text: C-c C-u goes up to the parent heading');
[b, a] = await at(mid + 2, 'M }'); ok(a.p > b.p, 'Text: M-} goes to the next element');
[b, a] = await at(lineStart(heads[3]) + 2, 'M {'); ok(a.p < b.p, 'Text: M-{ goes to the previous element');
[b, a] = await at(mid, 'M e'); ok(a.p > b.p, 'Text: M-e goes forward a sentence');
[b, a] = await at(mid + 30, 'M a'); ok(a.p < b.p, 'Text: M-a goes back a sentence');
[b, a] = await at(mid + 4, 'M m'); ok(a.line === b.line, 'Text: M-m stays on its line');
await page.keyboard.press('Escape');

// ---- Outline view
await page.evaluate(() => document.getElementById('btn-view').click());
await page.locator('.sheet').getByRole('button', { name: /Outline/ }).first().click(); await on(); await page.waitForTimeout(300);
const rows = await page.evaluate(() => [...document.querySelectorAll('.ol-head, .ol-line:not(.blank), .ol-table tr[data-line]')].map((r) => Number(r.dataset.line)));
const isHead = (l) => heads.includes(l);
const cur = () => page.evaluate(() => Number(document.querySelector('.godcur')?.dataset.line));
const go = async (n) => { await send('M <'); for (let i = 0; i < n; i++) await send('n'); return cur(); };
let c0 = await go(0); ok(c0 === rows[0], 'Outline: M-< goes to the first row');
await send('M >'); ok(await cur() === rows[rows.length - 1], 'Outline: M-> goes to the last row');
c0 = await go(12); await send('v'); ok(await cur() > c0 + 3, 'Outline: C-v goes down a page');
c0 = await go(40); await send('M v'); ok(await cur() < c0 - 3, 'Outline: M-v goes up a page');
c0 = await go(0); await send('M v'); ok(/Beginning of buffer/.test(await page.locator('#message').innerText()), 'Outline: M-v at the top says so');
await send('M >'); await send('v'); ok(/End of buffer/.test(await page.locator('#message').innerText()), 'Outline: C-v at the bottom says so');
c0 = await go(12); await send('c n'); let c1 = await cur(); ok(isHead(c1) && c1 > c0, 'Outline: C-c C-n goes to the next heading');
await send('c p'); ok(isHead(await cur()) && await cur() < c1, 'Outline: C-c C-p goes to the previous heading');
await go(12); await send('c f'); c1 = await cur(); ok(isHead(c1), 'Outline: C-c C-f goes to a heading');
await send('c b'); ok(isHead(await cur()) && await cur() < c1, 'Outline: C-c C-b goes back a heading of the same level');
await send('M <'); while ((await cur()) !== sub) await send('n'); await send('c u'); ok(isHead(await cur()) && await cur() < sub, 'Outline: C-c C-u goes up to the parent heading');
c0 = await go(12); await send('M }'); c1 = await cur(); ok(c1 > c0, 'Outline: M-} goes to the next element');
await send('M {'); ok(await cur() < c1, 'Outline: M-{ goes to the previous element');
await close();
