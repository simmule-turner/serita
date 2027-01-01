// The main screens have the same sizes and distances: titles, buttons, fields, rows. The crawl asks the same of every sheet it reaches.
import { oddSizes, start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}sizes: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage(); page.setDefaultTimeout(5000);
await page.addInitScript(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'org-contacts-files': 'people.org' })));
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const top = page.locator('#layer .sheet').last();
const title = () => page.locator('.ol-head .title').first().click();
await page.fill('#editor', '* TODO Trip\nDEADLINE: <2027-03-17 Wed 10:00> SCHEDULED: <2027-03-17 Wed>\n| a | b |\n| 1 | 2 |\n* Ann Smith\n:PROPERTIES:\n:EMAIL: ann@example.com\n:END:\n');
await page.click('#btn-files'); await top.getByRole('button', { name: 'Save as' }).click(); await top.getByLabel('File name').fill('people.org'); await top.getByRole('button', { name: /^Save$/ }).click(); await page.waitForTimeout(400);
await page.click('#btn-view'); await top.getByRole('button', { name: /^Document/ }).click(); await page.keyboard.press('Escape');
await page.waitForSelector('.ol-head .title');
const ann = () => top.getByText('Ann Smith').first().click();
const screens = {
  'heading actions': [title], 'title': [title, /title/i], 'Timestamp': [title, /timestamp/i], 'Schedule': [title, /^Schedule/i], 'Deadline': [title, /^Deadline/i],
  'table actions': [() => page.locator('#outline td').first().click()], 'Export': ['#btn-menu', /^Export/], 'Debug': ['#btn-menu', /^Debug/],
  'Syncing': ['#btn-menu', /^Settings/, /^Syncing/], 'GitHub': ['#btn-menu', /^Settings/, /^GitHub/], 'WebDAV': ['#btn-menu', /^Settings/, /^WebDAV/], 'Appearance': ['#btn-menu', /^Settings/, /^Appearance/],
  'Agenda': ['#btn-agenda', /^Week/], 'Agenda, Filter': ['#btn-agenda', /^Week/, /^Filter/], 'Calendar': ['#btn-view', /^Calendar/], 'Contacts': ['#btn-view', /^Contacts/],
  'Contact': ['#btn-view', /^Contacts/, ann], 'Edit contact': ['#btn-view', /^Contacts/, ann, /^Edit/],
};
for (const [name, steps] of Object.entries(screens)) {
  for (let i = 0; i < 6 && await page.locator('#layer .sheet').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(40); }
  for (const s of steps) { if (typeof s === 'string') await page.click(s); else if (s instanceof RegExp) await top.getByRole('button', { name: s }).first().click(); else await s(); await page.waitForTimeout(100); }
  const odd = await oddSizes(page);
  ok(await page.locator('#layer .sheet').count() > 0 && odd.length === 0, `${name}${odd.length ? `: ${odd.join('; ')}` : ''}`);
  if (name === 'Timestamp') ok((await top.locator('.cal .day').evaluateAll((els) => els.slice(-7).some((e) => !e.classList.contains('other')))), 'the last week of the month to tap has a day of the month');
}
await browser.close(); await close();
process.exit(failed ? 1 : 0);
