// 0.17.37 in headless Chrome: god-mode shows where you are (the cursor line in Text, the current heading in Outline, moved by C-n and C-p), narrowing in the Outline view, and no pinch-zoom.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}godhead: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click(); await btn('Dismiss').click();
const set = (text, offset) => page.evaluate(([t, o]) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(o, o); }, [text, offset]);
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
await set('* One\nbody one\n* Two\nbody two\n** Child\n* Three\n', 8);

// Outline view
await page.evaluate(() => document.getElementById('btn-view').click());
const view = page.locator('.sheet').getByRole('button', { name: /Outline/ });
if (await view.count()) await view.first().click();
await page.click('#godbtn');
ok(await page.locator('.ol-head.godcur').count() === 1, 'one heading is the current one in the Outline view');
await page.keyboard.press('n');
ok((await page.locator('.ol-head.godcur .title').textContent()).trim() === 'Two', 'C-n moves to the next heading');
await page.keyboard.press('c'); await page.keyboard.press('t');
await page.waitForTimeout(150);
ok(!(await visible('.sheet')), 'a heading command acts on the current heading without asking which');
ok(/TODO/.test(await page.locator('.ol-head.godcur').textContent()), 'c t changed the current heading');
await page.keyboard.press('p');
ok((await page.locator('.ol-head.godcur .title').textContent()).trim() === 'One', 'C-p moves back');

// Narrowing in the Outline view: x n s narrows to the current heading, x n w widens.
await page.keyboard.press('n');
await page.keyboard.press('x'); await page.keyboard.press('n'); await page.keyboard.press('s');
await page.waitForTimeout(150);
ok(await page.locator('.ol-head').count() === 2 && !/One|Three/.test(await page.locator('#outline').textContent()), 'x n s narrows the Outline view to the current subtree');
ok(/Narrow/.test(await page.locator('#modeline').textContent().catch(() => '') || await page.evaluate(() => document.body.textContent)), 'the mode line says Narrow');
await page.keyboard.press('x'); await page.keyboard.press('n'); await page.keyboard.press('w');
await page.waitForTimeout(150);
ok(await page.locator('.ol-head').count() === 4, 'x n w shows every heading again');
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
