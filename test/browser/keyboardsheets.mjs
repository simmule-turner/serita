// With the on-screen keyboard open every sheet stays in the part of the screen that is left: its bottom buttons are whole and can be tapped.
// Both ways a phone does it: Android makes the window smaller, and iOS leaves the window as it is and makes only the visual viewport smaller, at times slid down.
// Every button of the heading, item and table panels and of the toolbar's sheets is pressed, and the sheet it opens is checked.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const check = (what, got, want) => { const good = JSON.stringify(got) === JSON.stringify(want); if (!good) failed++; console.log(`${good ? 'ok    ' : 'FAIL  '}keyboardsheets: ${what}${good ? '' : ` ${JSON.stringify(got)} for ${JSON.stringify(want)}`}`); };
const DOC = '* Trip :home:\nSome text\n- one\n- two\n\n| City | Cost |\n|------+------|\n| Rome |  420 |\n* Work\n';
const FULL = 760;
const errors = [];
async function open(ios) {
  const page = await (await browser.newContext({ viewport: { width: 393, height: FULL }, hasTouch: true, isMobile: true })).newPage();
  page.setDefaultTimeout(3000);
  page.on('pageerror', (e) => errors.push(`${page.at ?? ''}: ${e.stack.split('\n').slice(0, 4).join(' ')}`));
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  page.on('popup', (p) => p.close().catch(() => {}));
  // the strip of the navigation bar or the home indicator, and the status bar
  await (await page.context().newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 40, bottom: 51, bottomMax: 51 } });
  // a stand-in for the visual viewport of iOS
  if (ios) await page.addInitScript(() => { const vv = Object.assign(new EventTarget(), { height: 760, width: 393, offsetTop: 0, offsetLeft: 0, scale: 1 }); Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true }); window.__vv = (h, top) => { vv.height = h; vv.offsetTop = top; vv.dispatchEvent(new Event('resize')); }; });
  await page.goto(`${base}/`);
  await page.waitForSelector('.tab.current');
  await page.fill('#editor', DOC);
  await page.evaluate(() => document.activeElement.blur());
  await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name: /^Document/ }).click();
  await page.waitForTimeout(100);
  page.room = async (h, top = 0) => { if (ios) await page.evaluate(([v, t]) => window.__vv(v, t), [h, top]); else await page.setViewportSize({ width: 393, height: h }); await page.waitForTimeout(60); };
  return page;
}
/** What is wrong with the top sheet when `height` pixels from `top` on are left, or null. */
const wrong = (page, height, top = 0) => page.evaluate(([v, t]) => {
  const s = [...document.querySelectorAll('#layer .sheet')].pop();
  if (!s) return null;
  const name = s.getAttribute('aria-label'); const r = s.getBoundingClientRect();
  if (r.top < t - 1 || r.bottom > t + v + 1) return `${name}: the sheet is at ${Math.round(r.top)}-${Math.round(r.bottom)} of ${t}-${t + v}`;
  const last = s.lastElementChild;
  const foot = last?.matches('.row, .abar') ? [...last.querySelectorAll('button')].filter((b) => b.getClientRects().length) : [];
  for (const b of foot) {
    const q = b.getBoundingClientRect(); const strip = b.parentElement.getBoundingClientRect();
    if (q.right > strip.right + 1 || q.left < strip.left - 1) continue; // further on in a strip that scrolls sideways
    const x = (q.left + q.right) / 2;
    for (const y of [q.top + 3, (q.top + q.bottom) / 2, q.bottom - 3]) if (!b.contains(document.elementFromPoint(x, y)) && !b.disabled) return `${name}: ${b.textContent} at ${Math.round(q.top)}-${Math.round(q.bottom)} is covered`;
  }
  if (foot.length && s.scrollHeight <= s.clientHeight + 1) { // all of it fits: the buttons cover nothing of it, and stand as far from the bottom as in any sheet
    const q = last.getBoundingClientRect(); const before = last.previousElementSibling?.getBoundingClientRect();
    if (before && before.bottom > q.top + 1) return `${name}: the buttons cover the last ${Math.round(before.bottom - q.top)} pixels above them`;
  }
  for (const b of s.querySelectorAll('.keypad .keys button')) for (const k of b.children) if (b.getClientRects().length && k.scrollWidth <= b.clientWidth && (k.getBoundingClientRect().left < b.getBoundingClientRect().left - 1 || k.getBoundingClientRect().right > b.getBoundingClientRect().right + 1)) return `${name}: the text of ${b.textContent} is cut`;
  return null;
}, [height, top]);
const shut = async (page) => { for (let i = 0; i < 6 && await page.locator('#layer .sheet, #findbar:not([hidden]), #editbar:not([hidden])').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(30); for (const n of ['✕', 'Cancel']) { const b = page.locator('#findbar, #editbar').getByRole('button', { name: n, exact: true }); if (await b.count() && await b.first().isVisible()) await b.first().click().catch(() => {}); } } };
const WAYS = {
  'the heading': (page) => page.locator('.ol-head .title').first().tap(),
  'a list item': (page) => page.locator('#outline .ol-line', { hasText: 'one' }).first().tap(),
  'a table cell': (page) => page.locator('#outline td', { hasText: 'Rome' }).tap(),
  'the files button': (page) => page.click('#btn-files'), 'the view button': (page) => page.click('#btn-view'), 'the menu button': (page) => page.click('#btn-menu'),
};
for (const ios of [true, false]) {
  const phone = ios ? 'iOS' : 'Android';
  let page = await open(ios);
  const bad = new Set(); const seen = new Set(); const fields = new Set();
  for (const [from, go] of Object.entries(WAYS)) {
    await shut(page); await go(page).catch(() => bad.add(`${from} does not open`)); await page.waitForTimeout(80);
    const n = await page.locator('#layer .sheet').last().locator('button').count();
    for (let i = 0; i < n; i++) {
      await shut(page);
      if (await page.inputValue('#editor').catch(() => '') !== DOC || !(await page.locator('#outline').isVisible())) { await page.close(); page = await open(ios); }
      await go(page).catch(() => {}); await page.waitForTimeout(60);
      const b = page.locator('#layer .sheet').last().locator('button').nth(i);
      if (!(await b.count()) || await b.isDisabled()) continue;
      const label = `${from}, ${(await b.textContent()).trim()}`;
      page.at = label;
      await b.evaluate((e) => e.click()); await page.waitForTimeout(80);
      if (!(await page.locator('#layer .sheet').count())) continue;
      seen.add(label);
      const typed = await page.locator('#layer .sheet').last().locator('input:not(.keysink):not([type=checkbox]), textarea').count() > 0;
      if (typed) fields.add(label);
      for (const [h, top] of ios ? [[440, 0], [330, 90]] : [[440, 0], [330, 0]]) { await page.room(h, top); const w = await wrong(page, h, top); if (w) bad.add(`${label} (${h}): ${w}`); }
      await page.room(FULL);
    }
  }
  await page.close();
  console.log(`      ${phone}: ${seen.size} sheets, ${fields.size} with a field`);
  check(`${phone}: every sheet is whole above the keyboard, with its buttons`, [...bad], []);
  check(`${phone}: the sheets where a title and a cell are edited are among them`, [[...fields].some((x) => /heading.*title/.test(x)), [...fields].some((x) => /cell.*edit/i.test(x))], [true, true]);
}
// The page pushed up by the browser, as the Android app's WebView does when the keyboard opens: it comes back, and the toolbar with it.
{
  const page = await open(true);
  await page.room(440, -53);
  check('an offset above the screen does not move the app', await page.evaluate(() => Math.round(document.body.getBoundingClientRect().top)), 0);
  await page.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'flex: none; height: 900px'; document.body.append(d); document.body.scrollTop = 53; });
  await page.waitForTimeout(150);
  check('nor does a scrolled body', await page.evaluate(() => document.body.scrollTop), 0);
  await page.close();
}
// The screen of a report: the app ends 51 pixels above the keyboard, so the message line stands higher than the bottom of the window.
for (const [what, go, name] of [['title', WAYS['the heading'], /title/i], ['cell', WAYS['a table cell'], /edit/i]]) {
  const page = await open(false);
  await go(page); await page.waitForTimeout(80);
  await page.locator('#layer .sheet').last().getByRole('button', { name }).first().tap(); await page.waitForTimeout(80);
  await page.room(500);
  await page.evaluate(() => document.documentElement.style.setProperty('--vvh', '449px'));
  await page.waitForTimeout(100);
  check(`the ${what} popup stands on the message line when that is above the bottom of the window`, await wrong(page, 500), null);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${what}.png` });
  await page.close();
}
check('no errors in the page', errors, []);
await close();
process.exit(failed ? 1 : 0);
