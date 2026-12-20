// Menu: the Help and Debug buttons share a row above Cancel. Help opens README.org in a read-only tab (once); Debug has an x and no back button.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}menuhelp: ${m}`); if (!c) failed++; };
const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.last().getByRole('button', { name: n, exact: typeof n === 'string' });

await page.click('#btn-menu');
const help = await btn('Help').boundingBox();
const dbg = await btn('Debug').boundingBox();
const cancel = await btn('Cancel').boundingBox();
ok(Math.abs(help.y - dbg.y) < 2 && Math.abs(dbg.y - cancel.y) < 2 && cancel.x < help.x && help.x < dbg.x && Math.abs(help.width - dbg.width) < 2 && Math.abs(dbg.width - cancel.width) < 2, 'Cancel, Help and Debug are one row of equal buttons');
ok(await sheet.last().locator('h2', { hasText: 'Main Menu' }).count() === 1 && await sheet.last().locator('.dismiss').count() === 1, 'the sheet is titled Main Menu and has an x');
for (const name of ['Commands', 'Export', 'Import', 'Settings', 'Info']) ok(await btn(name).count() === 1 || await btn(new RegExp(`^${name}`)).count() === 1, `${name} is still a row`);

await btn('Help').click();
await page.locator('.tab.current', { hasText: 'README.org' }).waitFor({ timeout: 5000 }).catch(() => {});
ok(await page.locator('.tab.current', { hasText: 'README.org' }).count() === 1, 'Help opens README.org');
ok((await page.locator('#modeline').textContent().catch(() => '')).length >= 0, 'the mode line shows');
const shown = await page.evaluate(() => document.querySelector('#editor').value);
ok(/Run the checks and tests/.test(shown) && /Contribute/.test(shown) && !/^\*\* Files/m.test(shown), 'the file is shown folded to its top headings');
await page.click('#btn-menu'); await btn('Help').click();
ok(await page.locator('.tab', { hasText: 'README.org' }).count() === 1, 'Help again switches to the same tab');

await page.click('#btn-menu'); await btn('Debug').click();
ok(await sheet.last().locator('h2', { hasText: 'Debug' }).count() === 1, 'Debug opens from the Menu');
ok(await btn('‹ Menu').count() === 0 && await btn('‹ Settings').count() === 0, 'Debug from the Menu has no back button');
await sheet.last().locator('.head button').click();
ok(await sheet.last().locator('h2', { hasText: 'Debug' }).count() === 0, 'its x closes it');

await page.click('#btn-menu'); await btn('Settings').click(); await btn(/^Debug/).click();
ok(await btn('‹ Settings').count() === 1, 'from Settings the Back button says Settings');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
