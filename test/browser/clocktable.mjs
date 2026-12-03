// Clock tables in headless Chrome: updating a block with the command and with C-c C-c, and the new Settings rows.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}clocktable: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true' })));
await page.reload(); await page.waitForSelector('.tab.current');
const DOC = '* A\n** B\nCLOCK: [2026-11-23 Mon 09:00]--[2026-11-23 Mon 10:30] =>  1:30\n* C\nCLOCK: [2026-11-24 Tue 14:00]--[2026-11-24 Tue 14:45]\n\n#+BEGIN: clocktable :maxlevel 2\n#+END:\n';
const cursorAt = async (line) => page.evaluate((l) => { const e = document.getElementById('editor'); const o = e.value.split('\n').slice(0, l - 1).reduce((n, s) => n + s.length + 1, 0); e.focus(); e.setSelectionRange(o, o); }, line);
const message = () => page.locator('#message').innerText();
await page.fill('#editor', DOC);
await cursorAt(7);
await page.keyboard.press('Alt+x'); await page.keyboard.type('org-dblock-update'); await page.keyboard.press('Enter');
await page.waitForFunction(() => /dynamic block/.test(document.getElementById('message').innerText));
let t = await page.inputValue('#editor');
ok(/#\+CAPTION: Clock summary at \[\d{4}-\d\d-\d\d \w{3} \d\d:\d\d\]\n\| Headline +\| +Time \|/.test(t), 'the command fills the block with a caption and a table');
ok(/\| A +\| +1:30 \| +\|/.test(t) && /\| \\_ +B +\| +\| 1:30 \|/.test(t) && /\| C +\| +0:45 \|/.test(t), 'the table has the times of the headings');
ok(/Updating dynamic block ‘clocktable’ at line 7\.\.\.done/.test(await message()), 'it says which block it updated');
// a CLOCK line is completed by C-c C-c
await page.fill('#editor', '* H\nCLOCK: [2026-11-26 Thu 08:00]--[2026-11-26 Thu 09:15]\n');
await cursorAt(2);
await page.keyboard.press('Alt+x'); await page.keyboard.type('org-toggle-checkbox'); await page.keyboard.press('Enter');
await page.waitForTimeout(300);
t = await page.inputValue('#editor');
ok(/=>  1:15/.test(t), 'the C-c C-c command on a CLOCK line writes the time');
// the Settings rows
await page.click('#btn-menu'); await page.locator('.sheet').getByRole('button', { name: 'Settings', exact: true }).click(); await page.locator('.sheet').getByRole('button', { name: /\d+ settings/ }).click();
const sheetText = await page.locator('.sheet').innerText();
ok(/Duration format/.test(sheetText) && /Tag inheritance/.test(sheetText) && /Archive newest first/.test(sheetText), 'Settings, Emacs lists the duration, tag inheritance and archive order rows');
ok(errors.length === 0, 'no page errors');
if (errors.length) console.log(errors);
await close();
process.exit(failed ? 1 : 0);
