// The tool row's narrow and widen button: Text view (the cursor's subtree), Outline view (the marked row's heading, else a list of headings).
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage(); page.on('pageerror', (e) => console.log('FAIL: page error', e.message));
const ok = (c, m) => console.log(c ? `ok: ${m}` : `FAIL: ${m}`);
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.emacsKeys': 'true', 'view.toolRowOutline': 'true' }))); await page.reload(); await page.waitForSelector('.tab.current');
await page.click('#btn-files'); await page.getByRole('button', { name: 'Sample documents', exact: true }).click();
await page.locator('.item', { hasText: 'project.org' }).first().click(); await page.waitForTimeout(500);
const btn = (name) => page.locator(`#tools button[aria-label="${name}"]`);
const tools = () => page.evaluate(() => [...document.querySelectorAll('#tools .tool')].map((b) => (b.querySelector('svg[aria-hidden]') ? b.title : b.textContent)));
ok((await tools()).at(-1) === 'Narrow', `Text view: the row ends with the narrow button (${await tools()})`);
ok(await page.evaluate(() => [...document.querySelectorAll('#tools .tool')].every((b) => Math.round(b.getBoundingClientRect().height) === 38 && b.getBoundingClientRect().right <= 384)), 'the new button keeps the row as high as before and inside the screen');
const total = await page.evaluate(() => document.getElementById('editor').value.split('\n').length);
await page.evaluate(() => { const e = document.getElementById('editor'); const at = e.value.indexOf('** TODO Sketch') + 4; e.focus(); e.setSelectionRange(at, at); document.dispatchEvent(new Event('selectionchange')); });
if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-1.png`, clip: { x: 0, y: 60, width: 390, height: 130 } });
await btn('Narrow').click(); await page.waitForTimeout(300);
if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-2.png`, clip: { x: 0, y: 60, width: 390, height: 130 } });
const after = await page.evaluate(() => document.getElementById('editor').value);
ok(after.startsWith('** TODO Sketch the layout') || after.includes('TODO Sketch the layout'), 'Text view: narrowed to the subtree the cursor was in');
ok(after.split('\n').length < total, `Text view: fewer lines show (${after.split('\n').length} of ${total})`);
ok((await tools()).at(-1) === 'Widen' && (await btn('Widen').getAttribute('aria-pressed')) === 'true', 'the button now says widen and is lit');
await btn('Widen').click(); await page.waitForTimeout(300);
ok((await page.evaluate(() => document.getElementById('editor').value.split('\n').length)) === total, 'Widen shows the whole buffer again');
ok((await tools()).at(-1) === 'Narrow', 'and the button is back to narrow');

// ---- Outline view
await page.evaluate(() => document.getElementById('btn-view').click());
await page.locator('.sheet').getByRole('button', { name: /Outline/ }).first().click(); await page.waitForTimeout(300);
ok((await tools()).at(-1) === 'Narrow', `Outline view: the row ends with the narrow button (${await tools()})`);
const heads = () => page.locator('.ol-head').count();
const h0 = await heads();
// no mark: the list of headings
await btn('Narrow').click(); await page.waitForTimeout(250);
ok((await page.evaluate(() => document.querySelector('.sheet h2')?.textContent)) === 'Which heading?', 'without a mark the headings are listed');
await page.locator('.sheet .item', { hasText: 'Sketch the layout' }).click(); await page.waitForTimeout(300);
ok((await heads()) < h0 && (await page.locator('.ol-head').first().textContent()).includes('Sketch the layout'), 'the chosen heading is narrowed to');
ok((await page.evaluate(() => document.getElementById('message').textContent)).startsWith('Narrowed to'), 'it says what it narrowed to');
await btn('Widen').click(); await page.waitForTimeout(300);
ok((await heads()) === h0, 'Widen shows every heading again');
// a mark: no list
const r = await page.locator('.ol-head').nth(4).boundingBox();
const title = await page.locator('.ol-head').nth(4).locator('.title').textContent();
await page.mouse.move(r.x + 60, r.y + r.height / 2); await page.mouse.down(); await page.mouse.move(r.x + 160, r.y + r.height / 2, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(250);
await btn('Narrow').click(); await page.waitForTimeout(300);
ok(!(await page.evaluate(() => document.querySelector('.sheet h2')?.textContent === 'Which heading?')) && (await page.locator('.ol-head').first().locator('.title').textContent()) === title, `with a mark it narrows to the marked heading (${title}) without asking`);
await close();
