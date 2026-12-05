// C-x z (repeat), M-/ and C-M-/ (dabbrev) in the Text view, in headless Chrome.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}repeat: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click(); await btn('Dismiss').click();
const at = async (text, o) => { await page.fill('#editor', text); await page.evaluate((x) => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(x, x); }, o); };
const text = () => page.inputValue('#editor');
const point = () => page.evaluate(() => document.getElementById('editor').selectionStart);
const msg = () => page.locator('#message').textContent();
const ctrl = async (k) => { await page.locator('#keyrow button', { hasText: 'Ctrl' }).click(); await page.keyboard.press(k); };

await page.evaluate(() => { const e = document.getElementById('editor'); e.value = 'abc\n'; e.focus(); e.setSelectionRange(0, 0); });
await ctrl('x'); await page.keyboard.press('z');
ok((await msg()) === 'There is nothing to repeat' && (await text()) === 'abc\n', 'with nothing to repeat C-x z says so');
await at('alpha beta gamma delta\n', 0);
await ctrl('d');
await ctrl('x'); await page.keyboard.press('z');
ok((await text()) === 'pha beta gamma delta\n', 'C-x z repeats C-d');
ok((await msg()).startsWith('Repeating command'), 'and says so');
await page.keyboard.press('z'); await page.keyboard.press('z');
ok((await text()) === 'a beta gamma delta\n', 'z after it repeats again, once for each press');
await page.keyboard.press('Alt+f');
await page.keyboard.press('z');
ok((await text()).includes('z') && (await point()) > 0, 'any other key ends the repeating, so z is typed');

await at('alphabet alpine alp\n', 19);
await page.keyboard.press('Alt+/');
ok((await text()) === 'alphabet alpine alpine\n', 'M-/ takes the nearest word before');
await page.keyboard.press('Alt+/');
ok((await text()) === 'alphabet alpine alphabet\n', 'M-/ again takes the next one');
await page.keyboard.press('Alt+/');
ok((await text()) === 'alphabet alpine alp\n' && (await msg()).startsWith('No further dynamic expansion'), 'and at the end puts back what you typed');
await at('foo-bar foo-baz fo\n', 18);
await page.keyboard.press('Control+Alt+/');
ok((await text()) === 'foo-bar foo-baz foo-ba\n', 'C-M-/ completes what the words share');
ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join('; ') : ''}`);
await close();
process.exit(failed ? 1 : 0);
