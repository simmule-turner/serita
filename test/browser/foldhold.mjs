// Folding or unfolding a heading leaves it where it is on the screen, also near the end of the document where the page gets shorter.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const page = await (await browser.newContext({ viewport: { width: 390, height: 600 } })).newPage(); page.on('pageerror', (e) => console.log('FAIL: page error', e.message));
const ok = (c, m) => console.log(c ? `ok: ${m}` : `FAIL: ${m}`);
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.emacsKeys': 'true' }))); await page.reload(); await page.waitForSelector('.tab.current');
await page.click('#btn-files'); await page.getByRole('button', { name: 'Sample documents', exact: true }).click();
await page.locator('.item', { hasText: 'project.org' }).first().click(); await page.waitForTimeout(500);

// ---- Text view: a heading's place in the text does not change when it folds, so the page must not move; near the end it used to
const heads = await page.evaluate(() => document.getElementById('editor').value.split('\n').map((l, i) => (/^\*+ /.test(l) ? i : -1)).filter((i) => i >= 0));
for (const hi of [heads.length - 6, heads.length - 4, heads.length - 2]) {
  await page.evaluate((ln) => { const e = document.getElementById('editor'); const sc = document.getElementById('scroller'); sc.style.removeProperty('--fold-pad'); const lines = e.value.split('\n'); let off = 0; for (let i = 0; i < ln; i++) off += lines[i].length + 1; e.focus(); e.setSelectionRange(off, off); sc.scrollTop = sc.scrollHeight; document.dispatchEvent(new Event('selectionchange')); }, heads[hi]);
  await page.waitForTimeout(200);
  const top = () => page.evaluate(() => document.getElementById('scroller').scrollTop);
  const t0 = await top();
  let drift = 0;
  for (let k = 0; k < 3; k++) { await page.keyboard.press('Tab'); await page.waitForTimeout(200); drift = Math.max(drift, Math.abs((await top()) - t0)); }
  ok(drift < 1.5, `Text: heading ${hi} at the end of the text: the page stays put through three folds and unfolds (moved ${drift}px)`);
}

// ---- Outline view
await page.evaluate(() => document.getElementById('btn-view').click());
await page.locator('.sheet').getByRole('button', { name: /Outline/ }).first().click(); await page.waitForTimeout(300);
const n = await page.locator('.ol-head').count();
await page.evaluate(() => { const o = document.getElementById('outline'); o.scrollTop = o.scrollHeight; });
await page.waitForTimeout(150);
const visibleOutline = await page.evaluate(() => { const o = document.getElementById('outline').getBoundingClientRect(); return [...document.querySelectorAll('.ol-head')].map((e, i) => [i, e.getBoundingClientRect().top - o.top]).filter(([, y]) => y > 150 && y < o.height - 60).map(([i]) => i); });
ok(visibleOutline.length >= 2, `Outline: ${visibleOutline.length} headings show with the end on the screen`);
for (const i of visibleOutline.slice(0, 4)) {
  await page.evaluate(() => { const o = document.getElementById('outline'); o.style.removeProperty('--fold-pad'); o.scrollTop = o.scrollHeight; });
  await page.waitForTimeout(120);
  const hd = page.locator('.ol-head').nth(i);
  const line = await hd.getAttribute('data-line');
  const y = () => page.locator(`.ol-head[data-line="${line}"]`).evaluate((e) => e.getBoundingClientRect().top);
  const y0 = await y();
  let drift = 0;
  for (let k = 0; k < 3; k++) { await page.locator(`.ol-head[data-line="${line}"] .chev`).click(); await page.waitForTimeout(200); const yy = await y(); drift = Math.max(drift, Math.abs(yy - y0)); }
  ok(drift < 1.5, `Outline: heading ${i} stays put through three folds and unfolds (moved ${drift}px)`);
}
// the room added below the text goes away when the view is scrolled clear of it
await page.evaluate(() => { document.getElementById('outline').scrollTop = 0; });
await page.waitForTimeout(250);
ok(await page.evaluate(() => document.getElementById('outline').style.getPropertyValue('--fold-pad') === ''), 'the added room is dropped once the view scrolls clear of it');
await close();
