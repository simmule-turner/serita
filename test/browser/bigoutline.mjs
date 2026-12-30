// 0.17.47 in headless Chrome: a large file in the Document view. It is drawn in blocks the browser skips off screen, opens and redraws in seconds,
// a row far down can be scrolled to, folding works, and god-mode still moves through the rows.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}bigoutline: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');

const lines = [];
for (let h = 1; lines.length < 30000; h++) {
  lines.push(`* TODO Heading ${h} :tag${h % 7}:`);
  for (let j = 0; j < 2; j++) {
    lines.push(`** Child ${h}.${j}`, `Body text ${h}.${j} with *bold* and a [[https://example.org/${h}][link]].`, '- item one', '- [ ] item two');
    if (j === 1) lines.push('| a | b | c |', '|---+---+---|', '| 1 | 2 | 3 |');
    lines.push('');
  }
}
await page.evaluate((t) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); }, `${lines.join('\n')}\n`);
await page.waitForTimeout(1000);
await page.evaluate(() => document.getElementById('btn-view').click());
const t0 = Date.now();
await page.locator('.sheet').getByRole('button', { name: /Document/ }).first().click();
await page.waitForSelector('#outline .ol-head');
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const open = Date.now() - t0;
ok(open < 6000, `the Document of a 30,000-line file opens in ${open} ms`);
ok((await page.locator('#outline > .ol-block').count()) > 100, 'its rows are drawn in blocks');

const far = await page.evaluate(async () => {
  const root = document.getElementById('outline');
  const heads = [...root.querySelectorAll('.ol-head')];
  const el = heads[Math.floor(heads.length * 0.8)];
  el.scrollIntoView({ block: 'center' });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const b = el.getBoundingClientRect();
  const v = root.getBoundingClientRect();
  return b.top >= v.top && b.bottom <= v.bottom;
});
ok(far, 'a heading far down can be scrolled to and is then on screen');

const t1 = Date.now();
await page.locator('.ol-head .chev').first().click();
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
ok(Date.now() - t1 < 6000, `folding a heading redraws in ${Date.now() - t1} ms`);

await page.click('#godbtn');
const cur = () => page.evaluate(() => document.querySelector('.godcur')?.dataset.line ?? null);
const a = await cur();
await page.click('#godpad button[aria-label="Down"]');
ok(a !== null && (await cur()) !== a, 'god-mode moves the current row in the large outline');
ok(errors.length === 0, 'no page errors: ' + errors.join(';'));
await close();
process.exit(failed ? 1 : 0);
