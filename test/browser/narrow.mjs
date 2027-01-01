// A narrow phone, 360 pixels wide, with long text: no label, value or button is cut, squeezed or broken over lines where it should not be.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}narrow: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text' })); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.fill('#editor', `* TODO [#A] Write the quarterly report for the board of directors and everyone who asked :report:finance:urgent:
DEADLINE: <2026-12-27 Sun 17:00> SCHEDULED: <2026-12-27 Sun 9:00-11:30 +1w>
* Short one :home:
| a | b |
|---+---|
| 1 | 2 |
#+TBLFM: $2=$1*2
`);
const sheet = page.locator('.sheet').last();
const shut = async () => { while (await page.locator('.sheet').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(150); } };
await page.click('#btn-view'); await sheet.getByRole('button', { name: /^Document/ }).click(); await page.waitForSelector('.ol-head');
/** Texts of the open sheet that are cut: `which` picks the elements. */
const cut = (which) => page.evaluate((w) => [...[...document.querySelectorAll('.sheet')].pop().querySelectorAll(w)].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent), which);
const lines = (loc) => loc.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((q) => Math.round(q.bottom / 6))).size; });

const heads = await page.evaluate(() => [...document.querySelectorAll('.ol-head')].map((h) => { const r = document.createRange(); r.selectNodeContents(h.querySelector('.title')); const ls = [...r.getClientRects()], g = [...h.querySelectorAll('.tag')].map((t) => t.getBoundingClientRect()); return { level: g[0].top < ls[0].bottom && ls[0].top < g[0].bottom, apart: g.every((t) => ls.every((l) => l.right <= t.left || l.bottom <= t.top + 1 || l.top >= t.bottom - 1)), width: Math.max(...ls.map((l) => l.width)) }; }));
ok(heads[0].level && heads[0].apart && heads[0].width > 90, `long tags are on the first line, and the title goes around them (${Math.round(heads[0].width)}px)`);
ok(heads[1].level && heads[1].apart, 'tags that fit stay beside the title');

await page.locator('.ol-head .title', { hasText: 'quarterly' }).click(); await sheet.locator('.chips.set').waitFor();
const chips = await sheet.locator('.chips.set .chip').evaluateAll((els) => els.map((e) => { const b = e.getBoundingClientRect(); return { t: e.textContent, y: Math.round(b.top), h: Math.round(b.height), w: b.width }; }));
const of = (t) => chips.find((c) => c.t.startsWith(t));
ok(of('Scheduled').y !== of('Deadline').y && chips.filter((c) => c.y === of('Scheduled').y).length === 1 && chips.filter((c) => c.y === of('Deadline').y).length === 1, 'each date has a row to itself');
ok(of('Scheduled').t === 'Scheduled<2026-12-27 Sun 9:00-11:30 +1w>' && (await cut('.chip span')).length === 0, 'the dates are whole');
ok(chips.every((c) => c.h <= 50), `every button is two lines (${chips.map((c) => c.h).join(' ')})`);
await shut();

await page.locator('.ol-table td button.cell').first().click(); await sheet.locator('.keypad').waitFor();
ok((await cut('.keypad :is(b, small)')).length === 0, `the table sheet's buttons are whole ${await cut('.keypad :is(b, small)')}`);
await shut();
await page.click('#btn-commands'); await sheet.locator('.item').first().waitFor();
ok((await cut('.item > span')).length === 0, `every command shows its label, its Emacs name and its key ${(await cut('.item > span')).slice(0, 3)}`);
await shut();
const settings = async (...path) => { await shut(); await page.click('#btn-menu'); for (const p of ['Settings', ...path]) { await sheet.locator('button', { hasText: new RegExp(`^${p}`) }).first().click(); await page.waitForTimeout(250); } };
await settings();
ok((await cut('.item > span')).length === 0, 'Settings: every label and value is whole');
await settings('Appearance');
ok((await cut('.seg button')).length === 0, 'Appearance: the font names are whole');
await settings('Syncing');
const tops = await sheet.locator('.login').last().locator('input').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
ok(tops[0] === tops[1], 'Syncing: the user name and the password are in line');
await settings('Emacs');
const broken = [];
for (const it of await sheet.locator('.item > span:first-child').all()) if (await lines(it) > 1) broken.push(await it.innerText());
ok(broken.length === 0, `Emacs: every label is on one line ${broken.join('; ')}`);
ok((await sheet.locator('.item .meta').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth < 50).length)) === 0, 'Emacs: a value beside a long label keeps room for a few letters');
await shut();
await page.click('#btn-agenda'); await sheet.getByRole('button', { name: /^Week or day/ }).click(); await page.waitForSelector('.sheet.agenda .abar');
const bars = sheet.locator('.abar button:not([aria-label])');
for (let i = 0, n = await bars.count(); i < n; i++) if (await lines(bars.nth(i)) !== 1) ok(false, `the button ${await bars.nth(i).innerText()} breaks over lines`);
ok(await bars.evaluateAll((els) => els.every((e) => e.getBoundingClientRect().right <= innerWidth - 8)), 'the agenda\'s buttons are on one line each and on the screen');
const box = () => page.evaluate(() => { const r = document.querySelector('.sheet.agenda').getBoundingClientRect(); return { width: r.width, gap: Math.round(document.getElementById('message').getBoundingClientRect().top - r.bottom) }; });
ok(Math.abs((await box()).gap) <= 1, `the Agenda reaches the message line (${(await box()).gap}px from it)`);
await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(200);
ok(Math.abs((await box()).gap) <= 1 && (await box()).width === 960, `on a wide screen it is 960 pixels wide (${(await box()).width}) and reaches it too`);
for (const colorScheme of ['light', 'dark']) { await page.emulateMedia({ colorScheme }); await page.waitForTimeout(150); ok(await page.evaluate(() => getComputedStyle(document.querySelector('.aday')).backgroundColor !== getComputedStyle(document.querySelector('.sheet.agenda')).backgroundColor), `${colorScheme}: the days have a band`); }
await page.setViewportSize({ width: 360, height: 740 });
await settings('Emacs');
const arrows = await sheet.locator('.item .meta.go > span:last-child').evaluateAll((els) => els.filter((e) => { const a = e.getBoundingClientRect(), b = e.closest('.item').getBoundingClientRect(); return a.width < 4 || a.right > b.right - 13; }).length);
ok(arrows === 0 && (await sheet.locator('.meta.go').count()) > 300, `the arrow shows after every value, long ones too (${arrows} do not)`);
await close();
process.exit(failed ? 1 : 0);
