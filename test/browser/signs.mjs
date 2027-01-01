// The signs that stand alone are shapes (app/ui/dom.js, sign), so that every phone shows them at the same place and in the same size.
// Goes through the screens and sheets and reports an element whose whole text is such a sign and that is not drawn; then checks that each shape is there, and centered in its button.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const check = (what, got, want) => { const good = JSON.stringify(got) === JSON.stringify(want); if (!good) failed++; console.log(`${good ? 'ok    ' : 'FAIL  '}signs: ${what}${good ? '' : ` ${JSON.stringify(got)} for ${JSON.stringify(want)}`}`); };
const page = await (await browser.newContext({ viewport: { width: 393, height: 760 }, hasTouch: true, isMobile: true })).newPage();
page.setDefaultTimeout(4000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.fill('#editor', '* Trip :home:\nSome text\n- one\n  - sub\n    more\n- two\n| City | Cost |\n| Rome |  420 |\n* Folded\ntext\n');
await page.evaluate(() => document.activeElement.blur());
const letters = new Set(); const seen = new Set(); const off = new Set(); const unshaped = new Set();
const look = async (where) => {
  await page.waitForTimeout(100);
  const r = await page.evaluate(() => {
    const only = /^[\s\u2190-\u21ff\u2200-\u23ff\u2500-\u27bf\u2800-\u28ff\u2b00-\u2bff\u00d7\u2039\u203a\u2022\u2261]+$/u;
    const out = { letters: [], seen: [], off: [], unshaped: [] };
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      const e = t.parentElement;
      if (!t.data.trim() || !only.test(t.data) || !e.getClientRects().length || e.closest('textarea, script, style')) continue;
      if (!e.matches('.sign')) { out.letters.push(t.data.trim()); continue; }
      out.seen.push(t.data);
      const cs = getComputedStyle(e);
      if (!/^url\("data:image\/svg/.test(cs.maskImage || cs.webkitMaskImage)) out.unshaped.push(t.data);
      const b = e.closest('button');
      if (b && b.textContent === t.data) { const q = b.getBoundingClientRect(), s = e.getBoundingClientRect(); const dx = Math.abs((q.left + q.right - s.left - s.right) / 2), dy = Math.abs((q.top + q.bottom - s.top - s.bottom) / 2); if (dx > 1 || dy > 1.5) out.off.push(`${t.data} ${b.className || b.getAttribute('aria-label')} ${dx.toFixed(1)}, ${dy.toFixed(1)}`); }
    }
    return out;
  });
  for (const x of r.letters) letters.add(`${where}: ${x}`);
  for (const x of r.off) off.add(`${where}: ${x}`);
  for (const x of r.unshaped) unshaped.add(x);
  for (const x of r.seen) seen.add(x);
};
const top = page.locator('#layer .sheet').last();
const shut = async () => { for (let i = 0; i < 6 && await page.locator('#layer .sheet').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(30); } };
await look('the Emacs view');
await page.click('#btn-find'); await look('the search'); await page.keyboard.press('Escape');
await page.locator('#godbtn').tap(); await look('the god-mode pad'); await page.locator('#godbtn').tap();
await page.click('#btn-view'); await look('View'); await top.getByRole('button', { name: /^Document/ }).click();
await page.waitForTimeout(80); await page.locator('.ol-head .chev').last().tap();
await look('the Document view');
for (const [name, go] of [['the heading panel', () => page.locator('.ol-head .title').first().tap()], ['the cell panel', () => page.locator('#outline td', { hasText: 'Rome' }).tap()], ['the item panel', () => page.locator('#outline .ol-line', { hasText: 'two' }).tap()],
  ['the agenda', () => page.click('#btn-agenda')], ['Commands', () => page.click('#btn-commands')], ['Files', () => page.click('#btn-files')], ['the menu', () => page.click('#btn-menu')]]) {
  await shut(); await go(); await look(name);
  if (await top.locator('.keypad .dots').count() && await top.locator('.keypad .dots').isVisible()) { await top.locator('.keypad .dots').tap(); await look(`${name}, page 2`); }
}
await shut(); await page.click('#btn-menu'); await top.getByRole('button', { name: /^Settings/ }).click(); await look('Settings');
for (const row of ['Appearance', 'Debug', 'Emacs', 'GitHub', 'WebDAV', 'Syncing']) { const b = top.getByRole('button', { name: new RegExp(`^${row}`) }).first(); if (!(await b.count())) continue; await b.click(); await look(`Settings, ${row}`); await page.keyboard.press('Escape'); await page.waitForTimeout(60); if (!(await page.locator('#layer .sheet').count())) { await page.click('#btn-menu'); await top.getByRole('button', { name: /^Settings/ }).click(); } }
check('no sign that stands alone is a letter', [...letters], []);
check('each one has its shape', [...unshaped], []);
check('a sign that is all a button says is in the middle of it', [...off], []);
check('the walk met the usual ones', ['×', '✕', '✎', '▾', '▸', '•', '◦', '›', '‹', '↑', '←', '⠿', '⌨', '▲'].filter((x) => !seen.has(x)), []);
check('no errors in the page', errors, []);
await close();
process.exit(failed ? 1 : 0);
