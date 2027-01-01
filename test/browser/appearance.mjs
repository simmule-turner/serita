// Appearance, tag column, heading swipe and session restore, in headless Chrome.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}appearance: ${m}`); if (!c) failed++; };
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, colorScheme: 'light' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (name) => sheet.getByRole('button', { name, exact: true });
const css = (sel, prop) => page.evaluate(([s, p]) => getComputedStyle(document.querySelector(s))[p], [sel, prop]);

ok((await css('#editor', 'fontSize')) === '16px', 'the text is 16px by default');
ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'light', 'System follows a light device');
await page.emulateMedia({ colorScheme: 'dark' });
await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark').catch(() => {});
ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'System follows a dark device');
await page.emulateMedia({ colorScheme: 'light' });

await page.click('#btn-menu'); await btn('Settings').click(); await sheet.getByRole('button', { name: /Appearance/ }).click();
await btn('Dark').click();
ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'choosing Dark switches the theme');
await btn('Light').click();
ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'light', 'choosing Light switches it back');
await sheet.getByRole('button', { name: /Dark colors/ }).click();
await sheet.locator('input.hex').first().waitFor();
ok((await sheet.locator('.colors .sec').allInnerTexts()).join('|') === 'Document|App|Headings and code|Emacs view' && (await sheet.locator('.colorrow .colorname').first().textContent()) === 'Background', 'Dark colors lists the colors by what they are for');
ok(await sheet.locator('.colorrow', { hasText: 'the booking page' }).first().locator('.colorname').evaluate((e) => getComputedStyle(e).color) === 'rgb(120, 174, 237)', 'a name is written in its color');
const few = await sheet.locator('.colorrow').count();
await sheet.getByRole('button', { name: /More app colors/ }).click();
ok((await sheet.locator('.colorrow').count()) === few + 6, 'More shows the colors few people change');
await sheet.getByLabel('Background as #rrggbb', { exact: true }).fill('#102030');
await btn('Save').click();
ok(await page.evaluate(() => document.getElementById('user-colors').textContent.includes('--bg: #102030') && document.getElementById('user-colors').textContent.includes('data-theme="dark"')), 'saving a color applies it to the Dark theme only');
ok((await sheet.getByRole('button', { name: /Dark colors/ }).textContent()).includes('1 changed'), 'the row says how many colors differ');
await sheet.getByRole('button', { name: /Dark colors/ }).click();
await btn('Reset').click();
ok(await page.evaluate(() => document.getElementById('user-colors').textContent.trim() === ''), 'Reset goes back to the defaults');
const line = () => page.evaluate(() => { const c = getComputedStyle(document.getElementById('modeline')); return `${c.backgroundColor} ${c.color}`; });
ok(await line() === 'rgb(95, 99, 104) rgb(255, 255, 255)', 'the mode line is white on gray');
await sheet.getByRole('button', { name: /Light colors/ }).click();
await sheet.getByRole('button', { name: /More app colors/ }).click();
await sheet.getByLabel('Mode line as #rrggbb', { exact: true }).fill('#d0e0f0');
await sheet.getByLabel('Mode line text as #rrggbb', { exact: true }).fill('#102030');
await btn('Save').click();
ok(await line() === 'rgb(208, 224, 240) rgb(16, 32, 48)', 'Mode line and Mode line text color it');
await sheet.getByRole('button', { name: /Light colors/ }).click();
await btn('Reset').click();
await btn('Font size larger').click();
ok((await css('#editor', 'fontSize')) === '17px', 'the size stepper changes the text size');
await btn('Paragraph spacing larger').click();
ok((await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ps').trim())) === '11px', 'the paragraph spacing stepper changes the gap');
await btn('‹ Settings').click();
await btn('Dismiss').click();

// Heading swipe
await page.evaluate(() => document.getElementById('editor').focus());
await page.fill('#editor', '* One\nbody\n** Sub\n');
await page.click('#btn-view'); await btn('Document').click();
const head = page.locator('.ol-head').first();
const box = await head.boundingBox();
const before = await page.locator('.ol-line').count();
await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + 20, box.y + box.height / 2, { steps: 6 });
await page.mouse.up();
ok((await page.locator('.ol-line').count()) !== before, 'swiping a heading right to left changes what is shown, like TAB');

// Heading rows follow the font size
const rowH = async (px) => { await page.evaluate((v) => document.documentElement.style.setProperty('--fs', v + 'px'), px); return (await head.boundingBox()).height; };
const h16 = await rowH(16), h6 = await rowH(6), h32 = await rowH(32);
ok(h6 < h16 * 0.7 && h32 > h16, `a heading row shrinks with a smaller font and grows with a larger one (${h6} / ${h16} / ${h32} px)`);
await page.evaluate(() => document.documentElement.style.removeProperty('--fs'));

// Restore
await page.waitForTimeout(700);
await page.reload();
await page.waitForSelector('.tab.current');
ok((await page.locator('.tab').count()) === 1, 'a reload reopens the tabs');
await page.click('#btn-view'); await btn('Emacs').click();
ok((await page.locator('#editor').inputValue()) === '* One...\n', 'and the unsaved text and the fold come back');

ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join('; ') : ''}`);
await close();
process.exit(failed ? 1 : 0);
