// 0.17.43 in headless Chrome: C-M-h in an Org buffer marks the element at point; C-M-h again, or a count, extends the region; any other command starts it afresh.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}markdefun: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
const title = () => page.locator('.tab.current .title').textContent();

await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click();
await btn('‹ Settings').click().catch(() => {}); await btn('Dismiss').click().catch(() => {});
await page.fill('#editor', 'one\ntwo\nthree\n');

const TEXT = '- one\n  - two\n    - three\n- four\n';
const run = async (keys) => {
  await page.fill('#editor', TEXT);
  await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(2, 2); });
  for (const k of keys) await page.keyboard.press(k);
  return page.evaluate(() => document.getElementById('editor').value);
};
const cut = 'Control+w';
ok((await run(['Control+Alt+h', cut])) === '  - two\n    - three\n- four\n', 'C-M-h marks the item at point');
ok((await run(['Control+Alt+h', 'Control+Alt+h', cut])) === '    - three\n- four\n', 'C-M-h again extends the region over the next item');
ok((await run(['Control+3', 'Control+Alt+h', cut])) === '- four\n', 'a count of 3 before C-M-h marks three items');
ok((await run(['Control+Alt+h', 'Control+g', 'Control+Alt+h', cut])) === '  - two\n    - three\n- four\n', 'after C-g, C-M-h starts a new region');
await page.fill('#editor', TEXT);
await page.evaluate((n) => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(n, n); }, TEXT.length - 3);
await page.keyboard.press('Control+Alt+h');
await page.keyboard.press('Control+Alt+h');
ok((await page.locator('#message').textContent()).includes('Cannot move further down'), 'C-M-h past the last element says so');
ok(errors.length === 0, 'no page errors');
await close();
process.exit(failed ? 1 : 0);
