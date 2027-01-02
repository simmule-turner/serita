// Nothing moves that is not meant to: what stands on a screen is where it was after a tap that only changes a state, a page or a month.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}still: ${m}`); if (!c) failed++; };
/** Where the controls and labels of the sheet on top stand, or those of the main screen when there is none; the room a list has scrolled does not count. */
const places = (page) => page.evaluate(() => {
  const s = [...document.querySelectorAll('#layer .sheet')].pop(); const at = {}, n = {};
  const put = (name, e) => { n[name] = (n[name] ?? 0) + 1; const b = e.getBoundingClientRect(); let y = 0, x = 0; for (let p = e.parentElement; p; p = p.parentElement) { y += p.scrollTop; x += p.scrollLeft; } at[`${name}${n[name] > 1 ? ` (${n[name]})` : ''}`] = [b.left + x, b.top + y, b.width, b.height]; };
  for (const e of (s ?? document.body).querySelectorAll('button:not(.day, .arow), input, select, h2, label, .timerow > span, .stepper, .row, .abar, .cal, .keypad, .aday, .choice')) if (e.offsetParent !== null) put(e.matches('.stepper, .row, .abar, .cal, .keypad') ? e.className : e.matches('.aday') ? 'the day' : (e.getAttribute('aria-label') ?? e.textContent).trim(), e);
  if (s) put('the popup', s); else for (const q of ['#toolbar', '#tabs', '#tools', '#main', '#modeline']) { const e = document.querySelector(q); if (e.offsetParent !== null) put(q, e); }
  return at;
});
const page = await (await browser.newContext({ viewport: { width: 393, height: 760 } })).newPage(); page.setDefaultTimeout(5000);
const top = page.locator('#layer .sheet').last();
const b = (name, exact = true) => top.getByRole('button', { name, exact }).first();
/** Taps and compares: everything that is there before and after has to stand still. */
const still = async (what, act) => {
  const was = await places(page); await act(); await page.waitForTimeout(200); const is = await places(page);
  const both = Object.keys(was).filter((k) => is[k]); const moved = both.filter((k) => was[k].some((v, i) => Math.abs(v - is[k][i]) > 0.6));
  ok(both.length > 3 && moved.length === 0, `${what}${moved.length ? `: ${moved.slice(0, 4).map((k) => `${k} by ${is[k].map((v, i) => Math.round((v - was[k][i]) * 2) / 2).join(', ')}`).join('; ')}` : ''}`);
};
const away = async () => { for (let i = 0; i < 7 && await page.locator('#layer .sheet').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(50); } };
const settings = async (name) => { await page.click('#btn-menu'); await b(/^Settings/).click(); await b(name).click(); await page.waitForTimeout(150); };
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'org-agenda-files': '("a.org")' })); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const day = new Date(); const today = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
await page.fill('#editor', `* TODO Task :work:\nDEADLINE: <2027-03-17 Wed 10:00 +2h>\n* TODO Late\nSCHEDULED: <${today}>\n| a | b |\n| 1 | 2 |\n`);
await page.click('#btn-files'); await b('Save as').click(); await top.getByLabel('File name').fill('a.org'); await b('Save').click(); await page.waitForTimeout(600);

