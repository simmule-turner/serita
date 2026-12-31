// 0.17.43 in headless Chrome: the question of Save some buffers is asked in the minibuffer in both views, with Emacs's keys; C-r views the buffer read-only, C-h lists the keys, d leaves the *Diff* buffer live, and the command ends on the tab it began on.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}savesome: ${m}`); if (!c) failed++; };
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

await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); 
await btn('‹ Settings').click().catch(() => {}); await btn('Dismiss').click().catch(() => {});
await page.fill('#editor', 'one\ntwo\nthree\n');
await page.click('#btn-files'); await btn('Save as').click();
await sheet.getByLabel('File name').fill('d.txt');
await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote local:d.txt'));

const asking = () => page.waitForFunction(() => /^Save /.test(document.querySelector('#findbar .prompt')?.textContent ?? ''));
const value = () => page.inputValue('#editor');
const setView = async (name) => { await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name: new RegExp(name) }).first().click(); await page.waitForTimeout(150); };
for (const view of ['text', 'outline']) {
  await page.fill('#editor', `* ${view}\none\n`);
  if (view === 'outline') await setView('Document');
  await page.click('#btn-files'); await btn('Save some buffers').click();
  await asking();
  ok((await prompt()) === 'Save d.txt?', `${view}: the question is in the minibuffer`);
  ok(await page.locator('#layer .scrim').count() === 0, `${view}: nothing dims the screen`);
  await ans('C-h').click();
  ok(/^y save, n skip/.test(await prompt()) && await page.locator('#findbar .prompt').isVisible(), `${view}: C-h lists the keys in the minibuffer`);
  ok(await page.evaluate(() => { const i = document.querySelector('#findbar .field > :is(input, textarea)'); return getComputedStyle(i).opacity === '0' && document.activeElement === i && !i.readOnly; }), `${view}: the empty input row is out of sight while the keys show, and keeps the on-screen keyboard`);
  await ans('C-h').click();
  ok((await prompt()).startsWith('y save') , `${view}: C-h again keeps the list`);
  await ans('d').click(); await page.waitForTimeout(100);
  ok((await prompt()) === 'Save d.txt?' && await page.locator('#findbar .field > :is(input, textarea)').isVisible(), `${view}: the next answer brings the question back`);
  await page.evaluate(() => { document.querySelector('#findbar .field > :is(input, textarea)').focus(); document.execCommand('insertText', false, 'n'); }); await page.waitForTimeout(100);
  ok(await page.locator('#findbar').isHidden(), `${view}: a letter from an on-screen keyboard answers`);
  await page.click('#btn-files'); await btn('Save some buffers').click(); await asking();
  await ans('d').click(); await page.waitForTimeout(150);
  ok((await title()) === '*Diff*' && (await prompt()) === 'Save d.txt?', `${view}: d shows the diff and the question stays`);
  await ans('n').click(); await page.waitForTimeout(150);
  ok((await title()).startsWith('d.txt'), `${view}: answering ends on the starting tab`);
  if (view === 'outline') await setView('Emacs');
}
await page.fill('#editor', 'changed\n');
await page.click('#btn-files'); await btn('Save some buffers').click(); await asking();
await ans('C-r').click(); await page.waitForTimeout(100);
await page.locator('#editor').focus().catch(() => {});
const before = await value();
await page.keyboard.press('x').catch(() => {});
ok((await value()) === before, 'C-r makes the buffer read-only while the question is up');
await ans('n').click(); await page.waitForTimeout(100);
await page.fill('#editor', 'edited again\n');
ok((await value()) === 'edited again\n', 'the buffer can be edited again after the answer');
await page.click('#btn-files'); await btn('Save some buffers').click(); await asking();
await ans('y').click(); await page.waitForTimeout(300);
ok(await page.locator('#findbar:not([hidden])').count() === 0, 'y saves and ends the question');
ok(errors.length === 0, 'no page errors');
await close();
process.exit(failed ? 1 : 0);
