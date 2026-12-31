// Show tabs in Appearance, the *Buffer List* as rows and as columns, the name in the mode line, the C-x b key of the god-mode pad and the tool row on narrow phones, in headless Chrome.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}buflist: ${m}`); if (!c) failed++; };
const errors = [];
const page = await (await browser.newContext({ viewport: { width: 390, height: 700 } })).newPage();
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text' })); });
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const top = () => page.locator('#layer .sheet').last();
const item = (t) => top().locator('.item', { hasText: t }).first();
const text = () => page.locator('#editor').inputValue();
const named = () => page.locator('.buffer-name').textContent();
const wait = () => page.waitForTimeout(250);
const run = async (name) => { await page.click('#btn-commands'); await page.keyboard.type(name); await page.keyboard.press('Enter'); await wait(); };
const row = (i) => page.locator('.brow').nth(i);

await page.fill('#editor', '* One\n');
for (const body of ['', '* Three\n']) { await page.click('#btn-files'); await item(/^New/).click(); await wait(); if (body) await page.fill('#editor', body); }

// --- the rows
await run('list-buffers');
ok(await page.locator('.brow').count() === 3 && await row(2).evaluate((e) => e.classList.contains('cur')), 'a row for each tab, on the one it was asked from');
ok(await page.locator('#modeline').textContent().then((t) => t.includes('(Buffer Menu)')), 'the mode line says Buffer Menu');
ok(!(await page.locator('#tools').isVisible()), 'the tool row is away while the rows show');
ok(await row(0).locator('.bmark').count() === 2 && await row(1).locator('.bmark').count() === 1, 's only where there is something to save');
const doIt = page.locator('.bbar button').first();
ok(await doIt.isDisabled(), 'Do it is dimmed with no marks');
await row(0).locator('.bmark').first().click(); await row(0).locator('.bmark').last().click();
ok(/^D S /.test((await text()).split('\n')[1]), `a row can have both marks (${(await text()).split('\n')[1]})`);
await row(0).locator('.bmark').first().click(); await row(0).locator('.bmark').last().click();
ok(await doIt.isDisabled(), 'a second tap takes a mark off');
await page.locator('#editor').focus();
await page.keyboard.press('n');
ok(await row(1).evaluate((e) => e.classList.contains('cur')), 'n moves the tinted row');
await page.keyboard.press('ArrowUp'); await wait();
ok(await row(0).evaluate((e) => e.classList.contains('cur')), 'so does an arrow');
await page.keyboard.press('n'); await page.keyboard.press('d');
ok(await row(1).locator('.bmark.on').count() === 1, 'd marks the row');
await doIt.click(); await wait();
ok(await page.locator('.brow').count() === 2 && await page.locator('.tab').count() === 3, 'Do it closes the marked tab');
await row(0).locator('.bopen').click(); await wait();
ok(await text() === '* One\n' && !(await page.locator('#buflist').isVisible()), 'a tap on a name opens it');

// --- the columns on a wide screen
await page.setViewportSize({ width: 900, height: 700 });
await run('list-buffers');
ok(!(await page.locator('#buflist').isVisible()) && await page.locator('#editor').isVisible(), 'a wide screen shows the columns');
const tap = async (line, col) => { const p = await page.evaluate(([l, c]) => { const e = document.getElementById('editor'); const r = e.getBoundingClientRect(); const s = getComputedStyle(e); const g = document.createElement('canvas').getContext('2d'); g.font = s.font; return { x: r.x + parseFloat(s.paddingLeft) + g.measureText(e.value.split('\n')[l].slice(0, c)).width + 3, y: r.y + parseFloat(s.paddingTop) + (l + 0.5) * parseFloat(s.lineHeight) }; }, [line, col]); await page.mouse.click(p.x, p.y); await wait(); };
await tap(1, 1);
ok(await named() === '*Buffer List*', 'a tap beside the name only moves the cursor');
await tap(1, 6);
ok(await text() === '* One\n', 'a tap on the name opens it');
await page.setViewportSize({ width: 390, height: 700 });

// --- the tabs
await page.click('#btn-menu'); await item('Settings').click(); await item('Appearance').click(); await item('Show tabs').click(); await wait();
ok(!(await page.locator('#tabs').isVisible()) && /Off/.test(await item('Show tabs').textContent()), 'Show tabs hides the tabs');
await top().locator('button.dismiss').click(); await wait();
await run('list-buffers');
await page.waitForTimeout(700);
await page.reload(); await page.waitForSelector('.buffer-name'); await page.waitForTimeout(600);
ok(!(await page.locator('#tabs').isVisible()), 'they stay hidden after a reload');
ok(await named() !== '*Buffer List*' && await page.locator('.tab').count() === 2, 'the list is not kept across a reload');

// --- the name in the mode line, and the pad
await page.click('.buffer-name'); await wait();
ok((await page.locator('body').innerText()).includes('Switch to buffer'), 'a tap on the name in the mode line asks for a buffer');
const line = () => page.evaluate(() => { const i = document.querySelector('#findbar .field > :is(input, textarea)'); const p = document.querySelector('#findbar .prompt'); const r = document.createRange(); r.selectNodeContents(p); const l = [...r.getClientRects()].at(-1); const a = i.getBoundingClientRect(); const x = parseFloat(i.style.textIndent); return { next: x === 0 && a.right - l.right < 24, same: x > 0 && a.left + x >= l.right && a.left + x < l.right + 12, height: document.querySelector('#findbar .field').offsetHeight, prompt: p.textContent, gray: i.placeholder, room: a.width - x }; });
for (const width of [320, 390]) {
  await page.setViewportSize({ width, height: 700 }); await wait();
  const l = await line();
  ok((l.same || l.next) && l.height <= 60 && l.gray === '' && /^Switch to buffer \(default .+\): $/.test(l.prompt), `${width}: the whole prompt shows with its default, and the answer goes on from there (${JSON.stringify(l)})`);
}
await page.setViewportSize({ width: 900, height: 700 }); await wait();
ok((await line()).same && /\(default /.test((await line()).prompt) && (await line()).gray === '', 'a wide screen shows the prompt as Emacs writes it');
await page.setViewportSize({ width: 390, height: 700 });
await page.keyboard.press('Escape'); await wait();
for (const view of ['Emacs', 'Document']) {
  await page.click('#btn-view'); await top().getByRole('button', { name: new RegExp(`^${view}`) }).click(); await wait();
  await page.click('#godbtn'); await wait();
  await page.locator('#godpad').getByRole('button', { name: 'Switch buffer (C-x b)' }).click(); await wait();
  ok((await page.locator('body').innerText()).includes('Switch to buffer'), `${view}: C-x b on the pad asks for a buffer`);
  await page.keyboard.press('Escape'); await wait();
  if (await page.locator('#godpad').isVisible()) { await page.click('#godbtn'); await wait(); }
}

// --- the tool row
await page.click('#btn-view'); await top().getByRole('button', { name: /^Emacs/ }).click(); await wait();
for (const width of [320, 340, 360, 375, 390]) {
  await page.setViewportSize({ width, height: 700 }); await wait();
  const b = await page.evaluate(() => [...document.querySelectorAll('#tools button')].map((x) => { const r = x.getBoundingClientRect(); return { x: r.x, right: r.right, over: x.scrollWidth > x.clientWidth + 1 }; }));
  ok(b.length === 8 && b.at(-1).right <= width - 9 && b.every((x, i) => !x.over && (!i || x.x > b[i - 1].right)), `${width}: the whole tool row fits`);
}
ok(!errors.length, `no error in the page ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
