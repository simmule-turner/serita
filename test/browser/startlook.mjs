// The first thing drawn has the right theme: with the main program held back, a dark device shows a dark page, and so do a chosen theme and
// the person's own background. And the view a file opens in: Document until one is chosen; an empty new file opens as text.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}startlook: ${m}`); if (!c) failed++; };
const errors = [];
/** The background before app/main.js has run. */
const early = async (page) => {
  let hold = true;
  await page.route('**/app/main.js', async (r) => { while (hold) await new Promise((s) => setTimeout(s, 30)); await r.continue(); });
  await page.goto(`${base}/`, { waitUntil: 'commit' });
  await page.waitForFunction(() => document.getElementById('toolbar'));
  await page.waitForTimeout(200);
  const color = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  hold = false;
  await page.waitForSelector('.tab.current');
  await page.unroute('**/app/main.js');
  return [color, await page.evaluate(() => getComputedStyle(document.body).backgroundColor)];
};
const DARK = 'rgb(28, 28, 28)', LIGHT = 'rgb(255, 255, 255)';
for (const [device, first] of [['dark', DARK], ['light', LIGHT]]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, colorScheme: device });
  const page = await ctx.newPage(); page.on('pageerror', (e) => errors.push(e.message));
  let got = await early(page);
  ok(got[0] === first && got[1] === first, `a ${device} device: ${got.join(' then ')}`);
  const other = device === 'dark' ? 'light' : 'dark';
  await page.evaluate((t) => localStorage.setItem('serita.settings', JSON.stringify({ 'view.theme': t, 'view.colors.dark': '{"--bg":"#102030"}' })), other);
  await early(page);
  got = await early(page);
  const want = other === 'dark' ? 'rgb(16, 32, 48)' : LIGHT;
  ok(got[0] === want && got[1] === want, `${other} chosen there: ${got.join(' then ')}`);
  await ctx.close();
}
{
  const page = await (await browser.newContext({ viewport: { width: 390, height: 800 }, firstRun: true })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/`);
  const sheet = page.locator('.sheet').last(); const tap = (name) => sheet.getByRole('button', { name, exact: true }).click();
  const outline = () => page.locator('#outline').isVisible(); const gone = () => page.waitForFunction(() => !document.querySelector('.sheet'));
  await tap('Start empty'); await gone(); await page.waitForSelector('.tab.current');
  ok(!(await outline()) && (await page.locator('#editor').isVisible()), 'an empty new file opens as text');
  await page.fill('#editor', '* One\n'); await page.waitForTimeout(200);
  ok(!(await outline()), 'and stays there while typing');
  const sample = async (f) => { await page.click('#btn-files'); await tap('Sample documents'); await sheet.locator('.item', { hasText: f }).click(); await page.waitForFunction((n) => document.querySelector('.tab.current').textContent.includes(n), f); };
  await sample('habits.org');
  ok(await outline(), 'a file with text opens in the Document view');
  await page.click('#btn-view'); await sheet.getByRole('button', { name: /^Emacs/ }).click(); await gone();
  await sample('capture.org');
  ok(!(await outline()), 'after Text is chosen, the next file opens as text');
}
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
process.exit(failed ? 1 : 0);
