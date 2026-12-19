// In the Outline view, heading commands that were not on the list of heading commands (set timer, toggle comment, reset checkboxes, insert property drawer) act on the heading that is current in god-mode, not on the text cursor.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}godheadings: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click(); await btn('Dismiss').click();
// god-mode types the C-c keys: c is C-c, x is C-x, u is C-u
const set = (text, from, to = from) => page.evaluate(([t, a, b]) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(a, b); }, [text, from, to]);
const value = () => page.evaluate(() => document.getElementById('editor').value);
const echo = () => page.evaluate(() => document.getElementById('message')?.textContent ?? '');
const bar = () => page.locator('#godpad').isVisible();
const god = async (...ks) => { await page.locator('#editor').focus(); if (!(await bar())) { await page.keyboard.press('Escape'); await page.locator('#godpad').waitFor({ timeout: 2000 }); } for (const k of ks) await page.keyboard.press(k); };

const timerText = () => page.evaluate(() => document.querySelector('#modeline .timer-string')?.textContent ?? '');
await set('* One\n* Two\n:PROPERTIES:\n:Effort: 0:05\n:END:\n* Three\n', 40);
await page.click('#btn-view'); await page.getByRole('button', { name: 'Outline', exact: true }).click(); await page.waitForSelector('.ol-head');
await page.click('#godbtn');
ok(await page.locator('.ol-head.godcur').count() === 1, 'a heading is current');
await page.keyboard.press('n');
ok((await page.locator('.ol-head.godcur .title').textContent()).trim() === 'Two', 'C-n reaches Two, while the text cursor is under Three');
await page.keyboard.press('c'); await page.keyboard.press('x'); await page.keyboard.press(';');
await page.waitForTimeout(250);
ok(!(await page.locator('.sheet').count()), 'no question is asked: Two has an Effort');
ok(/^<0:0[45]:\d\d>$/.test(await timerText()), `the timer counts down from the Effort of the current heading (${await timerText()})`);
await page.evaluate(() => document.querySelector('#modeline .timer-string')?.click());
await page.waitForTimeout(150);

await page.keyboard.press('c'); await page.keyboard.press(';');
await page.waitForTimeout(250);
const heads = (await value()).split('\n').filter((l) => /^\*/.test(l));
ok(heads.some((l) => /^\* COMMENT Two/.test(l)) && !heads.some((l) => /COMMENT Three/.test(l)), `C-c ; comments the current heading and not the one at the text cursor (${heads.join(' | ')})`);

ok(errors.length === 0, `no page errors ${errors.join(' ')}`);
await close();
process.exit(failed ? 1 : 0);
