// Edit item in the Document view opens the item's own lines in one box, like Edit entry, and keeps its sublist, in headless Chrome.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}edititem: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.fill('#editor', '* Head\n- one\n  continued\n  - child\n- two\n');
await page.click('#btn-view'); await page.getByRole('button', { name: 'Document', exact: true }).click();
await page.locator('#outline .ol-line', { hasText: 'one' }).first().click();
await page.getByRole('button', { name: 'Edit item', exact: true }).click();
const box = page.locator('.sheet textarea').last();
ok((await box.inputValue()) === 'one\ncontinued', `the box holds the item's lines (${JSON.stringify(await box.inputValue())})`);
await box.fill('uno\nmas\nmore');
await page.locator('.sheet').last().getByRole('button', { name: 'Save', exact: true }).click();
await page.waitForTimeout(200);
await page.click('#btn-view'); await page.getByRole('button', { name: 'Emacs', exact: true }).click();
const text = await page.inputValue('#editor');
ok(text === '* Head\n- uno\n  mas\n  more\n  - child\n- two\n', `saved with the sublist kept (${JSON.stringify(text)})`);
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
if (failed) process.exit(1);
