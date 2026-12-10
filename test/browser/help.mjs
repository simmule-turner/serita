// C-h v, C-h k and C-h a: the prompts take keys at once, with no click, and answer in the *Help* tab.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}help: ${m}`); if (!c) failed++; };
const context = await browser.newContext({ viewport: { width: 393, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const palette = async (name) => { await page.click('#btn-menu'); await page.locator('.sheet').getByRole('button', { name: 'Commands', exact: true }).click(); await page.keyboard.type(name); await page.keyboard.press('Enter'); };
const focused = () => page.evaluate(() => document.activeElement?.closest('#findbar') !== null && document.activeElement?.tagName === 'INPUT');

await palette('describe-key');
ok(await focused(), 'the describe-key prompt has focus with no click');
await page.keyboard.press('Control+c');
await page.keyboard.press('Control+s');
await page.waitForSelector('#infopane .infoview.help', { timeout: 3000 });
const text = await page.locator('#infopane .inote').innerText();
ok(/C-c C-s runs the command org-schedule/.test(text), 'C-c C-s is described as org-schedule');
await palette('describe-key');
await page.keyboard.type('c-c c-s');
await page.keyboard.press('Enter');
await page.waitForSelector('#infopane .infoview.help', { timeout: 3000 });
ok(/C-c C-s runs the command org-schedule/.test(await page.locator('#infopane .inote').innerText()), 'c-c c-s typed in lower case is C-c C-s');
await page.getByRole('button', { name: 'Close *Help*' }).click().catch(() => {});

await palette('describe-key');
await page.keyboard.type('C-c C-z C-z');
await page.keyboard.press('Enter');
await page.waitForFunction(() => /undefined/.test(document.querySelector('#message')?.textContent ?? ''), null, { timeout: 3000 }).catch(() => {});
ok(/undefined/.test(await page.locator('#message').innerText()), 'an unbound key is reported as undefined');

await page.getByRole('button', { name: 'Close *Help*' }).click().catch(() => {});
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); s['view.emacsKeys'] = 'true'; localStorage.setItem('serita.settings', JSON.stringify(s)); });
await page.reload(); await page.waitForSelector('.tab.current');
await palette('describe-key');
const field = page.locator('#findbar input');
await page.keyboard.type('C-c C-t');
ok(await field.inputValue() === 'C-c C-t', 'Text: keys typed in Emacs notation fill the describe-key field');
ok(await focused(), 'Text: the describe-key field keeps the focus');
await page.keyboard.press('Escape');

await palette('describe-variable');
ok(await focused(), 'the describe-variable prompt has focus with no click');
await page.keyboard.type('org-tag');
await page.keyboard.press('Tab');
await page.keyboard.press('Enter');
await page.waitForSelector('#infopane .infoview.help .inote', { timeout: 3000 });
ok(/Value:/.test(await page.locator('#infopane .inote').innerText()), 'a variable shows its value');

await page.getByRole('button', { name: 'Close *Help*' }).click().catch(() => {});
await palette('describe-variable');
await page.keyboard.type('european');
ok(await page.locator('.choice', { hasText: 'calendar-date-style' }).count() > 0, 'describe-variable finds a variable by the words of its description');
await page.keyboard.press('Escape');
await palette('apropos-command');
ok(await focused(), 'the apropos prompt has focus with no click');
await page.keyboard.type('schedule');
ok(await page.locator('.choice').count() > 0, 'matches are listed');

const outlinePalette = async (name) => { await page.click('#btn-menu'); await page.locator('.sheet').getByRole('button', { name: 'Commands', exact: true }).click(); await page.keyboard.type(name); await page.locator('.sheet .item', { hasText: name }).first().click(); };
// the same commands in the Outline view, as dialogs
await page.getByRole('button', { name: 'Close *Help*' }).click().catch(() => {});
await page.click('#btn-view'); await page.getByRole('button', { name: 'Outline', exact: true }).click();
const sheetFocus = () => page.evaluate(() => document.activeElement?.tagName === 'INPUT' && document.activeElement.closest('.sheet') !== null);
await outlinePalette('describe-key');
ok(await sheetFocus(), 'Outline: the describe-key dialog has focus with no click');
await page.keyboard.press('Control+c');
await page.keyboard.press('Control+s');
await page.waitForSelector('#infopane .infoview.help .inote', { timeout: 3000 });
ok(/org-schedule/.test(await page.locator('#infopane .inote').innerText()), 'Outline: a pressed chord is described');
await page.getByRole('button', { name: 'Close *Help*' }).click().catch(() => {});
await outlinePalette('describe-variable');
ok(await sheetFocus(), 'Outline: the describe-variable dialog has focus with no click');
await page.keyboard.type('org-tag');
ok(await page.locator('.sheet .choice').count() > 0, 'Outline: matching variables are listed');
await page.keyboard.press('Enter');
await page.waitForSelector('#infopane .infoview.help .inote', { timeout: 3000 });
ok(/Value:/.test(await page.locator('#infopane .inote').innerText()), 'Outline: the variable shows its value');
await page.getByRole('button', { name: 'Close *Help*' }).click().catch(() => {});
await outlinePalette('describe-key');
await page.locator('.sheet').getByRole('button', { name: 'Ctrl', exact: true }).click();
await page.locator('.sheet input[aria-label="Describe key"]').focus();
await page.keyboard.insertText('c');
ok((await page.locator('.sheet input[aria-label="Describe key"]').inputValue()) === 'C-c ', 'Outline: Ctrl then c types C-c in the describe-key field');
await page.locator('.sheet').getByRole('button', { name: 'Meta', exact: true }).click();
await page.keyboard.insertText('x');
ok((await page.locator('.sheet input[aria-label="Describe key"]').inputValue()) === 'C-c M-x ', 'Outline: Meta then x types M-x');
await page.locator('.sheet').getByRole('button', { name: 'Cancel', exact: true }).click();
await outlinePalette('apropos-command');
await page.keyboard.type('schedule');
ok(await page.locator('.sheet .choice').count() > 0, 'Outline: apropos lists matches');
await page.keyboard.press('Escape');

console.log(errors.length ? errors.join('\n') : '');
ok(errors.length === 0, 'no page errors');
await close();
process.exit(failed ? 1 : 0);
