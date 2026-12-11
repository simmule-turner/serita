// Rectangles in headless Chrome, run by name with M-x. The text and point match the Emacs 30.1 answers of conformance 0.1.160.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}rectkeys: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click();
await btn('Dismiss').click();
const R = 'abcdef\nghijkl\nmnopqr\nstuvwx\n';
const setup = () => page.evaluate((t) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(0, 0); }, R);
const value = () => page.evaluate(() => document.getElementById('editor').value);
const at = () => page.evaluate(() => document.getElementById('editor').selectionStart);

await setup(); await page.evaluate(() => document.getElementById('editor').focus());
await page.keyboard.press('Alt+x');
await page.keyboard.type('kill-rectangle');
await page.keyboard.press('Enter');
await page.waitForTimeout(100);
ok(/No region|mark is not set/.test(await page.locator('#message').textContent()), 'with no region a rectangle command says so');
await setup();
await page.keyboard.press('Control+Space');
for (const k of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight']) await page.keyboard.press(k);
await page.keyboard.press('Alt+x'); await page.keyboard.type('kill-rectangle'); await page.keyboard.press('Enter');
await page.waitForTimeout(150);
ok((await value()) === 'cdef\nijkl\nopqr\nstuvwx\n' && (await at()) === 10, 'kill-rectangle takes columns 0 and 1 of three lines and leaves point at the start of line 3');
await page.keyboard.press('End');
await page.keyboard.press('Alt+x'); await page.keyboard.type('yank-rectangle'); await page.keyboard.press('Enter');
await page.waitForTimeout(150);
ok((await value()) === 'cdef\nijkl\nopqrab\nstuvghwx\n    mn', 'yank-rectangle puts it back at the end of line 3, adding a padded line');

// Registers: copy the region to a register, insert it, number registers, positions
await page.evaluate(() => { const e = document.getElementById('editor'); e.value = '0123456789\nabcdefghij\n'; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(2, 2); });
await page.keyboard.press('Control+Space');
for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
const run = async (name, ...typed) => { await page.keyboard.press('Alt+x'); await page.keyboard.type(name); await page.keyboard.press('Enter'); for (const t of typed) { await page.waitForSelector('#findbar:not([hidden])'); await page.keyboard.type(t); await page.keyboard.press('Enter'); } await page.waitForTimeout(120); };
await run('copy-to-register', 'a');
await page.evaluate(() => document.getElementById('editor').setSelectionRange(14, 14));
await run('insert-register', 'a');
ok((await value()) === '0123456789\nabc2345defghij\n' && (await at()) === 14, 'insert-register puts the region where the cursor is, with the cursor before it');
await run('insert-register', 'z');
ok(/does not contain text/.test(await page.locator('#message').textContent()), 'an empty register says so');
await run('point-to-register', 'p');
await page.evaluate(() => document.getElementById('editor').setSelectionRange(0, 0));
await run('jump-to-register', 'p');
ok((await at()) === 14, 'jump-to-register goes back to the stored position');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
