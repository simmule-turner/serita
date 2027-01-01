// The … of a folded heading in the Document view stands over the grip, so it takes no line and no width from the title, and the grip under it still drags.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const check = (what, got, want) => { const good = JSON.stringify(got) === JSON.stringify(want); if (!good) failed++; console.log(`${good ? 'ok    ' : 'FAIL  '}foldmark: ${what}${good ? '' : ` ${JSON.stringify(got)} for ${JSON.stringify(want)}`}`); };
const page = await (await browser.newContext({ viewport: { width: 393, height: 480 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage();
page.setDefaultTimeout(5000);
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.fill('#editor', '* Trip\n** TODO Book the museum early, before the spring holidays :travel:rome:\nSome text\n** Pack\n- a\n* A heading that is just about as wide as it\nText\n* Groceries :home:\nx\n* Work\n');
await page.evaluate(() => document.activeElement.blur());
await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name: /^Document/ }).click();
await page.waitForTimeout(200);
const rows = () => page.evaluate(() => [...document.querySelectorAll('.ol-head')].map((r) => {
  const box = (e) => e?.getBoundingClientRect();
  const d = r.querySelector('.dots'); const g = box(r.querySelector('.grip > span:last-child')); const me = box(r);
  return { height: Math.round(me.height), dots: Boolean(d), over: !d || (d.closest('.grip') !== null && box(d).top >= me.top + 2 && box(d).bottom <= g.top + 1), inside: g.bottom <= me.bottom - 2 };
}));
const open = await rows();
for (const n of [4, 3, 2, 1]) { await page.locator('.ol-head').nth(n).locator('.chev').tap(); await page.waitForTimeout(80); }
await page.evaluate(() => { document.getElementById('outline').scrollTop = 0; });
const shut = await rows();
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
check('only folded headings have it', [open.map((r) => r.dots), shut.map((r) => r.dots)], [[false, false, false, false, false, false], [false, true, true, true, true, false]]);
check('it is over the grip, inside the row', shut.every((r) => r.over && r.inside), true);
check('folding makes no row higher', shut.map((r) => r.height), open.map((r) => r.height));
await close();
process.exit(failed ? 1 : 0);
