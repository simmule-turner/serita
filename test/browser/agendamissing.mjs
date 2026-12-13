// A file on the agenda files list that does not exist: the agenda asks to remove it or to abort (Emacs run 0.1.186), in headless Chrome.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}agendamissing: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet').last();
const btn = (n) => page.locator('.sheet').last().getByRole('button', { name: n, exact: true });
await page.click('#btn-files'); await btn('New').click(); await page.waitForTimeout(150);
await page.fill('#editor', '* TODO Alpha item\n');
await page.click('#btn-files'); await btn('Save as').click(); await sheet.getByLabel('File name').fill('a.org'); await btn('Save').click();
await page.waitForFunction(() => [...document.querySelectorAll('.tab')].some((t) => t.textContent.startsWith('a.org'))); await page.waitForTimeout(300);
const setFiles = async () => { await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); s['org-agenda-files'] = '("local:a.org" "local:nothere.org")'; localStorage.setItem('serita.settings', JSON.stringify(s)); }); await page.reload(); await page.waitForSelector('.tab.current'); };
const openAgenda = async () => { await page.click('#btn-view'); await btn('Agenda').click(); await page.waitForTimeout(400); };

await setFiles();
await openAgenda();
const text = await page.locator('.sheet').last().innerText();
ok(text.replace(/\s+/g, ' ').includes('Non-existent agenda file local:nothere.org. [R]emove from list or [A]bort?'), 'a missing file on the list is asked about');
await btn('Abort').click();
await page.waitForTimeout(300);
ok((await page.locator('#message').textContent()) === 'Abort' && (await page.locator('.sheet.agenda').count()) === 0, 'Abort stops the agenda and says Abort');
ok(JSON.parse(await page.evaluate(() => localStorage.getItem('serita.settings')))['org-agenda-files'].includes('nothere'), 'Abort leaves the list as it was');

await openAgenda();
await btn('Remove from list').click();
await page.waitForTimeout(500);
ok((await page.locator('.sheet.agenda').count()) === 1, 'Remove goes on to the agenda');
ok(!JSON.parse(await page.evaluate(() => localStorage.getItem('serita.settings')))['org-agenda-files'].includes('nothere'), 'Remove takes the file off the list');
ok(errors.length === 0, `no page errors ${errors.join(';')}`);
await close();
process.exit(failed ? 1 : 0);
