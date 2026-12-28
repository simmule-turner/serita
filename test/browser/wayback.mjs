// A sheet opened from Settings, Files or the Agenda has a button that goes back to it, and the x still ends the whole chain. Also: the same
// kind of thing looks the same on every sheet (section titles, the line of a day), and a button's name is the title of its sheet.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}wayback: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.fill('#editor', '* One\n');
const sheet = () => page.locator('.sheet').last();
const title = () => sheet().locator('h2').innerText();
const tap = (name) => sheet().locator('button', { hasText: name }).first().click();
const titled = (t) => page.waitForFunction((x) => [...document.querySelectorAll('.sheet h2')].at(-1)?.textContent === x, t);
const count = () => page.locator('.sheet').count();
const gone = () => page.waitForFunction(() => !document.querySelector('.sheet'));

/** Opens a sheet from its parent, goes back, opens it again and ends the chain with the x. */
const round = async (parent, open, button, child, back, left = 0) => {
  await open(); await titled(parent);
  await tap(button); await titled(child);
  const row = await sheet().locator('.row button').allInnerTexts();
  ok(row[0] === back && !row.includes('Cancel'), `${child}: ${back} is the first button (${row.join(', ')})`);
  await sheet().getByRole('button', { name: back, exact: true }).click(); await titled(parent);
  ok((await title()) === parent, `${back} goes to ${parent}`);
  await tap(button); await titled(child);
  await sheet().locator('button.dismiss').click(); await page.waitForFunction((n) => document.querySelectorAll('.sheet').length === n, left);
  ok((await count()) === left, `${child}: the x closes ${left ? 'it and leaves the Agenda' : 'them all'}`);
};
const files = () => page.click('#btn-files');
await round('Files', files, /^Open$/, 'Open', '‹ Files');
await round('Files', files, /^Save as$/, 'Save as', '‹ Files');
await round('Files', files, /^Sample documents$/, 'Sample documents', '‹ Files');
const settings = async () => { await page.click('#btn-menu'); await page.waitForSelector('.sheet h2:has-text("Serita")'); await tap(/^Settings$/); };
await round('Settings', settings, /^Export$/, 'Export settings', '‹ Settings');

await page.keyboard.press('Control+x'); await page.click('#btn-commands'); await page.keyboard.type('write-file'); await page.locator('button:visible[aria-label=Accept]').last().click(); await titled('Save as');
ok(!(await sheet().innerText()).includes('‹'), 'Save as from a command has no way back, since there is no sheet to go to');
await sheet().locator('button.dismiss').click(); await gone();

const agenda = async () => { if (!(await count())) { await page.click('#btn-agenda'); await tap(/^Week or day/); await page.waitForSelector('.sheet.agenda .abar'); } };
for (const [button, child] of [[/^Views$/, 'Views'], [/^Filter$/, 'Filter']]) await round('Agenda', agenda, button, child, '‹ Agenda', 1);
const day = (await page.locator('.sheet.agenda .aday.today').innerText()).replace(/\s+/g, ' ');
await tap(/^Calendar$/); await page.waitForSelector('.sheet.calendar .aday');
await tap(/^Today$/); await page.waitForTimeout(200);
ok((await page.locator('.sheet.calendar .aday').innerText()).replace(/\s+/g, ' ') === day, `the Calendar writes the day as the Agenda does (${day})`);
await sheet().locator('button.dismiss').click(); await page.waitForTimeout(200); while (await count()) { await sheet().locator('button.dismiss').click(); await page.waitForTimeout(200); }

await settings(); await titled('Settings'); await tap(/^Syncing/); await titled('Syncing');
ok((await sheet().locator('.syncstatus').allInnerTexts()).join() === 'no address yet,no address yet', 'Syncing says that there is no address yet');
await sheet().locator('button.dismiss').click(); await gone();
const caps = await page.evaluate(() => { const box = document.createElement('div'); box.className = 'sheet'; document.getElementById('layer').append(box); const out = ['group', 'cap', 'sec'].map((c) => { const e = document.createElement('div'); e.className = c; box.append(e); const s = getComputedStyle(e); return `${s.textTransform} ${s.fontSize}`; }); box.remove(); return out; });
ok(new Set(caps).size === 1, `section titles look the same everywhere (${caps.join(', ')})`);
await close();
process.exit(failed ? 1 : 0);
