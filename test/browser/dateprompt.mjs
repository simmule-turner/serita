// The date prompt of the Emacs view: the month over it, the keys that move it, the date it shows, a tap on a day, and the field that grows with its text.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}dateprompt: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 780 }, hasTouch: true, timezoneId: 'America/New_York' })).newPage();
page.setDefaultTimeout(6000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.clock.setFixedTime(new Date('2026-12-31T17:00:00Z'));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const DOC = '* TODO Task\nSCHEDULED: <2027-01-31 Sun>\n';
const wait = (ms = 90) => page.waitForTimeout(ms);
const key = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await wait(); } };
const field = page.locator('#findbar textarea');
const text = () => page.evaluate(() => document.getElementById('editor').value);
const shows = () => page.locator('.presult').innerText();
const day = () => page.locator('.pcal .day.on').getAttribute('aria-label');
const ask = async (doc = DOC, command = 'org-schedule') => {
  if (await page.locator('#findbar').isVisible()) await key('Escape');
  await page.fill('#editor', doc); await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(3, 3); });
  await key('Alt+x'); await page.keyboard.type(command); await key('Enter');
};
/** Where the cursor of the empty or filled field stands, against the prompt. */
const place = () => page.evaluate(() => {
  const i = document.querySelector('#findbar textarea'); const p = document.querySelector('#findbar .prompt'); const r = document.createRange(); r.selectNodeContents(p); const lines = [...r.getClientRects()]; const l = lines.at(-1);
  const top = (e) => Math.round(e.getBoundingClientRect().top); const field = document.querySelector('#findbar .field');
  return { level: [...document.querySelectorAll('#findbar > button')].every((b) => top(b) === top(field)), wraps: [...document.querySelectorAll('#findbar .wraps span')].map((e) => e.textContent + Math.round(e.getBoundingClientRect().top - document.querySelector('#findbar .field').getBoundingClientRect().top)).join(), in: [...document.querySelectorAll('#findbar .wraps span')].every((e) => e.getBoundingClientRect().right <= document.querySelector('#findbar .field').getBoundingClientRect().right - 2), gap: Math.round(i.getBoundingClientRect().left + parseFloat(i.style.textIndent) - l.right), pad: parseFloat(i.style.paddingTop), lines: lines.length, box: document.querySelector('#findbar .field').offsetHeight };
});

await ask();
{ const p = await place(); ok(p.lines === 1 && p.pad === 0 && p.wraps === '' && p.gap >= 0 && p.gap <= 10 && p.box === 36, `one line, with the cursor right after the prompt ${JSON.stringify(p)}`); }
ok((await day()) === '31 January 2027' && (await shows()) === '=> <2027-01-31 Sun>', `the month and the date show: ${await day()}, ${await shows()}`);
await key('Shift+ArrowRight'); ok((await day()) === '1 February 2027' && (await shows()) === '=> <2027-02-01 Mon>', 'S-right goes a day on, over the end of the month');
await key('Shift+ArrowDown', 'Shift+ArrowUp', 'Shift+ArrowLeft'); ok((await shows()) === '=> <2027-01-31 Sun>', 'S-down, S-up and S-left');
await key('Alt+Shift+ArrowRight'); ok((await shows()) === '=> <2027-02-28 Sun>', 'M-S-right goes a month on');
await key('>'); ok((await shows()) === '=> <2027-03-01 Mon>' && (await field.inputValue()) === '', '> scrolls, and is not typed'); await key('<', 'Alt+v'); ok((await shows()) === '=> <2026-11-01 Sun>', `< and M-v: ${await shows()}`);
await key('Control+.'); ok((await shows()) === '=> <2026-12-31 Thu>', 'C-. is today');
await key('Shift+ArrowRight'); await page.keyboard.type('10:30-11:00'); ok((await shows()) === '=> <2027-01-01 Fri 10:30-11:00>', `a time goes with the chosen day: ${await shows()}`);
{ const p = await place(); ok(p.lines === 1 && p.pad === 0 && p.box === 58 && p.level && /^\\\d+$/.test(p.wraps) && p.in, `text past the edge goes on in a second line, with a \\ at the end of the first, and the prompt and the buttons stay on the first line ${JSON.stringify(p)}`); }
await key('Enter'); ok((await text()) === '* TODO Task\nSCHEDULED: <2027-01-01 Fri 10:30-11:00>\n', `RET takes it ${JSON.stringify(await text())}`);
await ask(); await page.keyboard.type('fri'); ok((await shows()) === '=> <2027-01-01 Fri>', 'a weekday shows its date'); await page.locator('.pcal').getByRole('button', { name: 'Month after' }).tap(); await wait();
for (let i = 0; i < 3; i++) await key('Backspace');
await page.locator('.pcal').getByRole('button', { name: '14 February 2027' }).tap(); await wait(200);
ok((await text()) === '* TODO Task\nSCHEDULED: <2027-02-14 Sun>\n', 'a tap on a day takes it');
await ask(); await key('Shift+ArrowRight', 'Control+g'); ok((await text()) === DOC && await page.locator('.dateask').count() === 0, 'C-g leaves the date as it was');
await ask(); await key('!'); await wait(200); ok(/No diary entries for Sunday/.test(await page.locator('#message').innerText()), `! shows the diary: ${await page.locator('#message').innerText()}`); await key('Escape');

// the room
await page.setViewportSize({ width: 393, height: 460 }); await ask(); ok(await page.locator('.pcal').isHidden() && await page.locator('.presult').isVisible(), 'with an on-screen keyboard open there is no room for the month: the date stays'); await key('Shift+ArrowRight'); ok((await shows()) === '=> <2027-02-01 Mon>', 'and the keys still move it');
await page.setViewportSize({ width: 393, height: 780 }); await wait(); ok(await page.locator('.pcal').isVisible(), 'the month is back when there is room');
await key('Control+a'); await page.keyboard.type('word '.repeat(80)); { const v = await page.evaluate(() => { const f = document.querySelector('#findbar .field'); return { top: f.scrollTop, end: f.scrollTop + f.clientHeight >= f.scrollHeight - 1 }; }); ok(v.top > 0 && v.end, 'a long answer shows its end, and the prompt scrolls away'); const p = () => page.evaluate(() => document.querySelector('#findbar textarea').selectionStart); const from = await p(); await key('ArrowUp'); const up = await p(); ok(up < from && up > from - 60 && (await field.inputValue()).length === 400, `the up arrow goes up a line of the answer (${from} to ${up})`); await key('ArrowDown'); ok((await p()) === from, 'and down again'); await key('Control+p'); ok((await p()) === up, 'C-p as well'); await key('Control+a'); await page.waitForTimeout(100); ok(await page.evaluate(() => document.querySelector('#findbar .field').scrollTop === 0), 'C-a brings the prompt back'); await key('Control+e'); } { const p = await place(); ok(p.box <= 780 / 4 + 1 && p.box > 100, `a long answer grows to a quarter of the screen, then scrolls (${p.box}px)`); } await key('Escape');

// the settings
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); localStorage.setItem('serita.settings', JSON.stringify({ ...s, 'org-read-date-popup-calendar': 'nil', 'org-read-date-display-live': 'nil' })); });
await page.reload(); await page.waitForSelector('.tab.current'); await ask();
ok(await page.locator('.dateask').count() === 0, 'both can be off'); await key('Shift+ArrowRight', 'Enter'); ok((await text()) === DOC, 'and then the keys do not move a date');
await close();
process.exit(failed ? 1 : 0);
