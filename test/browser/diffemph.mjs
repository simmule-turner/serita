// 0.17.37 in headless Chrome: Save some buffers with Diff (a read-only *Diff* tab, the question comes back, back to the starting tab),
// and emphasis inside table cells in the Outline view.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}diffemph: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
const ans = (k) => page.getByRole('button', { name: `Answer ${k}`, exact: true });
const prompt = () => page.locator('#findbar .prompt').textContent();
const title = () => page.locator('.tab.current .title').textContent();

await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click();
await btn('‹ Settings').click().catch(() => {}); await btn('Dismiss').click().catch(() => {});
await page.fill('#editor', 'one\ntwo\nthree\n');
await page.click('#btn-files'); await btn('Save as').click();
await sheet.getByLabel('File name').fill('d.txt');
await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote local:d.txt'));
await page.fill('#editor', 'NEW\none\ntwo\nthree\n');

await page.click('#btn-files'); await btn('Save some buffers').click();
await ans('d').click();
await page.waitForTimeout(150);
ok((await title()) === '*Diff*', 'Diff shows the *Diff* tab');
const text = await page.evaluate(() => document.getElementById('editor').value);
ok(/^diff -u --label /.test(text) && text.includes('@@ -1,3 +1,4 @@\n+NEW\n one\n two\n three\n') && /\nDiff finished\.  \w{3} \w{3} [ \d]\d \d\d:\d\d:\d\d \d{4}\n$/.test(text), 'the diff reads as Emacs prints it');
ok((await prompt()) === 'Save d.txt?', 'the question stays in the minibuffer');
await page.evaluate(() => { const e = document.getElementById('editor'); e.scrollTop = 0; });
ok(await page.locator('#layer .scrim').count() === 0, 'nothing dims the *Diff* buffer');
ok(/\(Diff\)/.test(await page.locator('#modeline').textContent()), 'the mode line says Diff');
ok(await page.locator('#hl .df-added').count() === 1 && await page.locator('#hl .df-hunk').count() === 1 && await page.locator('#hl .df-header').count() === 3, 'the lines carry their diff faces');
await ans('q').click();
await page.waitForTimeout(150);
await page.locator('.tab', { hasText: '*Diff*' }).click();
await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(0, 0); });
await page.keyboard.press('n');
ok(await page.evaluate(() => { const e = document.getElementById('editor'); return e.value.slice(e.selectionStart, e.selectionStart + 2) === '@@'; }), 'n goes to the first hunk');
await page.evaluate(() => { const e = document.getElementById('editor'); e.setSelectionRange(0, 0); });
await page.keyboard.press('N');
ok(await page.evaluate(() => { const e = document.getElementById('editor'); return e.value.slice(e.selectionStart, e.selectionStart + 4) === '--- '; }), 'N goes to the first file');
await page.evaluate(() => { const e = document.getElementById('editor'); e.setSelectionRange(0, 0); });
await page.keyboard.press('k');
await page.waitForTimeout(100);
ok(!(await page.evaluate(() => document.getElementById('editor').value)).includes('@@ -1,3'), 'k kills the hunk at point, in the read-only Diff buffer');
await page.keyboard.press('K');
await page.waitForTimeout(100);
ok(await page.locator('#message').textContent() === 'No hunks', 'K with no hunk left says No hunks');
await page.keyboard.press('q');
await page.waitForTimeout(150);
ok(await page.locator('.tab', { hasText: '*Diff*' }).count() === 0, 'q closes the *Diff* tab');
await page.click('#btn-files'); await btn('Save some buffers').click(); await ans('d').click(); await page.waitForTimeout(100); await ans('q').click(); await page.waitForTimeout(150);
ok((await title()).startsWith('d.txt'), 'canceling goes back to the tab it started from');
ok(await page.locator('.tab', { hasText: '*Diff*' }).count() === 1, 'the *Diff* tab stays open');

// a second Diff reuses the buffer
await page.click('#btn-files'); await btn('Save some buffers').click();
await ans('d').click(); await page.waitForTimeout(100); await ans('n').click(); await page.waitForTimeout(150);
ok(await page.locator('.tab', { hasText: '*Diff*' }).count() === 1, 'a second Diff reuses the *Diff* tab');

// a buffer with no file
await page.click('#btn-files'); await btn('New').click();
await page.fill('#editor', 'scratch text');
await page.click('#btn-files'); await btn('Save some buffers').click();
await page.waitForFunction(() => /^Save /.test(document.querySelector('#findbar .prompt')?.textContent ?? ''));
if ((await prompt()) === 'Save d.txt?') await ans('n').click();
await page.waitForFunction(() => /^Save /.test(document.querySelector('#findbar .prompt')?.textContent ?? ''));
await ans('d').click();
await page.waitForTimeout(150);
ok((await page.locator('#message').textContent()).includes('Buffer is not visiting a file'), 'Diff on a buffer with no file says so');
await ans('q').click();

// emphasis in table cells, Outline view
await page.click('#btn-files'); await btn('New').click();
await page.fill('#editor', '* T\n| a | *b* x | /i *n* j/ |\n|---+---+---|\n| *a | b* | =v= |\n');
await page.click('#btn-view');
const v = page.locator('.sheet').getByRole('button', { name: /Outline/ });
if (await v.count()) await v.first().click();
await page.waitForSelector('.ol-table');
ok(await page.locator('.ol-table b').count() >= 2, 'bold inside cells is drawn');
ok(await page.locator('.ol-table i').count() === 1, 'italic inside a cell is drawn');
ok((await page.locator('.ol-table tr').nth(2).textContent()).includes('*a'), 'a pair that spans two cells stays as typed');

ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
