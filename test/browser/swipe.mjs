// 0.17.45 in headless Chrome with real touch events: a sideways swipe on the Calendar moves the month and on the Agenda moves the day.
// (touch-action: pan-x pan-y on panels made the browser take the swipe as a pan and cancel it; mouse-driven tests cannot see that.)
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}swipe: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const cdp = await page.context().newCDPSession(page);
const swipe = async (x0, x1, drift = 0) => {
  const box = await page.locator('.sheet .abody').first().boundingBox();
  const y = Math.round(box.y + Math.min(box.height / 2, 60));
  const pt = (x, yy) => [{ x, y: yy, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0, y) });
  // `drift` is a vertical move at the start, as a finger does: it starts the panel scrolling before the sideways travel (iOS then cancels a pointer).
  if (drift) for (let i = 1; i <= 3; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0, y + (drift * i) / 3) });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + ((x1 - x0) * i) / 8, y + drift + i) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(300);
};
await page.click('#btn-view');
await page.locator('.sheet').getByRole('button', { name: /^Calendar/ }).click();
await page.waitForSelector('.sheet.calendar .cal');
const month = () => page.locator('.sheet.calendar .atitlebar').textContent();
const m0 = await month();
await swipe(300, 100);
const m1 = await month();
ok(m1 !== m0, `a swipe left moves the Calendar to the next month (${m0} to ${m1})`);
await swipe(100, 300);
ok((await month()) === m0, 'a swipe right moves it back');
await swipe(300, 100, 14);
ok((await month()) !== m0, 'a swipe that starts with a little vertical drift still moves the Calendar (a finger does not travel in a straight line)');
// iOS pans the whole screen under a sideways finger unless the move is cancelled: a sideways drag is, a vertical one is left to scroll
const cancelled = await page.evaluate(() => {
  const el = document.querySelector('.sheet.calendar .cal');
  const touch = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
  const fire = (type, x, y) => { const e = new TouchEvent(type, { touches: type === 'touchend' ? [] : [touch(x, y)], changedTouches: [touch(x, y)], bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; };
  fire('touchstart', 200, 300); const side = fire('touchmove', 140, 304); fire('touchcancel', 140, 304);
  fire('touchstart', 200, 300); const up = fire('touchmove', 204, 220); fire('touchcancel', 204, 220);
  return { side, up };
});
ok(cancelled.side === true && cancelled.up === false, 'a sideways touchmove is cancelled so the screen does not pan, a vertical one is not');
await swipe(100, 300, -14);
ok((await month()) === m0, 'and back');
await page.locator('.sheet .abar button', { hasText: 'Agenda' }).click();
await page.waitForSelector('.sheet.agenda .abody');
const day = () => page.locator('.sheet.agenda .abody').first().innerText().then((t) => t.split('\n')[0]);
const d0 = await day();
await swipe(300, 100);
const d1 = await day();
ok(d1 !== d0, `a swipe left moves the Agenda to the next day (${d0} to ${d1})`);
await swipe(100, 300);
ok((await day()) === d0, 'a swipe right moves it back');

// With god-mode on in the Outline view, what a finger touches becomes the current row, so the tint is not left on the first row.
await page.locator('.sheet .abar button[aria-label="Close"]').click();
await page.evaluate(() => { const e = document.getElementById('editor'); e.value = '* One\nbody one\n* Two\nbody two\n** Child\n* Three\nbody three\n* Four\n'; e.dispatchEvent(new Event('input')); });
await page.evaluate(() => document.getElementById('btn-view').click());
const view = page.locator('.sheet').getByRole('button', { name: /Outline/ });
if (await view.count()) await view.first().click();
await page.click('#godbtn');
const cur = () => page.evaluate(() => document.querySelector('.godcur')?.innerText.replace(/\n/g, '|').slice(0, 20) ?? null);
ok(/One/.test(await cur()), 'god-mode starts on the first row');
const drag = async (text, x0, x1, dy = 0) => {
  const bx = await page.locator('.ol-head', { hasText: text }).first().boundingBox();
  const y = Math.round(bx.y + bx.height / 2);
  const pt = (x, yy) => [{ x, y: yy, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(x0, y) });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x0 + ((x1 - x0) * i) / 8, y + (dy * i) / 8) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
};
await drag('Four', 200, 200, -150);
ok(/One/.test(await cur()), 'scrolling up or down does not select a row');
await drag('Two', 150, 330);
ok(/Two/.test(await cur()), 'a swipe from left to right selects the row');
ok(!/FOLDED|CHILDREN|SUBTREE/.test(await page.locator('#message').innerText()), 'and does not fold it');
await drag('Three', 330, 150);
ok(/Three/.test(await cur()), 'swiping a heading makes it the current row');
ok(/FOLDED/.test(await page.locator('#message').innerText()), 'and the swipe still folds it');
ok(errors.length === 0, 'no page errors: ' + errors.join(';'));
await close();
process.exit(failed ? 1 : 0);
