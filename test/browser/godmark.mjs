// One marker in the Outline view: a swipe to the right on a heading marks it (god-mode or not), a swipe on the marked heading clears it, god-mode's row is the same marker, and the mark follows edits.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage(); page.on('pageerror', (e) => console.log('FAIL: page error', e.message));
const ok = (c, m) => console.log(c ? `ok: ${m}` : `FAIL: ${m}`);
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.emacsKeys': 'true' }))); await page.reload(); await page.waitForSelector('.tab.current');
await page.click('#btn-files'); await page.getByRole('button', { name: 'Sample documents', exact: true }).click();
await page.locator('.item', { hasText: 'project.org' }).first().click(); await page.waitForTimeout(500);
await page.evaluate(() => document.getElementById('btn-view').click());
await page.locator('.sheet').getByRole('button', { name: /Outline/ }).first().click(); await page.waitForTimeout(300);
const marked = () => page.evaluate(() => [...document.querySelectorAll('#outline .marked, #outline .godcur')].map((e) => `${e.className.includes('godcur') ? 'god' : 'mark'}:${e.querySelector('.title')?.textContent ?? e.textContent.slice(0, 20)}`));
const swipe = async (i, dx) => {
  const r = await page.locator('.ol-head').nth(i).boundingBox();
  const y = r.y + r.height / 2; const x = r.x + (dx > 0 ? 60 : r.width - 60);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y, { steps: 3 }); await page.mouse.move(x + dx, y, { steps: 3 }); await page.mouse.up(); await page.waitForTimeout(200);
};
const title = (i) => page.locator('.ol-head').nth(i).locator('.title').textContent();
ok((await marked()).length === 0, 'nothing is marked at first');
await swipe(2, 100); const t2 = await title(2);
ok(JSON.stringify(await marked()) === JSON.stringify([`mark:${t2}`]), `a swipe to the right marks the heading without god-mode (${await marked()})`);
await swipe(4, 100); const t4 = await title(4);
ok(JSON.stringify(await marked()) === JSON.stringify([`mark:${t4}`]), 'a swipe on another heading moves the mark');
await swipe(4, 100);
ok((await marked()).length === 0, `a swipe on the marked heading clears it (${await marked()})`);
await swipe(4, -100);
ok((await marked()).length === 0, `a swipe to the left does not mark (it folds) (${await marked()})`);
// the same marker in god-mode
await swipe(2, 100);
await page.click('#godbtn'); await page.waitForTimeout(200);
ok(JSON.stringify(await marked()) === JSON.stringify([`god:${t2}`]), 'god-mode starts on the marked heading');
await page.keyboard.press('n'); await page.waitForTimeout(150);
const moved = await marked();
await page.click('#godbtn'); await page.waitForTimeout(200);
ok(moved.length === 1 && (await marked()).length === 1 && (await marked())[0].startsWith('mark:') && (await marked())[0].slice(5) === moved[0].slice(4), `leaving god-mode leaves the mark where the cursor was (${await marked()})`);
await swipe(2, 100); await swipe(2, 100);
ok((await marked()).length === 0, 'cleared again');
await page.click('#godbtn'); await page.waitForTimeout(200); await page.click('#godbtn'); await page.waitForTimeout(200);
ok((await marked()).length === 0, 'entering and leaving god-mode without moving marks nothing');
// the mark follows an edit above it
await swipe(4, 100); const t4b = await title(4);
await page.evaluate(() => document.getElementById('btn-view').click());
await page.locator('.sheet').getByRole('button', { name: /Text/ }).first().click(); await page.waitForTimeout(300);
await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(0, 0); });
await page.keyboard.type('* A new first heading\n');
await page.evaluate(() => document.getElementById('btn-view').click());
await page.locator('.sheet').getByRole('button', { name: /Outline/ }).first().click(); await page.waitForTimeout(300);
ok(JSON.stringify(await marked()) === JSON.stringify([`mark:${t4b}`]), 'the mark stays on its heading when a heading is added above');
await close();
