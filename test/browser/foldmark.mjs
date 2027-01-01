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
  const at = (e) => e && [box(e).left, box(e).right, box(e).top - me.top].map(Math.round);
  return { still: [at(r.querySelector('.grip > span:last-child')), at(r.querySelector('.tags')), at(r.querySelector('.title')), at(r.querySelector('.chev'))], height: Math.round(me.height), dots: Boolean(d), over: !d || (d.closest('.grip') !== null && box(d).top >= me.top + 2 && box(d).bottom <= g.top + 1), inside: g.bottom <= me.bottom - 2, centered: !d || Math.abs((box(d).left + box(d).right) / 2 - (g.left + g.right) / 2) < 0.1, drawn: r.querySelector('.grip').textContent === '' };
}));
const open = await rows();
for (const n of [4, 3, 2, 1]) { await page.locator('.ol-head').nth(n).locator('.chev').tap(); await page.waitForTimeout(80); }
await page.evaluate(() => { document.getElementById('outline').scrollTop = 0; });
const shut = await rows();
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
check('only folded headings have it', [open.map((r) => r.dots), shut.map((r) => r.dots)], [[false, false, false, false, false, false], [false, true, true, true, true, false]]);
check('it is over the grip, inside the row', shut.every((r) => r.over && r.inside), true);
check('it is centered over the grip, and neither is a letter of a font, which each phone sets at another place', shut.filter((r) => !r.centered || !r.drawn), []);
check('folding moves nothing in the row of a heading', shut.map((r) => r.still), open.map((r) => r.still));
check('folding makes no row higher', shut.map((r) => r.height), open.map((r) => r.height));
// A list item: the … has its place at the right, under those of the headings, and the text never wraps anew for it
await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name: /^Emacs/ }).click();
await page.fill('#editor', '* Pack\n- Clothes for two weeks and some good pair of walking shoes\n  - shirts\n- [ ] Papers\n  - passport\n- Camera\n');
await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name: /^Document/ }).click(); await page.waitForTimeout(200);
const items = () => page.evaluate(() => [...document.querySelectorAll('.ol-line.li')].filter((r) => /Clothes|Papers|Camera/.test(r.textContent)).map((r) => { const b = (e) => e && [e.getBoundingClientRect().left, e.getBoundingClientRect().right, e.getBoundingClientRect().height].map(Math.round); const d = r.querySelector('.dots')?.getBoundingClientRect(); return { still: [b(r), b(r.querySelector('.itext')), b(r.querySelector('.ichev'))], dots: d ? (d.left + d.right) / 2 : null }; }));
const before = await items();
for (const t of ['Papers', 'Clothes']) { await page.locator('.ol-line.li').filter({ hasText: t }).locator('.ichev').tap(); await page.waitForTimeout(80); }
const after = await items();
const grip = await page.evaluate(() => { const g = document.querySelector('.ol-head .gmark').getBoundingClientRect(); return (g.left + g.right) / 2; });
check('folding moves nothing in a list item', after.map((r) => r.still), before.map((r) => r.still));
check('the … of a list item is under those of the headings', [before.map((r) => r.dots), after.map((r) => r.dots)], [[null, null, null], [grip, grip, null]]);
await close();
process.exit(failed ? 1 : 0);
