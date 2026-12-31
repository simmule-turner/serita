// God-mode stays on until it is dismissed: a sheet puts the pad away while it is open, and it is back when the sheet closes; a question leaves it up (godask.mjs has the keys), in headless Chrome.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}godstay: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 }, hasTouch: true, godStays: true })).newPage();
page.setDefaultTimeout(6000);
page.on('pageerror', (e) => ok(false, `no page error: ${e.message}`));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text' })); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const pad = page.locator('#godpad'); const up = async () => { await page.waitForTimeout(80); return pad.isVisible(); };
const tab = () => page.locator('.tab.current .title').innerText();
const padKey = (name) => pad.getByRole('button', { name, exact: true }).click();
const dismiss = async () => { await page.click('#godbtn'); await page.waitForTimeout(50); };
await page.fill('#editor', '* TODO one\nbody\n* two\n');
await page.evaluate(() => document.getElementById('editor').setSelectionRange(2, 2));
await page.click('#godbtn'); ok(await up(), 'g shows the pad');
const spot = await pad.boundingBox();

// C-x b: cancelled, then answered
await padKey('Switch buffer (C-x b)'); await page.waitForSelector('#findbar .field > :is(input, textarea)');
ok(await up(), 'the pad stays while C-x b asks'); ok((await page.getAttribute('#godbtn', 'aria-pressed')) === 'true', 'and the g button still says god-mode is on');
await page.keyboard.press('Escape'); ok(await up(), 'cancelled: the pad is back');
await padKey('Switch buffer (C-x b)'); await page.waitForSelector('#findbar .field > :is(input, textarea)'); await page.keyboard.type(' notes '); await page.keyboard.press('Enter');
await page.waitForTimeout(200); if (await page.locator('.sheet').count()) await page.keyboard.press('Escape');
ok(await up(), `answered: the pad is back (${await tab()})`);
const again = await pad.boundingBox(); ok(Math.abs(again.x - spot.x) < 1 && Math.abs(again.y - spot.y) < 1, 'where it was');
ok(await page.evaluate(() => document.getElementById('editor').inputMode === 'none'), 'the on-screen keyboard stays down');
await page.keyboard.press('n'); ok((await page.inputValue('#editor')).indexOf('n* TODO') < 0, 'and a key is a god-mode key');

// a sheet, and a chain of sheets
await page.click('#btn-menu'); await page.waitForSelector('.sheet'); ok(!(await up()), 'the pad is away under the menu');
await page.locator('.sheet').getByRole('button', { name: 'Settings', exact: true }).click(); await page.waitForTimeout(100); ok(!(await up()), 'and under the next sheet');
await page.locator('.sheet').last().getByRole('button', { name: 'Dismiss' }).click(); ok(await up(), 'dismissed: the pad is back');
await page.click('#btn-agenda'); await page.waitForSelector('.sheet'); await page.keyboard.press('t'); await page.waitForSelector('.agenda'); ok(!(await up()), 'the agenda has the keys');
await page.keyboard.press('q'); ok(await up(), 'q in the agenda: the pad is back');

// with the on-screen keyboard asked for
await padKey('Show or hide the keyboard'); ok(await page.evaluate(() => document.getElementById('editor').inputMode === 'text'), 'the pad raises the keyboard');
await padKey('Switch buffer (C-x b)'); await page.waitForSelector('#findbar .field > :is(input, textarea)'); await page.keyboard.press('Escape'); await up();
ok(await page.evaluate(() => document.getElementById('editor').inputMode === 'text' && document.activeElement.id === 'editor'), 'and it is still up after a question');
await padKey('Show or hide the keyboard');

// the Document view keeps its row
await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name: 'Document', exact: true }).click(); ok(await up(), 'the pad is there in the Document view');
await padKey('Down'); const row = () => page.evaluate(() => document.querySelector('.godcur')?.dataset.line); const line = await row();
await page.click('#btn-menu'); await page.waitForSelector('.sheet'); await page.keyboard.press('Escape'); await up(); ok(line !== undefined && (await row()) === line, `and its row is the same after a sheet (${line})`);

// in a search C-v and C-x are Emacs's with god-mode on, and paste and cut without it; the Undo button only goes back, and C-/ after another key does it again
await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name: 'Emacs', exact: true }).click(); await up();
await dismiss(); await page.fill('#editor', 'foo\nbar\n'); await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(0, 0); });
const said = () => page.locator('#message').textContent(); const finding = () => page.locator('#findbar').isVisible();
await page.keyboard.press('Control+s'); await page.keyboard.type('foo'); await page.keyboard.press('Control+x'); await page.waitForTimeout(50); ok(await finding(), 'a held Ctrl+X leaves the search alone'); await page.keyboard.press('Escape');
await page.click('#godbtn'); await page.keyboard.press('s'); await page.waitForSelector('#findbar .field > :is(input, textarea)'); await page.keyboard.type(' foo '); await page.keyboard.press('Control+x'); await page.waitForTimeout(50);
ok(!(await finding()) && (await said()) === 'C-x-', `with god-mode on C-x ends the search and waits for the next key (${await said()})`);
await page.keyboard.press('x'); await page.waitForTimeout(50); ok(await page.evaluate(() => document.getElementById('editor').selectionStart === 0), 'C-x C-x goes back to where the search began');
await page.keyboard.press('k'); await page.waitForTimeout(50); const killed = await page.inputValue('#editor');
await page.keyboard.press('/'); await page.waitForTimeout(50); ok((await page.inputValue('#editor')) === 'foo\nbar\n' && (await said()) === 'Undo', '/ undoes');
await page.keyboard.press('n'); await page.keyboard.press('/'); await page.waitForTimeout(50); ok((await page.inputValue('#editor')) === killed && (await said()) === 'Redo', `after another key it does it again (${await said()})`);
const undoBtn = page.locator('#tools').getByRole('button', { name: 'Undo', exact: true });
await page.keyboard.press('/'); await page.waitForTimeout(50); ok((await page.inputValue('#editor')) === 'foo\nbar\n', 'and right after it goes on back');
await page.keyboard.press('n'); await undoBtn.click(); await page.waitForTimeout(50); ok((await page.inputValue('#editor')) !== killed, 'the Undo button never does it again');

// dismissed
await dismiss(); ok(!(await up()), 'g puts it away');
await page.click('#btn-menu'); await page.waitForSelector('.sheet'); await page.keyboard.press('Escape'); ok(!(await up()), 'and a sheet does not bring it back');
await close();
process.exit(failed ? 1 : 0);
