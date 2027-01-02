// A phone keeps parts of the screen for itself: the clock at the top, the home bar below, a camera or a column of signs at the side. Nothing to tap or read lies there, in the views or in a sheet.
import { start } from './harness.mjs';

const s = await start();
let failed = 0;
const check = (name, good, detail = '') => { if (!good) failed++; console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${good || !detail ? '' : ` (${detail})`}`); };
const PHONES = [['a clock at the top', 402, 874, { top: 62, bottom: 34 }], ['a column at the right', 466, 678, { right: 84, bottom: 34 }], ['on its side', 874, 402, { left: 62, right: 62, bottom: 20 }]];
for (const [phone, width, height, insets] of PHONES) {
  const context = await s.browser.newContext({ viewport: { width, height }, hasTouch: true });
  const page = await context.newPage();
  await (await context.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets });
  await page.goto(s.base); await page.locator('#btn-files').waitFor(); await page.waitForTimeout(600);
  /** What the finger can reach of the top sheet, or of the page, and lies in the phone's own parts. */
  const outside = () => page.evaluate(({ top = 0, right = 0, bottom = 0, left = 0 }) => {
    const root = [...document.querySelectorAll('#layer .sheet')].at(-1) ?? document.body; const sheet = root.matches('.sheet');
    const all = [...root.querySelectorAll('button, input, select, textarea, h2, .arow'), ...(sheet ? [root] : [])];
    return all.flatMap((e) => {
      const r = e.getBoundingClientRect(); if (!r.width || r.width < 2 || getComputedStyle(e).visibility === 'hidden') return [];
      const clip = e.closest('.body, .abody, #tools, #tabs, #scroller'); if (clip && clip !== e) { const c = clip.getBoundingClientRect(); if (r.bottom <= c.top || r.top >= c.bottom || r.right <= c.left || r.left >= c.right) return []; }
      const out = r.left < left - 1 || r.right > innerWidth - right + 1 || r.top < top - 1 || (!clip && r.bottom > innerHeight - bottom + 1);
      return out ? [`${e.getAttribute('aria-label') ?? e.textContent.trim().slice(0, 20)} at ${[r.left, r.top, r.right, r.bottom].map(Math.round).join(' ')}`] : [];
    });
  }, insets);
  const look = async (name) => { await page.waitForTimeout(250); const o = await outside(); check(`${phone}: ${name}`, o.length === 0, o.slice(0, 4).join(', ')); };
  const dismiss = async () => { await page.evaluate(() => { for (let n = 0; n < 9 && document.querySelector('#layer .sheet'); n++) [...document.querySelectorAll('#layer .sheet')].at(-1).closeSheet(); }); };
  await look('the page');
  for (const [button, name] of [['files', 'Files'], ['view', 'View'], ['menu', 'Menu'], ['agenda', 'Agenda commands']]) {
    await page.locator(`#btn-${button}`).tap(); await page.locator('#layer .sheet').waitFor(); await look(name);
    const stripe = await page.evaluate(() => { const at = document.elementFromPoint(innerWidth - 4, innerHeight - 4); return at?.className === 'scrim'; });
    check(`${phone}: no stripe of shade under ${name}`, !stripe);
    if (button === 'agenda') { await page.getByText('Week or day').tap(); await page.locator('.sheet.agenda').waitFor(); await look('the Agenda'); }
    await dismiss();
  }
  await context.close();
}
await s.close();
console.log(failed ? `${failed} failed` : 'all ok');
process.exit(failed ? 1 : 0);