await still('a file becomes unsaved', () => page.locator('#editor').press('x'));
await still('and is saved', () => page.click('#btn-save'));
await page.click('#btn-menu'); await b(/Commands/).click(); await page.keyboard.type('org-a'); await page.waitForTimeout(150);
await still('typing narrows the list of commands', () => page.keyboard.type('genda-f'));
await still('and leaves none', () => page.keyboard.type('qq'));
await page.keyboard.press('Escape'); await page.waitForTimeout(100); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
ok(await page.locator('#completions').isHidden(), 'the list is gone with the question');
await page.click('#btn-agenda'); await b(/^Week/).click(); await page.locator('.arow').first().waitFor();
await still('Agenda: Mark', () => b('Mark').click());
await still('Agenda: all marked', () => b('All').click());
ok(await b('None').isVisible() && /^Act on [1-9]/.test(await b(/^Act on/).textContent()), 'All says None once all are marked');
await still('Agenda: none marked', () => b('None').click());
await still('Agenda: Done', () => b('Done').click());
await b('Calendar').click(); await page.locator('.sheet.calendar').waitFor();
for (let i = 0; i < 12; i++) await still(`Calendar: a month on, ${i + 1}`, () => b('Later').click());
// A message shows and goes, short or long, and the buttons over it stay, uncovered
for (const text of ['Mark set', 'Jan 1, 2027: Sunrise 7:20am (EST), sunset 4:40pm (EST) at New York, NY (9:20 hours of daylight)']) {
  const say = (t) => page.evaluate((x) => { document.getElementById('message').textContent = x; }, t);
  await still(`a message of ${text.length} letters`, () => say(text));
  ok(await top.evaluate((s) => { const m = document.getElementById('message').getBoundingClientRect(); return [...s.querySelectorAll('button')].every((e) => !e.offsetParent || e.closest('.abody') || e.getBoundingClientRect().bottom <= m.top + 0.5); }), 'it covers no button');
  await still('and it goes', () => say(''));
}
await away(); await page.click('#btn-view'); await b(/^Document/).click(); await away();
const title = () => page.locator('.ol-head .title').first().click();
await title(); await still('the second page of a heading', () => top.locator('.keypad .dots').click()); await still('and the first', () => top.locator('.keypad .dots').click());
await b(/timestamp/i).click(); await page.waitForTimeout(150);
for (let i = 0; i < 12; i++) await still(`Timestamp: a month on, ${i + 1}`, () => b('Next month').click());
await still('Timestamp: a time', () => b('On').click()); await still('Timestamp: inactive', () => b('Active').click());
await away(); await title(); await b(/^Deadline/).click(); await page.waitForTimeout(150);
await still('Deadline: Repeat', () => b('+').click()); await still('Deadline: Warning', () => top.locator('.seg').getByRole('button', { name: 'On', exact: true }).click());
ok(await b('Repeat more').isEnabled() && await b('Warning more').isEnabled(), 'both can be counted then');
for (const width of [393, 340, 320, 900]) { // the units are whole, and beside their number
  await page.setViewportSize({ width, height: 760 }); await page.waitForTimeout(150);
  const fit = await top.evaluate((s) => { const edge = s.getBoundingClientRect().right - 19.5; return [...s.querySelectorAll('.timerow .tpair:has(.seg)')].map((r) => { const q = r.querySelector('.stepper').getBoundingClientRect(), g = [...r.querySelectorAll('.seg button')].map((x) => x.getBoundingClientRect()); return g.at(-1).right <= edge && Math.abs(g[0].left - q.right - 8) < 1 && g.every((x) => x.width >= 18); }); });
  ok(fit.length === 2 && fit.every(Boolean), `Deadline at ${width} pixels: the numbers and their units fit (${fit})`);
}
await page.setViewportSize({ width: 393, height: 760 });
await away(); await page.locator('#outline td').first().click(); await page.waitForTimeout(100);
if (await top.locator('.keypad .dots').count()) await still('the second page of a table cell', () => top.locator('.keypad .dots').click());
await away(); await settings(/^Syncing/); await still('Syncing: WebDAV credentials', () => top.getByText('Use WebDAV credentials').click());
ok(await top.locator('input[type=password]').isDisabled(), 'the login of its own is off then');
await away(); await settings(/^Appearance/); for (const t of ['Dark', 'Light', 'System']) await still(`Appearance: ${t}`, () => b(t).click());
await away(); await page.click('#btn-menu'); await b(/^Debug/).click(); await page.waitForTimeout(150);
const wrap = () => top.getByText('Wrap lines').boundingBox(); const one = await wrap(); const copy = await b('Copy').boundingBox();
await top.getByRole('tab', { name: 'Immediate' }).click(); await page.waitForTimeout(200);
ok(JSON.stringify([one, copy]) === JSON.stringify([await wrap(), await b('Copy').boundingBox()]), 'Debug: Wrap lines and Copy stay from Logging to Immediate');
await browser.close(); await close();
process.exit(failed ? 1 : 0);
