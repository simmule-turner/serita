// God-mode on a cell of a table in the Document view: the table commands act on that cell, as at the cursor in the Emacs view, in headless Chrome.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}godtable: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const T = '| a | b |\n|---+---|\n| 1 | 2 |\n| 3 | 4 |\n| 5 | 6 |\n';
const buffer = () => page.evaluate(() => document.querySelector('#editor').value);
/** Opens the table in the Document with god-mode on and the tint on cell `want`, presses `keys`, and returns the text and the tinted cell. */
async function run(keys, want = '3') {
  await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
  if (!(await page.locator('#editor').isVisible())) { await page.click('#btn-view'); await page.getByRole('button', { name: 'Emacs', exact: true }).click(); }
  await page.fill('#editor', T);
  if (!(await page.locator('#outline').isVisible())) { await page.click('#btn-view'); await page.getByRole('button', { name: 'Document', exact: true }).click(); }
  await page.click('#godbtn');
  const cur = () => page.evaluate(() => document.querySelector('.godcell')?.textContent.trim());
  for (let i = 0; i < 8 && (await cur()) !== want; i++) await page.keyboard.press('ArrowDown');
  for (const k of keys) await page.keyboard.press(k);
  await page.waitForTimeout(250);
  return { text: await buffer(), cell: await cur(), message: await page.locator('#message').textContent() };
}
let r = await run(['g', 'ArrowUp']);
ok(r.text === '| a | b |\n|---+---|\n| 3 | 4 |\n| 1 | 2 |\n| 5 | 6 |\n', `M-up moves the row up (${JSON.stringify(r.text)})`);
r = await run(['g', 'ArrowDown']);
ok(r.text === '| a | b |\n|---+---|\n| 1 | 2 |\n| 5 | 6 |\n| 3 | 4 |\n', 'M-down moves the row down');
r = await run(['g', 'Shift+ArrowUp']);
ok(!r.text.includes('| 3 | 4 |') && r.text.includes('| 1 | 2 |'), 'M-S-up deletes the row');
r = await run(['g', 'Shift+ArrowDown']);
ok(r.text.split('\n').length === T.split('\n').length + 1, 'M-S-down inserts a row');
r = await run(['c', '-']);
ok(/\|---\+---\|\n\| 1 \| 2 \|\n\|---\+---\|\n\| 3 \| 4 \|/.test(r.text) || r.text.split('|---').length > 2, `C-c - inserts a rule line (${JSON.stringify(r.text)})`);
r = await run(['g', 'ArrowRight']);
ok(/\| b \| a \|/.test(r.text), 'M-right moves the column right');
r = await run(['g', 'Shift+ArrowLeft']);
ok(!/\| a \|/.test(r.text.split('\n')[0]) || r.text.split('\n')[0].split('|').length === 3, 'M-S-left deletes the column');
r = await run(['c', '?']);
ok(/@3\$1/.test(r.message) || /@\d\$\d/.test(r.message), `C-c ? shows the coordinates of the cell (${r.message})`);
r = await run(['g', 'ArrowUp']);
ok(r.cell === '3', `the tint follows the cell the row moved with (${r.cell})`);
// The c` key of the pad: shown only in a table, one tap edits the field, in both views
const key = page.locator('#godpad button[aria-label="Edit field"]');
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
if (!(await page.locator('#editor').isVisible())) { await page.click('#btn-view'); await page.getByRole('button', { name: 'Emacs', exact: true }).click(); }
await page.fill('#editor', '* Head\nbody\n' + T);
await page.click('#btn-view'); await page.getByRole('button', { name: 'Document', exact: true }).click();
await page.click('#godbtn');
ok(await key.isHidden(), 'the c` key is not shown on a heading');
for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
ok(await key.isVisible(), 'the c` key shows when the tint is on a table cell');
await page.waitForTimeout(300);
const box = await key.boundingBox(); const up = await page.locator('#godpad button[aria-label="Up"]').boundingBox();
ok(Math.abs(box.width - up.width) < 1 && Math.abs(box.height - up.height) < 1 && box.x > up.x + up.width, 'it is the size of the arrow keys, right of Up');
await key.click();
await page.locator('.sheet').last().getByRole('textbox').fill('edited');
await page.locator('.sheet').last().getByRole('button', { name: 'Save', exact: true }).click();
await page.waitForTimeout(300);
ok((await page.locator('#outline').textContent()).includes('edited') && await page.locator('#outline .godcell').count() === 1, 'one tap edits the cell and god-mode is back on');
for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp');
ok(await key.isHidden(), 'the c` key hides again off the table');
await page.keyboard.press('Escape');
await page.click('#btn-view'); await page.getByRole('button', { name: 'Emacs', exact: true }).click();
await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(2, 2); });
await page.click('#godbtn');
ok(await key.isHidden(), 'in the Emacs view the key is hidden on a heading line');
await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
await page.waitForTimeout(150);
ok(await key.isVisible(), 'in the Emacs view the key shows when the pad moves the cursor into a table row');
await page.keyboard.press('ArrowUp');
await page.waitForTimeout(150);
ok(await key.isHidden(), 'and hides when it moves out');
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(150);
await key.click();
await page.waitForSelector('#findbar .field > :is(input, textarea)', { state: 'visible' });
await page.locator('#findbar .field > :is(input, textarea)').fill('text view');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
ok((await buffer()).includes('text view'), 'in the Emacs view one tap asks for the field in the minibuffer and writes it');
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
if (failed) process.exit(1);
