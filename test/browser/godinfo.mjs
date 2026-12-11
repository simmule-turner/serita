// 0.17.44 in headless Chrome: the god-mode button and pad work in the *Info* tab, whose keys are the reader's, and the button turns god-mode off there.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}godinfo: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.click('#btn-menu');
await page.locator('.sheet').getByRole('button', { name: 'Info', exact: true }).click();
await page.waitForSelector('#infopane .infoview');
const node = () => page.locator('#infopane .abar .title, #infopane .abar span').last().textContent();
const where = () => page.locator('#infopane').innerText();

ok(await page.locator('#godbtn').isVisible(), 'the g button shows in the Info tab');
await page.click('#godbtn');
ok(await page.locator('#godpad').isVisible(), 'it raises the pad');
const before = await where();
await page.keyboard.press(' '); // literal
await page.keyboard.press(']');
await page.waitForTimeout(150);
ok((await where()) !== before, 'literal ] goes to the next node (Info-forward-node) through god-mode');
await page.keyboard.press(' ');
await page.keyboard.press('[');
await page.waitForTimeout(150);
ok((await where()) === before, 'literal [ goes back');
await page.click('#godpad button[aria-label="Down"]');
ok(await page.locator('#godpad').isVisible(), 'the pad keys do not close god-mode');
await page.click('#godbtn');
ok(await page.locator('#godpad').isHidden(), 'the g button turns god-mode off in the Info tab');
const typed = await page.evaluate(() => document.getElementById('editor').value);
ok(typed === '', 'nothing reached the editor');
ok(errors.length === 0, 'no page errors: ' + errors.join(';'));
await close();
process.exit(failed ? 1 : 0);
