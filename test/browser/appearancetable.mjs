// Appearance in headless Chrome: headings follow the font size, the size goes down to 6, and tables have their own font size and row spacing, each card with a live sample.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}appearancetable: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 }, colorScheme: 'light' })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (name) => sheet.getByRole('button', { name, exact: true });
const px = (sel) => page.evaluate((s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize), sel);
await page.fill('#editor', '* TODO Plan the review :work:\nbody\n| a | b |\n| c | d |\n');
await page.click('#btn-view'); await btn('Document').click();
ok((await px('#outline .ol-head .title')) === 16, 'a heading is 16px at the default text size');
await page.click('#btn-menu'); await btn('Settings').click(); await sheet.getByRole('button', { name: /Appearance/ }).click();
ok((await sheet.textContent()).includes('6 to 32.'), 'the Font size hint says 6 to 32');
for (let i = 0; i < 10; i++) await btn('Font size smaller').click();
ok((await px('#outline .ol-head .title')) === 6 && (await px('#editor')) === 6, 'the size goes down to 6 and a heading follows it');
await btn('Font size smaller').click();
ok((await px('#outline .ol-head .title')) === 6, 'it stops at 6');
for (let i = 0; i < 10; i++) await btn('Font size larger').click();
ok((await px('#outline .ol-head .title')) === 16 && (await px('#outline .ol-head .st')) > 10 && (await px('#outline .ol-head .st')) < 11, 'a heading and its keyword chip follow the size up again');
ok((await sheet.locator('.sample').count()) === 5, 'the five cards each have a sample');
ok((await sheet.locator('.sample .ol-head .title').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))) === 16, 'the Font size sample is drawn at the text size');
// Table font size
await btn('Table font size larger').scrollIntoViewIfNeeded();
ok((await sheet.locator('.cap', { hasText: 'Table font size' }).locator('xpath=..').locator('.stepper > span').textContent()) === 'Auto', 'Table font size starts on Auto');
ok((await px('#outline .ol-table table')) === 15, 'Auto is one pixel under the text size');
await btn('Table font size larger').click();
ok((await px('#outline .ol-table table')) === 16, 'the first tap on + starts from the Auto size and adds one');
ok((await sheet.locator('.cap', { hasText: 'Table font size' }).locator('xpath=..').locator('.sample .ol-table table').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))) === 16, 'the sample table shows the new size');
await btn('Table font size smaller').click(); await btn('Table font size smaller').click(); await btn('Table font size smaller').click();
ok((await px('#outline .ol-table table')) === 13, 'a table keeps its own size once set');
await btn('Font size smaller').click();
ok((await px('#outline .ol-table table')) === 13, 'and no longer follows the text size');
// Row spacing
const cell = () => page.locator('#outline .ol-table .cell').first().evaluate((e) => e.getBoundingClientRect().height);
const c0 = await cell();
await btn('Table row spacing larger').click(); await btn('Table row spacing larger').click();
const c2 = await cell();
ok(Math.abs(c2 - c0 - 4) < 0.6, `two steps of row spacing add 4px to a row (${c0} to ${c2})`);
ok(await sheet.locator('.cap', { hasText: 'Table row spacing' }).locator('xpath=..').locator('.stepper > span').textContent() === '2px', 'the card shows 2px');
const s0 = await sheet.locator('.cap', { hasText: 'Table row spacing' }).locator('xpath=..').locator('.sample .cell').first().evaluate((e) => e.getBoundingClientRect().height);
ok(Math.abs(s0 - c2) < 0.6, 'the spacing sample row is as tall as a real row');
for (let i = 0; i < 20; i++) await btn('Table row spacing larger').click();
ok((await sheet.locator('.cap', { hasText: 'Table row spacing' }).locator('xpath=..').locator('.stepper > span').textContent()) === '16px', 'the spacing stops at 16px');
// Columns fit their data, wrapped or not
const tw = () => page.evaluate(() => { const t = document.querySelector('#outline .ol-table table'); return [t.getBoundingClientRect().width, document.querySelector('#outline .ol-table').clientWidth]; });
for (const wrap of ['', 't']) {
  await page.evaluate((v) => { const s = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); s['org-table-widget-wrap-columns'] = v; localStorage.setItem('serita.settings', JSON.stringify(s)); }, wrap);
  await page.reload(); await page.waitForSelector('.tab.current');
  const [w, c] = await tw();
  ok(w < c * 0.5, `a short table is only as wide as its data with wrap ${wrap ? 'on' : 'off'} (${Math.round(w)} of ${c} px)`);
}
ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join('; ') : ''}`);
await close();
process.exit(failed ? 1 : 0);
