// The interactive column view in headless Chrome: opened by C-c C-x C-c and by the command, in the Text and the Outline view; the table, the
// cell picked, the edit sheet with the allowed values, and Widen, Narrow and Quit.
import { start, showView } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}columnview: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const DOC = '#+COLUMNS: %25ITEM %TODO %Effort{:}\n* TODO A\n:PROPERTIES:\n:Effort_ALL: 0:30 1:00 2:00\n:END:\n** B\n:PROPERTIES:\n:Effort: 1:00\n:END:\n** C\n:PROPERTIES:\n:Effort: 0:30\n:END:\n';
for (const mode of ['text', 'outline']) {
  const setMode = async (m) => { await page.evaluate((v) => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': v, 'view.emacsKeys': 'true' })), m); await page.reload(); await page.waitForSelector('.tab.current'); await showView(page, m); };
  await setMode('text');
  await page.fill('#editor', DOC);
  await page.evaluate((n) => document.getElementById('editor').setSelectionRange(n, n), DOC.indexOf('TODO A')); // the view holds the entry at the cursor and those below it
  await page.waitForTimeout(700);
  if (mode === 'outline') { await setMode('outline'); await page.waitForSelector('#outline .ol-head'); }
  if (mode === 'text') { await page.keyboard.press('Alt+x'); await page.keyboard.type('org-columns'); await page.keyboard.press('Enter'); }
  else { await page.click('#btn-menu'); await page.locator('.sheet').getByRole('button', { name: 'Commands', exact: true }).click(); await page.locator('.sheet input').fill('org-columns'); await page.locator('.sheet .item', { hasText: 'Column view' }).first().click(); }
  await page.waitForSelector('.sheet.cv');
  const sheet = page.locator('.sheet.cv');
  const t = await sheet.innerText();
  ok(/Column view/.test(t) && /%25ITEM/.test(t) && /ITEM/.test(t) && /Effort/.test(t), `${mode}: the sheet shows the format and the titles`);
  ok((await sheet.locator('tbody tr').count()) === 3, `${mode}: one row for each entry`);
  ok(/1:30/.test(await sheet.locator('tbody tr').first().innerText()), `${mode}: the parent shows the sum of the entries below`);
  const labels = await sheet.locator('.row > button').allInnerTexts();
  ok(labels.join(',') === 'Edit,Value,Widen,Narrow,Quit', `${mode}: the buttons are Edit, Value, Widen, Narrow, Quit`);
  // pick B's Effort and edit it with the allowed values of A
  await sheet.locator('tbody tr').nth(1).locator('td').nth(2).click();
  ok(await sheet.locator('td.cur').count() === 1, `${mode}: one cell is the current one`);
  await sheet.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.waitForSelector('.sheet:not(.cv) input');
  const es = page.locator('.sheet').last();
  ok((await es.locator('.chip').allInnerTexts()).join(',') === '0:30,1:00,2:00', `${mode}: the allowed values are chips`);
  await es.getByRole('button', { name: 'Next ›', exact: true }).click();
  ok(await es.locator('input').inputValue() === '2:00', `${mode}: Next steps to the value after 1:00`);
  await es.getByRole('button', { name: 'Next ›', exact: true }).click();
  ok(await es.locator('input').inputValue() === '0:30', `${mode}: Next wraps round`);
  await es.getByRole('button', { name: '‹ Prev', exact: true }).click();
  ok(await es.locator('input').inputValue() === '2:00', `${mode}: Prev wraps back`);
  await es.getByRole('button', { name: 'Save', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.sheet').length === 1);
  ok(/2:00/.test(await sheet.locator('tbody tr').nth(1).innerText()) && /2:30/.test(await sheet.locator('tbody tr').first().innerText()), `${mode}: the table shows the new value and the new sum`);
  // widen and narrow
  const w0 = await sheet.locator('thead th').nth(2).evaluate((e) => e.getBoundingClientRect().width);
  await sheet.getByRole('button', { name: 'Widen', exact: true }).click();
  const w1 = await sheet.locator('thead th').nth(2).evaluate((e) => e.getBoundingClientRect().width);
  await sheet.getByRole('button', { name: 'Narrow', exact: true }).click();
  const w2 = await sheet.locator('thead th').nth(2).evaluate((e) => e.getBoundingClientRect().width);
  ok(w1 > w0 && w2 === w0, `${mode}: Widen and Narrow change the width of the column`);
  await sheet.getByRole('button', { name: 'Value', exact: true }).click();
  ok(/2:00/.test(await page.locator('#message').innerText()), `${mode}: Value shows the whole value`);
  await sheet.getByRole('button', { name: 'Quit', exact: true }).click();
  await page.waitForFunction(() => !document.querySelector('.sheet.cv'));
  ok(true, `${mode}: Quit closes the sheet`);
}
ok(errors.length === 0, 'no page errors');
if (errors.length) console.log(errors);
await close();
process.exit(failed ? 1 : 0);
