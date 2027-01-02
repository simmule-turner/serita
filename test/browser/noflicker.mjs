// No picture between two others: what shows after a tap is either as before or as it will be, never for a moment without its panel, scrolled elsewhere or at another height.
// Every frame the browser draws is looked at, on a processor made four times slower, which makes such a moment long enough to be seen.
import { start, watchFrames } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}noflicker: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 700 }, hasTouch: true, isMobile: true })).newPage(); page.setDefaultTimeout(8000);
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'org-agenda-files': '("local:home.org")', 'view.mode': 'text', 'org-contacts-files': 'home.org' })); });
const steady = await watchFrames(page);
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const top = page.locator('#layer .sheet').last(); const b = (name) => top.getByRole('button', { name }).first();
/** One tap, and the frames that came of it. */
const tap = async (what, act) => { const odd = await steady(act); ok(odd.length === 0, `${what}${odd.length ? `: ${odd.slice(0, 3).join('; ')}` : ''}`); };
const away = async () => { for (let i = 0; i < 8 && await page.locator('#layer .sheet, #findbar:not([hidden])').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(80); } };
const d = new Date(); const iso = (n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
await page.fill('#editor', `${Array.from({ length: 24 }, (_, i) => `* TODO Entry ${i}\nSCHEDULED: <${iso(0)}>\n- [ ] box ${i}\n  - sub\n`).join('')}* Ann Smith\n:PROPERTIES:\n:EMAIL: ann@example.com\n:END:\n`);
await page.click('#btn-files'); await b('Save as').click(); await top.getByLabel('File name').fill('home.org'); await b(/^Save$/).click(); await page.waitForTimeout(500);
const open = async (name) => { await away(); await page.click('#btn-view'); await b(new RegExp(`^${name}`)).click(); await page.waitForTimeout(400); if (!(await top.locator('.keypad').isVisible())) { await top.locator('.grab').tap(); await page.waitForTimeout(150); } };
/** The buttons of the panel that slides up, page by page; what a button asks is answered with Escape. */
const keys = async (name, ready = async () => {}) => {
  for (const pg of [0, 1]) {
    const turn = async () => { await open(name); await ready(); for (let i = 0; i < 3 && !(await top.locator('.keypad .dots').getAttribute('aria-label')).includes(`page ${pg + 1} `); i++) { await top.locator('.keypad .dots').tap(); await page.waitForTimeout(60); } };
    await turn();
    const labels = await top.locator('.keypad .keys button').evaluateAll((e) => e.map((x) => x.textContent));
    for (const [i, label] of labels.entries()) {
      const at = () => top.locator('.keypad .keys button').nth(i);
      if (!(await at().count()) || await at().textContent() !== label) await turn();
      if (await at().isDisabled()) continue;
      await tap(`${name}: ${label}`, () => at().tap());
      if (await page.locator('#layer .sheet').count() > 1 || await page.locator('#findbar:not([hidden])').count()) { await tap(`${name}: ${label}, left again`, () => page.keyboard.press('Escape')); }
    }
  }
};
await keys('Calendar');
await open('Calendar'); for (const n of ['Later', 'Earlier', 'Today']) await tap(`Calendar: ${n}`, () => b(n).tap()); await tap('Calendar: a day', () => top.locator('.day').nth(12).tap()); await tap('from the Calendar to the Agenda', () => b('Agenda').tap());
const entry = async () => { if (await b('Today').isVisible()) { await b('Today').tap(); await page.waitForTimeout(300); } await top.locator('.arow').nth(14).tap(); await page.waitForTimeout(300); };
await keys('Agenda', entry);
await open('Agenda'); await entry(); await tap('the buttons slide away', () => top.locator('.grab').tap()); if (await top.getByRole('button', { name: 'Done', exact: true }).isVisible()) await b(/^Done$/).tap(); // the key m has begun marking
await page.waitForTimeout(200); for (const n of ['Day', 'Week', 'Month', 'Today', 'Mark', 'All', 'None', 'Done', 'Calendar']) await tap(`Agenda: ${n}`, () => top.getByRole('button', { name: n, exact: true }).tap());
await open('Contacts').catch(() => {}); await away();
await page.click('#btn-view'); await b(/^Contacts/).click(); await page.waitForTimeout(300); await tap('a contact', () => top.getByText('Ann Smith').first().tap()); await away();
await page.click('#btn-view'); await tap('to the Document view', () => b(/^Document/).tap()); await away();
await page.evaluate(() => { document.getElementById('outline').scrollTop = 700; }); await page.waitForTimeout(150);
const head = () => page.locator('.ol-head').filter({ hasText: 'Entry 12' }); const act = (n) => async () => { await top.locator('.keypad button').filter({ hasText: n }).first().tap(); };
await tap('Document: a state', () => head().locator('.st').tap()); await tap('Document: a check box', () => page.locator('.ol-line.li', { hasText: 'box 13' }).locator('.box').tap());
await tap('Document: folded', () => head().locator('.chev').tap()); await tap('Document: unfolded', () => head().locator('.chev').tap());
for (const n of ['demote', 'promote', 'move up', 'move down', 'copy', 'clock in', 'clock out']) { await tap('Document: the buttons of a heading', () => head().locator('.title').tap()); await tap(`Document: ${n}`, act(n)); await away(); }
await page.click('#btn-menu'); await tap('Settings', () => b(/^Settings/).tap()); for (const n of [/^Emacs/, /^‹/, /^Appearance/, 'Dark', 'Light', 'System', /^‹/]) await tap(`Settings: ${n}`, () => b(n).tap());
await away(); await page.click('#btn-menu'); await tap('Import', () => b(/^Import/).tap()); page.on('filechooser', () => {}); await tap('Import: a file', () => b(/^iCalendar/).tap());
await browser.close(); await close();
process.exit(failed ? 1 : 0);
