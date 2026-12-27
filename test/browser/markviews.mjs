// By touch: Views stays in reach while entries are marked, and the marks stay with their entries when the view or its files change.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}markviews: ${m}`); if (!c) failed++; };
for (const sticky of [true, false]) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 780 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(6000);
  page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
  await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text' })); });
  await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
  const s = page.locator('.sheet'); const b = (n) => s.last().getByRole('button', { name: n });
  const w = () => page.waitForTimeout(300);
  const x = async () => { while (await s.count() > 1) { await s.last().locator('.dismiss, [aria-label=Close]').first().tap(); await w(); } };
  const saveAs = async (n, t) => { await page.fill('#editor', t); await page.tap('#btn-files'); await b('Save as').tap(); await s.last().getByLabel('File name').fill(n); await b(/^Save$/).tap(); await w(); };
  await saveAs('a.org', '* TODO Alpha\n* TODO Beta\n'); await page.tap('#btn-files'); await b('New').tap(); await saveAs('b.org', '* TODO Gamma\n* TODO Delta\n');
  await page.evaluate(() => { const k = 'serita.settings'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), 'org-agenda-files': '("local:a.org" "local:b.org")' })); });
  await page.reload(); await page.waitForSelector('.tab.current'); await w();
  const marked = () => page.evaluate(() => [...document.querySelectorAll('.sheet.agenda .arow.marked')].map((r) => /Alpha|Beta|Gamma|Delta/.exec(r.innerText)?.[0]).join(' '));
  const act = () => page.evaluate(() => [...document.querySelectorAll('.sheet.agenda button')].find((e) => e.textContent.startsWith('Act on'))?.textContent ?? null);
  const say = sticky ? 'kept views' : 'one view';
  await page.tap('#btn-view'); await b(/^Agenda/).tap(); await w();
  if (sticky) { await b('Views').tap(); await b(/^Open views/).tap(); await b(/^Keep views open/).tap(); await w(); await x(); }
  await b('Views').tap(); await b(/^TODO list/).tap(); await w();
  await b('Mark').tap(); await w(); await page.locator('.arow', { hasText: 'Delta' }).tap(); await w();
  ok((await marked()) === 'Delta' && (await act()) === 'Act on 1', `${say}: an entry is marked (${await marked()}, ${await act()})`);
  const bar = await page.evaluate(() => { const d = [...document.querySelectorAll('.sheet.agenda button')].find((e) => e.textContent === 'Done'); return [...d.parentElement.children].map((e) => [e.textContent, Math.round(e.getBoundingClientRect().top), Math.round(e.getBoundingClientRect().right)]); });
  ok(bar.map((e) => e[0]).join('/') === 'All/None/Act on 1/Views/Done' && new Set(bar.map((e) => e[1])).size === 1 && bar.at(-1)[2] <= 393, `${say}: the row has Views and fits (${JSON.stringify(bar)})`);
  await b('Views').tap(); if (sticky) { await b(/^Open views/).tap(); await b(/^Week-agenda/).tap(); } else await b(/^Agenda/).tap(); await w();
  ok((await s.last().innerText()).includes('Week-agenda') && [null, 'Act on 0'].includes(await act()), `${say}: Views goes to the week, which has no marks to act on (${await act()})`);
  await b('Views').tap(); if (sticky) { await b(/^Open views/).tap(); await b(/^TODO list/).tap(); } else await b(/^TODO list/).tap(); await w();
  ok((await marked()) === 'Delta' && (await act()) === 'Act on 1', `${say}: the TODO list still has the mark (${await marked()}, ${await act()})`);
  await b('Views').tap(); await b(/^Limit/).tap(); await b(/^Only this file/).tap(); await w(); await x();
  const cur = await page.evaluate(() => document.querySelector('.aonly')?.textContent);
  ok(cur === 'b.org only' ? (await marked()) === 'Delta' : (await marked()) === '', `${say}: a limit to one file keeps the mark on its own entry (${cur}: ${await marked()})`);
  if (cur === 'b.org only') { await page.locator('.aonly').tap(); await w(); ok((await marked()) === 'Delta', `${say}: and so does its end (${await marked()})`); }
  await b('Done').tap(); await w(); ok((await marked()) === '' && await b('Calendar').isVisible(), `${say}: Done ends the marking`);
  await ctx.close();
}
await close(); process.exit(failed ? 1 : 0);
