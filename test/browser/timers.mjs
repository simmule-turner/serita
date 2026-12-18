// The relative timer's list and region commands in headless Chrome (conformance 0.1.200 and 0.1.202): C-c C-x - makes a timer item, and C-u C-u C-c C-x . moves every timer in the region.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}timers: ${m}`); if (!c) failed++; };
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
const godOff = async () => { if (await bar()) { await page.locator('#editor').focus(); await page.keyboard.press('Escape'); } };
const answer = async (text) => { await page.keyboard.type(text); await page.keyboard.press('Enter'); };

let t = '* A\n- 0:00:05 :: first\n';
await set(t, t.length - 1);
await god('c', 'x', '-');
let v = await value();
ok(/^\* A\n- 0:00:05 :: first\n- 0:00:0\d :: \n$/.test(v), `C-c C-x - at the end of a timer item adds the next item (${JSON.stringify(v)})`);
ok(/Timer start time set to/.test(await echo()), 'the first use starts the timer and says so');

t = '* A\n- plain\n';
await set(t, t.length - 1);
await god('c', 'x', '-');
ok((await value()) === t && /not a timer list/.test(await echo()), 'on an item that is not a timer item it says so and changes nothing');

t = '* A\nbody\n';
await set(t, 6);
await god('c', 'x', '-');
ok(/^\* A\n- 0:00:\d\d :: body\n$/.test(await value()), 'on a line of text the item is written before the text');

t = '* A\n- 0:01:00 :: one\n- 0:00:30 :: two\n';
await set(t, 0, t.length);
await god('u', 'u', 'c', 'x', '.');
await answer('0:00:30'); await godOff();
ok((await value()) === '* A\n- 0:01:30 :: one\n- 0:01:00 :: two\n', `C-u C-u C-c C-x . moves every timer in the region (${JSON.stringify(await value())})`);

await set(t, 0, t.length);
await god('u', 'u', 'c', 'x', '.');
await answer('-0:00:45'); await godOff();
ok((await value()) === '* A\n- 0:00:15 :: one\n- -0:00:15 :: two\n', 'a minus takes time off, and a result below zero shows a minus');

await set(t, 0, t.length);
await god('u', 'u', 'c', 'x', '.');
await answer(''); await godOff();
ok((await value()) === '* A\n- 0:00:00 :: one\n- -0:00:30 :: two\n', `an empty answer makes the first timer zero (${JSON.stringify(await value())})`);

await set(t, 5, 5);
await god('u', 'u', 'c', 'x', '.');
ok(/no region/.test(await echo()), 'without a region it says the mark is not set');
// The countdown (C-c C-x ;): an Effort property sets it with no question, the mode line shows <H:MM:SS>, a tap stops it.
const timerText = () => page.evaluate(() => document.querySelector('#modeline .timer-string')?.textContent ?? '');
await god('c', 'x', '_'); // the relative timer of the checks above
t = '* A\n:PROPERTIES:\n:Effort: 0:01\n:END:\nbody\n';
await set(t, 3);
await god('c', 'x', ';');
await page.waitForFunction(() => document.querySelector('#modeline .timer-string'), null, { timeout: 2000 });
ok(/^<0:00:(59|60)>$|^<0:01:00>$/.test(await timerText()), `C-c C-x ; on a heading with an Effort counts down from it (${await timerText()})`);
ok(await page.evaluate(() => getComputedStyle(document.getElementById('modeline')).overflowX === 'auto'), 'a long mode line scrolls sideways');
await god('c', 'x', ',');
ok(/Timer paused at 0:00:5\d|Timer paused at 0:01:00/.test(await echo()), 'C-c C-x , pauses it');
await god('c', 'x', ',');
await god('c', 'x', ';');
ok(/Replace current timer\?/.test(await page.evaluate(() => document.body.innerText)), 'setting another asks before replacing it');
await page.getByRole('button', { name: 'No', exact: true }).click();
ok(/No timer set/.test(await echo()), 'declining keeps the first timer');
await page.locator('#modeline .timer-string').click();
ok(/Timer stopped/.test(await echo()) && (await timerText()) === '', 'a tap on the time in the mode line stops it');

t = '* A\nbody\n';
await set(t, 3);
await god('c', 'x', ';');
await answer('0:00:01'); await godOff();
await page.waitForFunction(() => document.querySelector('#modeline .timer-string'), null, { timeout: 2000 });
ok(/^<0:00:0[01]>$/.test(await timerText()) || (await timerText()) === '', `the prompt takes h:mm:ss (${await timerText()})`);
await page.waitForFunction(() => /A: time out/.test(document.getElementById('message').textContent), null, { timeout: 4000 });
ok((await timerText()) === '', 'when it runs out the mode line clears and the heading says time out');

await set(t, 3);
await god('c', 'x', '0');
ok(/<0:00:0\d>/.test(await timerText()), 'the relative timer shows in the mode line too');
await god('c', 'x', ';');
ok(/Relative timer is running\.  Stop first/.test(await echo()), 'a countdown will not start while the relative timer runs');
await god('c', 'x', '_');
ok(/Timer stopped/.test(await echo()), 'C-c C-x _ stops the relative timer');
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
if (failed) process.exit(1);
