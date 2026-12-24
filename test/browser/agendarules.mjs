// Agenda settings on the screen: the start day and span, times in am and pm, the state format, hidden tags, the limit on entries and log mode.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}agendarules: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 780 } })).newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
const now = new Date(); const two = (n) => String(n).padStart(2, '0'); const day = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.evaluate((x) => { const e = document.getElementById('editor'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, x); e.dispatchEvent(new Event('input', { bubbles: true })); },
  `* TODO Meet :work:home:\nSCHEDULED: <${day} 14:00>\n* DONE Pay rent\nCLOSED: [${day} 08:10]\nCLOCK: [${day} 07:00]--[${day} 07:45] =>  0:45\n* DONE Old plan\nSCHEDULED: <${day}>\n`);
const s = page.locator('.sheet'); const b = (n) => s.last().getByRole('button', { name: n });
await page.click('#btn-files'); await b('Save as').click(); await s.last().getByLabel('File name').fill('home.org'); await b(/^Save$/).click(); await page.waitForTimeout(500);
const show = async (more) => {
  await page.evaluate((m) => { const c = { 'view.mode': 'text', 'org-agenda-files': '("local:home.org")', 'diary-show-holidays-flag': 'nil', ...m }; localStorage.setItem('serita.settings', JSON.stringify(c)); }, more);
  await page.reload(); await page.waitForSelector('.tab.current');
  await page.click('#btn-view'); await b(/^Agenda/).click(); await page.waitForSelector('.sheet.agenda .arow, .sheet.agenda .aempty, .sheet.agenda .aday'); await page.waitForTimeout(300);
  return page.evaluate(() => ({ title: document.querySelector('.atext').textContent, days: document.querySelectorAll('.aday').length, rows: [...document.querySelectorAll('.arow')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()) }));
};
const plain = await show({});
ok(plain.days === 7 && plain.rows.length === 2 && plain.rows[0].includes('TODO Meet :work:home:'), 'with no settings: a week, two entries');
const r = await show({ 'org-agenda-span': 'day', 'org-agenda-timegrid-use-ampm': 't', 'org-agenda-hide-tags-regexp': '"^home"', 'org-agenda-skip-scheduled-if-done': 't', 'org-agenda-todo-keyword-format': '"<%s>"' });
ok(r.days === 1 && r.title.startsWith('Day-agenda'), 'org-agenda-span opens a day');
ok(r.rows.length === 1 && /2:00pm/.test(r.rows[0]) && r.rows[0].includes('<TODO> Meet :work:'), `the row follows the settings: ${r.rows[0]}`);
const l = await show({ 'org-agenda-span': 'day', 'org-agenda-start-with-log-mode': 't' });
ok(l.rows.some((x) => x.includes('Closed:') && x.includes('Pay rent')) && l.rows.some((x) => x.includes('Clocked:') && x.includes('(0:45)')), 'log mode shows what was closed and clocked');
ok(await page.evaluate(() => [...document.querySelectorAll('.atitle')].every((t) => t.getBoundingClientRect().width > 50) && !document.querySelector('.acol.late')), 'the headings keep their width and log times are not marked late');
ok((await show({ 'org-agenda-max-entries': '1' })).rows.length === 1, 'org-agenda-max-entries limits a day');
// Settings, Emacs: a row per variable, its choice shown by name, changed with a chip
await b('Dismiss').click(); await page.waitForTimeout(200);
await page.click('#btn-menu'); await b(/^Settings/).click(); await b(/^Emacs/).click(); await page.waitForTimeout(200);
ok(await page.evaluate(() => [...document.querySelectorAll('.sheet .item')].every((x) => x.getBoundingClientRect().height < 60)), 'no row of Settings, Emacs wraps');
await b(/^Week starts on/).click(); await b('Sunday').click(); await b(/^Save$/).click(); await page.waitForTimeout(200);
ok((await b(/^Week starts on/).innerText()).includes('Sunday'), 'the row shows the choice by its name');
ok(await page.evaluate(() => JSON.parse(localStorage.getItem('serita.settings'))['org-agenda-start-on-weekday']) === '0', 'and the setting is kept');
await close();
process.exitCode = failed ? 1 : 0;
