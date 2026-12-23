// The View and Import sheets are named and have an x; a sheet with an x shows no Cancel.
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
ok(row.join() === 'Help,Debug', `Main Menu row is Help and Debug, with no Cancel beside the x (${row.join(', ')})`);
await last().getByRole('button', { name: 'Import', exact: true }).click();
ok((await last().locator('h2').innerText()) === 'Import' && (await last().getByText('‹ Menu').count()) === 0, 'Import has its title, an x and no back button');
// The x ends the whole chain: from a sheet opened by another sheet it closes both
await last().locator('button.dismiss').click();
await p.click('#btn-save');
await last().getByRole('button', { name: /Storage/ }).click();
ok((await p.locator('.sheet').count()) === 2, 'Storage opens over the Save sheet');
await last().locator('button.dismiss').click();
ok((await p.locator('.sheet').count()) === 0, 'the x on the Storage sheet closes the Save sheet under it as well');
await close();
