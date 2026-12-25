// In the Outline view the row god-mode has selected belongs to a command picked from the Menu's Commands list: it does not ask which heading.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage(); page.on('pageerror', (e) => console.log('FAIL: page error', e.message));
const ok = (c, m) => console.log(c ? `ok: ${m}` : `FAIL: ${m}`);
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.emacsKeys': 'true' }))); await page.reload(); await page.waitForSelector('.tab.current');
await page.click('#btn-files'); await page.getByRole('button', { name: 'Sample documents', exact: true }).click();
await page.locator('.item', { hasText: 'outline.org' }).click(); await page.waitForTimeout(500);
await page.evaluate(() => document.getElementById('btn-view').click());
await page.locator('.sheet').getByRole('button', { name: /Outline/ }).first().click(); await page.waitForTimeout(300);
const title = () => page.evaluate(() => document.querySelector('.sheet h2')?.textContent ?? 'none');
const run = async (query) => {
  await page.click('#btn-menu'); await page.locator('#layer').getByRole('button', { name: 'Commands', exact: true }).click(); await page.waitForTimeout(200);
  await page.locator('input[aria-label="Search commands"]').fill(query); await page.waitForTimeout(150);
  await page.locator('.palette .item').first().click(); await page.waitForTimeout(350);
  return title();
};
// no row selected: it asks which heading
ok((await run('countdown')) === 'Which heading?', 'without god-mode the list asks which heading');
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
// a row selected in god-mode
await page.click('#godbtn'); await page.waitForTimeout(150); await page.keyboard.press('n'); await page.waitForTimeout(150);
ok((await run('countdown')) === 'Set a timer', `a selected row goes straight to the timer (${await title()})`);
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
await page.click('#godbtn'); await page.waitForTimeout(150); await page.keyboard.press('n'); await page.waitForTimeout(150);
ok((await run('Set priority')) !== 'Which heading?', 'a heading command from the list does not ask which heading either');
await close();
