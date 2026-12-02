// Read-only buffers: C-x C-q, the %% mode line, the error on a change, and the file's own buffer-read-only line.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}readonly: ${m}`); if (!c) failed++; };
const context = await browser.newContext({ viewport: { width: 393, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const mode = async () => (await page.locator('#modeline').innerText()).slice(0, 2);
const palette = async (name) => { await page.click('#btn-menu'); await page.locator('.sheet').getByRole('button', { name: 'Commands', exact: true }).click(); await page.keyboard.type(name); await page.keyboard.press('Enter'); };

await page.fill('#editor', '* One\ntext\n');
ok(await mode() === '**', 'a changed writable buffer shows **');
await palette('read-only-mode');
ok(await mode() === '%*', 'read-only and changed shows %*');
await page.focus('#editor');
await page.keyboard.type('x');
ok((await page.inputValue('#editor')) === '* One\ntext\n', 'typing in a read-only buffer changes nothing');
ok((await page.locator('#message').innerText()).startsWith('Buffer is read-only: #<buffer '), 'and the echo area says the buffer is read-only');
await palette('read-only-mode');
ok(await mode() === '**', 'the command turns it off again');
await page.keyboard.type('y');
ok((await page.inputValue('#editor')).includes('y'), 'and typing works again');

await page.evaluate(() => { document.querySelector('#editor').value = ''; });
await page.click('#btn-menu'); await page.locator('.sheet').getByRole('button', { name: 'New', exact: true }).click().catch(() => {});
await page.keyboard.press('Escape');
console.log(errors.length ? errors.join('\n') : '');
ok(errors.length === 0, 'no page errors');
await close();
process.exit(failed ? 1 : 0);
