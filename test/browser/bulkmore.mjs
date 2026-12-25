// 0.17.60 in headless Chrome: the agenda bulk actions Archive to sibling and Scatter (conformance 0.1.179).
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}bulkmore: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n.replace ? new RegExp(`^${n}(?: \\S)?$`) : n });
await page.fill('#editor', '* TODO One\n* TODO Two\n* NEXT Three\n');
await page.click('#btn-files'); await btn('Save as').click(); await sheet.getByLabel('File name').fill('b.org'); await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote'));
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); s['org-agenda-files'] = '("b.org")'; localStorage.setItem('serita.settings', JSON.stringify(s)); });
await page.reload(); await page.waitForSelector('.tab.current');
const markTwo = async () => {
  await page.click('#btn-view'); await btn('Agenda').click();
  await page.locator('.sheet.agenda .abar button', { hasText: 'Views' }).click(); await btn('TODO list').click(); await page.waitForTimeout(300);
  await page.locator('.sheet.agenda .abar button', { hasText: 'Mark' }).click();
  await page.locator('.sheet.agenda .arow').nth(0).click(); await page.locator('.sheet.agenda .arow').nth(1).click();
  await page.locator('.sheet.agenda .abar button', { hasText: 'Act on 2' }).click();
};
await markTwo(); await btn('Scatter').click();
await page.keyboard.press('Control+a'); await page.keyboard.type('3'); await page.keyboard.press('Enter');
await page.waitForFunction(() => document.getElementById('message').textContent.includes('Acted on 2 entries'));
const text = await page.evaluate(() => document.getElementById('editor').value);
const days = [...text.matchAll(/SCHEDULED: <(\d{4}-\d\d-\d\d)/g)].map((m) => Math.round((Date.parse(m[1]) - Date.parse(new Date().toLocaleDateString('en-CA'))) / 864e5));
ok(days.length === 2 && days.every((d) => d >= 1 && d <= 3), `scatter schedules each marked entry 1 to 3 days from today (${days})`);
await page.locator('.sheet.agenda .head button.dismiss').click();
await markTwo(); await btn('Archive to sibling').click();
await page.waitForFunction(() => document.getElementById('message').textContent.includes('Acted on 2 entries'));
const t2 = await page.evaluate(() => document.getElementById('editor').value);
ok(/\* Archive\s+:ARCHIVE:/.test(t2) && /\*\* TODO One/.test(t2) && /\*\* TODO Two/.test(t2), 'archive to sibling moves both under an Archive heading');
await page.locator('.sheet.agenda .head button.dismiss').click();
await page.fill('#editor', '* TODO One\n* TODO Two\n* NEXT Three\n');
await markTwo(); await btn('Refile').click(); await btn('NEXT Three').click();
await page.waitForFunction(() => document.getElementById('message').textContent.includes('Acted on 2 entries'));
const t3 = await page.evaluate(() => document.getElementById('editor').value);
ok(t3 === '* NEXT Three\n** TODO One\n** TODO Two\n', `refile puts the marked entries under the target in order (${JSON.stringify(t3)})`);
await page.locator('.sheet.agenda .head button.dismiss').click();
await page.fill('#editor', '* TODO One\nSCHEDULED: <2026-03-02 Mon>\n* TODO Two\nSCHEDULED: <2026-03-10 Tue>\n* NEXT Three\n');
await markTwo(); await btn('Schedule').click();
await page.keyboard.type('++2d'); await page.keyboard.press('Enter');
await page.waitForFunction(() => document.getElementById('message').textContent.includes('Acted on 2 entries'));
const t4 = await page.evaluate(() => document.getElementById('editor').value);
ok(/One\nSCHEDULED: <2026-03-04 Wed>/.test(t4) && /Two\nSCHEDULED: <2026-03-12 Thu>/.test(t4), `bulk schedule with ++2d moves each entry's own date (${JSON.stringify(t4)})`);
// the letters of B, the marks kept with p, and a function (conformance 0.1.252 ag-*)
await page.locator('.sheet.agenda .head button.dismiss').click();
await page.fill('#editor', '* TODO One\n* TODO Two\n* NEXT Three\n');
await markTwo(); await page.keyboard.press('p'); await sheet.getByRole('button', { name: /^Keep marks: on/ }).waitFor();
await page.screenshot({ path: '/tmp/bulk-menu.png' });
await page.keyboard.press('f'); await page.keyboard.type('(lambda () (org-set-property "Who" "Ann"))'); await page.keyboard.press('Enter');
await page.waitForFunction(() => document.getElementById('message').textContent.includes('Acted on 2 entries (kept marked)'));
const t5 = await page.evaluate(() => document.getElementById('editor').value);
ok(t5.match(/:Who:\s+Ann/g)?.length === 2 && /Two\n:PROPERTIES:/.test(t5), `a function runs at each marked entry (${JSON.stringify(t5)})`);
ok(await page.locator('.sheet.agenda .abar button', { hasText: 'Act on 2' }).count() === 1, 'the marks stay');
await page.locator('.sheet.agenda .abar button', { hasText: 'Act on 2' }).click(); await page.keyboard.press('+'); await page.keyboard.type('x'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
const t6 = await page.evaluate(() => document.getElementById('editor').value);
ok(/TODO One\s+:x:/.test(t6) && /TODO Two\s+:x:/.test(t6), `the marks kept are on the same entries after the lines moved (${JSON.stringify(t6)})`);
// C-u B takes dates away, and scatters over weekdays (conformance 0.1.253 ag-*)
await page.evaluate(() => { const x = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); x['view.emacsKeys'] = 'true'; localStorage.setItem('serita.settings', JSON.stringify(x)); });
const agendaKeys = async (doc, ...ks) => {
  await page.locator('.sheet.agenda .head button.dismiss').click(); await page.fill('#editor', doc);
  await page.click('#btn-view'); await btn('Agenda').click(); await page.waitForTimeout(300);
  if (!(await page.locator('.sheet.agenda .arow').count())) { await page.locator('.sheet.agenda .abar button', { hasText: 'Views' }).click(); await btn('TODO list').click(); await page.waitForTimeout(300); }
  for (const k of ks) { await page.keyboard.press(k); await page.waitForTimeout(80); }
};
const now = () => page.evaluate(() => document.getElementById('editor').value);
const dated = '* TODO One\nDEADLINE: <2026-11-27 Fri> SCHEDULED: <2026-11-26 Thu>\n* TODO Two\nSCHEDULED: <2026-11-26 Thu>\n';
await agendaKeys(dated, 'U', '*', 'Control+u', 'B', 's'); await page.waitForTimeout(300);
ok((await now()) === '* TODO One\nDEADLINE: <2026-11-27 Fri>\n* TODO Two\n', `C-u B s takes the scheduled dates away (${JSON.stringify(await now())})`);
await agendaKeys(dated, 'U', '*', 'Control+u', 'B', 'd'); await page.waitForTimeout(300);
ok((await now()) === '* TODO One\nSCHEDULED: <2026-11-26 Thu>\n* TODO Two\nSCHEDULED: <2026-11-26 Thu>\n', `C-u B d takes the deadlines away (${JSON.stringify(await now())})`);
await agendaKeys(Array.from({ length: 12 }, (_, i) => `* TODO T${i}\n`).join(''), 'U', '*', 'Control+u', 'B', 'S'); await page.keyboard.press('Control+a'); await page.keyboard.type('12'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
const daysOf = [...(await now()).matchAll(/SCHEDULED: <\S+ (\w+)>/g)].map((m) => m[1]);
ok(daysOf.length === 12 && !daysOf.some((d) => /Sat|Sun/.test(d)), `C-u B S leaves weekends out (${daysOf})`);
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
