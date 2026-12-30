// The chevron of a drawer or list item sits on the first line of its row, at the default text size and at a small one, in headless Chrome.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}chevalign: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.fill('#editor', '* TODO Task\nSCHEDULED: <2026-12-15 Tue .+1d>\n:PROPERTIES:\n:STYLE: habit\n:END:\n:LOGBOOK:\n- State "DONE" from "TODO" [2026-12-14 Mon 08:00]\n:END:\n- item\n  - child\n');
await page.click('#btn-view'); await page.getByRole('button', { name: 'Document', exact: true }).click();
const off = () => page.evaluate(() => [...document.querySelectorAll('.ol-line .ichev')].map((c) => { const line = c.closest('.ol-line'); const row = (line.querySelector('.itext') ?? line).getBoundingClientRect(); const g = document.createRange(); g.selectNodeContents(c); const gb = g.getBoundingClientRect(); const first = row.top + (parseFloat(getComputedStyle(c).height)) / 2; return Math.abs(gb.top + gb.height / 2 - first); }));
for (const size of [16, 11]) {
  await page.evaluate((px) => document.documentElement.style.setProperty('--fs', `${px}px`), size);
  await page.waitForTimeout(100);
  const d = await off();
  ok(d.length >= 3 && d.every((x) => x < 2.5), `the chevrons are centered on their first line at ${size}px (${d.map((x) => x.toFixed(1)).join(', ')})`);
}
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
if (failed) process.exit(1);
