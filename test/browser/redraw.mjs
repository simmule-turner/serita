// What a tap or the keyboard of a phone changes is drawn again, and not the whole document: the elements the browser styles anew are counted, in a document of some size.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}redraw: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 780 } })).newPage(); page.setDefaultTimeout(20000);
const cdp = await browser.newBrowserCDPSession();
await page.addInitScript(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'org-contacts-files': 'a.org' })));
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.fill('#editor', Array.from({ length: 200 }, (_, i) => `* TODO Entry ${i} :work:\nText with *bold* and a [[https://example.com][link]].\n- [ ] box\n  - sub\n`).join(''));
const top = page.locator('#layer .sheet').last(); const b = (name) => top.getByRole('button', { name }).first();
await page.click('#btn-view'); await b(/^Document/).click(); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
/** How many elements got their style again, in all the steps of `act`. */
const styled = async (act) => {
  const events = []; const on = (e) => events.push(...e.value); cdp.on('Tracing.dataCollected', on);
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline'] } });
  await act(); await page.waitForTimeout(250);
  const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done; cdp.off('Tracing.dataCollected', on);
  return events.filter((e) => e.name === 'UpdateLayoutTree').reduce((n, e) => n + (e.args?.elementCount ?? 0), 0);
};
const all = await page.evaluate(() => document.querySelectorAll('*').length);
const few = async (what, act, most = all / 4) => { const n = await styled(act); ok(n < most, `${what}: ${n} elements styled, of ${all}`); };
ok(all > 2500, `the document has some size (${all} elements)`);
await few('a heading is tapped', () => page.locator('.ol-head .title').nth(2).click());
await few('its title is edited', () => top.locator('.keypad button').filter({ hasText: /title$/ }).first().click());
await few('the keyboard opens, in five steps', async () => { for (const height of [720, 650, 590, 520, 470]) { await page.setViewportSize({ width: 393, height }); await page.waitForTimeout(40); } });
await few('it goes again', () => page.setViewportSize({ width: 393, height: 780 }));
await few('the sheets close', async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(50); await page.keyboard.press('Escape'); });
await few('a message shows', () => page.evaluate(() => { document.getElementById('message').textContent = 'Saved'; }), 60);
await page.click('#btn-view'); await b(/^Calendar/).click(); await page.waitForTimeout(300); await few('the buttons of the Calendar slide up', () => top.locator('.grab').click());
ok((await page.evaluate(async () => (await (await fetch('app.css')).text()).replace(/\/\*[^]*?\*\//g, '').includes(':has('))) === false, 'the style sheet has no :has()');
await browser.close(); await close();
process.exit(failed ? 1 : 0);
