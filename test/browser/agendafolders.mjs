// 0.17.60 in headless Chrome: a folder on the agenda files list (a name ending in /) stands for the .org files directly inside it.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}agendafolders: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
const save = async (name, text) => {
  await page.click('#btn-files'); await btn('New').click(); await page.waitForTimeout(150);
  await page.fill('#editor', text);
  await page.click('#btn-files'); await btn('Save as').click(); await sheet.getByLabel('File name').fill(name); await btn('Save').click();
  await page.waitForFunction((n) => [...document.querySelectorAll('.tab')].some((t) => t.textContent.startsWith(n)), name.replace(/^.*\//, '')); await page.waitForTimeout(300);
};
await save('proj/a.org', '* TODO Alpha item\n');
await save('proj/b.org', '* TODO Beta item\n');
await save('proj/c.txt', '* TODO Text item\n');
await save('proj/.hid.org', '* TODO Hidden item\n');
await save('proj/sub/d.org', '* TODO Deep item\n');
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); s['org-agenda-files'] = '("local:proj/")'; localStorage.setItem('serita.settings', JSON.stringify(s)); });
await page.reload(); await page.waitForSelector('.tab.current');
await page.click('#btn-view'); await btn('Agenda').click();
await page.locator('.sheet.agenda .abar button', { hasText: 'Views' }).click();
await btn('TODO list').click(); await page.waitForTimeout(500);
const rows = await page.locator('.sheet.agenda .arow').allInnerTexts();
const all = rows.join('|');
ok(/Alpha item/.test(all) && /Beta item/.test(all), 'the .org files of the folder are on the agenda');
ok(!/Text item|Hidden item|Deep item/.test(all), 'a .txt file, a dot file and a subfolder file are not');
ok(errors.length === 0, `no page errors ${errors.join(';')}`);
await close();
process.exit(failed ? 1 : 0);
