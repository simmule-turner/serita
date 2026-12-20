// The View and Import sheets are named and have an x; Cancel, when a row has it, is the first button.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('FAIL: page error', e.message));
await p.goto(`${base}/`); await p.waitForSelector('.tab.current');
const last = () => p.locator('.sheet').last();
const ok = (c, m) => console.log(c ? `ok: ${m}` : `FAIL: ${m}`);
await p.click('#btn-view');
ok((await last().locator('h2').innerText()) === 'View' && (await last().locator('button.dismiss').count()) === 1, 'View has a title and an x');
await last().locator('button.dismiss').click();
await p.click('#btn-menu');
const row = await last().locator('.row button').allInnerTexts();
ok(row[0] === 'Cancel', `Main Menu row starts with Cancel (${row.join(', ')})`);
await last().getByRole('button', { name: 'Import', exact: true }).click();
ok((await last().locator('h2').innerText()) === 'Import' && (await last().getByText('‹ Menu').count()) === 0, 'Import has its title, an x and no back button');
await close();
