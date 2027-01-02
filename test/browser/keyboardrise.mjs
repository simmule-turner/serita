// A sheet with the cursor in its field opens above the phone's keyboard at once and does not jump when the keyboard has come, and its text box is whole: in the way of an iPhone, where only the
// visual viewport gets smaller, and in that of Android, where the window does. The size of the keyboard is known from the time before.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}keyboardrise: ${m}`); if (!c) failed++; };
const FULL = 791; const LEFT = 407; // an iPhone 15 under its status bar, without and with the keyboard
for (const phone of ['iPhone', 'Android']) {
  const ios = phone === 'iPhone';
  const page = await (await browser.newContext({ viewport: { width: 393, height: FULL }, hasTouch: true, isMobile: true })).newPage(); page.setDefaultTimeout(4000);
  await page.addInitScript((i) => {
    if (i) { const vv = Object.assign(new EventTarget(), { height: 791, width: 393, offsetTop: 0, offsetLeft: 0, scale: 1 }); Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true }); window.__vv = (h) => { vv.height = h; vv.dispatchEvent(new Event('resize')); }; }
    if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text' }));
    window.seen = []; const look = () => { const s = [...document.querySelectorAll('#layer .sheet')].pop(); if (s?.querySelector('textarea')) { const t = Math.round(s.getBoundingClientRect().top); if (window.seen.at(-1) !== t) window.seen.push(t); } requestAnimationFrame(look); }; requestAnimationFrame(look);
  }, ios);
  await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
  await page.fill('#editor', '* Inbox\nSome text\n- item\n'); await page.evaluate(() => document.activeElement.blur());
  const top = page.locator('#layer .sheet').last();
  await page.click('#btn-view'); await top.getByRole('button', { name: /^Document/ }).click(); await page.waitForTimeout(150);
  const room = async (h) => { if (ios) await page.evaluate((v) => window.__vv(v), h); else await page.setViewportSize({ width: 393, height: h }); await page.waitForTimeout(40); };
  const keyboard = async () => { await page.waitForTimeout(150); for (const h of [700, 560, 430, LEFT]) await room(h); };
  const shut = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(40); await page.keyboard.press('Escape'); await page.evaluate(() => document.activeElement.blur()); await room(FULL); await page.waitForTimeout(60); };
  const edit = async (what) => { await page.locator('.ol-head .title').first().tap(); await page.waitForTimeout(80); await page.evaluate(() => { window.seen = []; }); await top.locator('.keypad button').filter({ hasText: what }).first().tap(); };
  const whole = () => top.evaluate((s) => { const t = s.querySelector('textarea').getBoundingClientRect(); const b = s.querySelector('.body').getBoundingClientRect(); const r = s.querySelector('.row').getBoundingClientRect(); return t.bottom <= b.bottom + 1 && t.top >= b.top - 1 && t.height >= 72 && r.bottom <= 407 && s.getBoundingClientRect().top >= 0; });
  await edit(/title$/); await keyboard(); await page.waitForTimeout(700);
  ok(await whole(), `${phone}: the box of a title is whole above the keyboard`);
  await shut();
  for (const what of [/title$/, /entry$/]) {
    const name = String(what).slice(1, -2);
    await edit(what); await keyboard(); await page.waitForTimeout(500);
    const seen = await page.evaluate(() => window.seen);
    ok(seen.length === 1, `${phone}: edit ${name} opens in its place and stays (${seen.join(', ')})`);
    ok(await whole(), `${phone}: the box of edit ${name} is whole`);
    await shut();
  }
  // the room is given, taken back and given again, as iOS 26.5 does at times
  await edit(/title$/); await page.waitForTimeout(150); await room(LEFT); await page.waitForTimeout(120); await room(FULL); await page.waitForTimeout(450); await room(LEFT); await page.waitForTimeout(500);
  ok((await page.evaluate(() => window.seen)).length === 1, `${phone}: a keyboard that wavers does not move the sheet (${await page.evaluate(() => window.seen.join(', '))})`);
  await shut();
  // and once more after it had settled; here the box of an entry, as on the phone that showed it
  await edit(/entry$/); await page.waitForTimeout(100); await room(LEFT); await page.waitForTimeout(380); await room(FULL); await page.waitForTimeout(230); await room(LEFT); await page.waitForTimeout(600);
  ok((await page.evaluate(() => window.seen)).length === 1, `${phone}: nor one that wavers after it has settled (${await page.evaluate(() => window.seen.join(', '))})`);
  await shut();
  // a lower keyboard for a moment, as on iOS 27.2; one that stays lower gets its room in the end
  await edit(/entry$/); await page.waitForTimeout(100); await room(LEFT); await page.waitForTimeout(340); await room(LEFT + 22); await page.waitForTimeout(150); await room(LEFT); await page.waitForTimeout(700);
  ok((await page.evaluate(() => window.seen)).length === 1, `${phone}: nor one that is lower for a moment (${await page.evaluate(() => window.seen.join(', '))})`);
  await shut();
  await edit(/entry$/); await page.waitForTimeout(100); await room(LEFT + 22); await page.waitForTimeout(1400);
  ok(await page.evaluate((h) => Math.abs(document.body.getBoundingClientRect().height - h) < 2, LEFT + 22), `${phone}: a keyboard lower than the one before leaves no gap`);
  await shut(); await edit(/entry$/); await keyboard(); await page.waitForTimeout(700);
  // put away while the cursor stays in the field: the whole screen is used again
  await page.waitForTimeout(400); await room(FULL); await page.waitForTimeout(100);
  ok(await page.evaluate(() => document.body.getBoundingClientRect().height > 700), `${phone}: a keyboard that is put away gives its room back at once`);
  await shut();
  // a keyboard of its own: nothing comes up, and the sheet takes the bottom
  await edit(/title$/); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => document.body.getBoundingClientRect().height > 700 && !document.documentElement.classList.contains('keyboard')), `${phone}: when no keyboard comes the whole screen is used again`);
  await shut();
  await page.context().close();
}
await browser.close(); await close();
process.exit(failed ? 1 : 0);
