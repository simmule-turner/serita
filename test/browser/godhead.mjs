// 0.17.37 in headless Chrome: god-mode shows where you are (the cursor line in Text, the current heading in Outline, moved by C-n and C-p), narrowing in the Outline view, and no pinch-zoom.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}godhead: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'org-startup-truncated': 'nil' })); }); // these checks start with long lines wrapped
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click(); await btn('Dismiss').click();
const set = (text, offset) => page.evaluate(([t, o]) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(o, o); }, [text, offset]);
const buffer = () => page.evaluate(() => document.getElementById('editor').value);
const visible = (id) => page.locator(id).isVisible();
const value = () => page.evaluate(() => document.getElementById('editor').value);

ok(await page.evaluate(() => /user-scalable=no/.test(document.querySelector('meta[name=viewport]').content) && getComputedStyle(document.body).touchAction === 'pan-x pan-y'), 'the page blocks pinch-zoom');
ok(await page.evaluate(() => { const e = new Event('gesturestart', { cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented; }), 'a pinch gesture is cancelled');
ok(await page.evaluate(() => { const e = new WheelEvent('wheel', { ctrlKey: true, cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented; }), 'Ctrl and the wheel do not zoom');

await set('* One\nbody one\n* Two\nbody two\n** Child\n* Three\n', 8);
await page.keyboard.press('Escape');
ok(await visible('#godline'), 'god-mode tints the line of the cursor in the Text view');
const top1 = await page.evaluate(() => document.getElementById('godline').style.top);
await page.keyboard.press('n');
await page.waitForTimeout(100);
const top2 = await page.evaluate(() => document.getElementById('godline').style.top);
ok(top1 !== top2, 'the tint follows C-n');
await page.keyboard.press('Escape');
ok(!(await visible('#godline')), 'the tint goes with god-mode');

// A line that wraps is tinted over all its rows, including the row the cursor is on
await set(`short\n- ${'word '.repeat(40)}end\nlast\n`, 6 + 2 + 5 * 22);
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
const wrapped = await page.evaluate(() => { const g = document.getElementById('godline'); const e = document.getElementById('editor'); return { h: parseFloat(g.style.height), lh: parseFloat(getComputedStyle(e).lineHeight) }; });
ok(wrapped.h >= wrapped.lh * 3, 'the tint of a wrapped line covers every row of it');
await page.keyboard.press('Escape');
await set('* One\nbody one\n* Two\nbody two\n** Child\nchild text\n* Three\n| a | b |\n|---+---|\n| c | d |\nafter\n', 8);

// Outline view
await page.evaluate(() => document.getElementById('btn-view').click());
const view = page.locator('.sheet').getByRole('button', { name: /Outline/ });
if (await view.count()) await view.first().click();
await page.click('#godbtn');
ok(await page.locator('.ol-head.godcur').count() === 1, 'one heading is the current one in the Outline view');
await page.keyboard.press('n');
ok(await page.locator('.ol-line.godcur').count() === 1 && /body one/.test(await page.locator('.ol-line.godcur').textContent()), 'C-n steps into the body under the heading');
await page.keyboard.press('n');
ok((await page.locator('.ol-head.godcur .title').textContent()).trim() === 'Two', 'C-n then reaches the next heading');
await page.keyboard.press('c'); await page.keyboard.press('t');
await page.waitForTimeout(150);
ok(!(await visible('.sheet')), 'a heading command acts on the current heading without asking which');
ok(/TODO/.test(await page.locator('.ol-head.godcur').textContent()), 'c t changed the current heading');
await page.keyboard.press('p'); await page.keyboard.press('p');
ok((await page.locator('.ol-head.godcur .title').textContent()).trim() === 'One', 'C-p moves back through the body');

// Narrowing in the Outline view: x n s narrows to the current heading, x n w widens.
await page.keyboard.press('n'); await page.keyboard.press('n');
await page.keyboard.press('x'); await page.keyboard.press('n'); await page.keyboard.press('s');
await page.waitForTimeout(150);
ok(await page.locator('.ol-head').count() === 2 && !/One|Three/.test(await page.locator('#outline').textContent()), 'x n s narrows the Outline view to the current subtree');
ok(/Narrow/.test(await page.locator('#modeline').textContent().catch(() => '') || await page.evaluate(() => document.body.textContent)), 'the mode line says Narrow');
await page.keyboard.press('x'); await page.keyboard.press('n'); await page.keyboard.press('w');
await page.waitForTimeout(150);
ok(await page.locator('.ol-head').count() === 4, 'x n w shows every heading again');
// Arrows step rows; Left and Right fold a heading one level; Return acts like a tap
await page.keyboard.press('Escape');
await page.click('#godbtn');
const cur = () => page.locator('.godcur').first().textContent();
for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp');
await page.keyboard.press('ArrowDown');
ok(/body one/.test(await cur()), 'Down steps into the body');
await page.keyboard.press('ArrowUp');
await page.keyboard.press('ArrowLeft');
await page.waitForTimeout(100);
ok(!/body one/.test(await page.locator('#outline').textContent()), 'Left folds the heading');
await page.keyboard.press('ArrowDown');
ok((await page.locator('.ol-head.godcur .title').textContent()).trim() === 'Two', 'folded rows are skipped');
await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(100);
const shown = await page.locator('#outline').textContent();
ok(/Child/.test(shown) && !/child text/.test(shown), 'Left folds a subtree one level, to its children');
await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100);
ok(/child text/.test(await page.locator('#outline').textContent()), 'Right unfolds one level, to the subtree');
await page.keyboard.press('Enter');
await page.waitForTimeout(150);
ok(await visible('.sheet'), 'Return opens the sheet a tap on the heading opens');
await page.keyboard.press('Escape');

// A table is one highlighted block: Up and Down move by row, Left and Right by column
if (await visible('#godbar')) await page.keyboard.press('Escape');
await page.click('#godbtn');
for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowUp');
ok(await page.locator('.ol-table.godtable').count() === 1 && await page.locator('.ol-table td.godcell').count() === 1, 'the table is highlighted with one current cell');
ok((await page.locator('td.godcell').textContent()).trim() === 'c', 'Up from the line after enters the last row, first column');
await page.keyboard.press('ArrowRight');
ok((await page.locator('td.godcell').textContent()).trim() === 'd', 'Right moves to the next column');
await page.keyboard.press('ArrowUp');
ok((await page.locator('td.godcell').textContent()).trim() === 'b', 'Up moves to the row above, same column');
await page.keyboard.press('Enter');
await page.waitForTimeout(150);
ok((await page.locator('td.godcell').textContent()).trim() === '' && !(await visible('.sheet')) && (await buffer()).includes('| a | b |\n|   |   |\n|---+---|'), 'Return before a rule adds a row and goes to it, as org-table-next-row does');
for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
ok(await page.locator('.ol-table.godtable').count() === 0, 'Down from the last row leaves the table');

// Find stays in the Outline view and marks the match.
await page.keyboard.press('Escape');
await page.click('#btn-find');
await page.keyboard.type('body t');
await page.waitForTimeout(200);
ok(await visible('#outline') && await page.locator('#outline mark.find').count() === 1, 'Find stays in the Outline view and marks the match');
ok((await page.locator('#outline mark.find').textContent()) === 'body t', 'the marked words are the match');
await page.keyboard.press('Escape');
ok(await page.locator('#outline mark.find').count() === 0, 'the mark goes when the search ends');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
