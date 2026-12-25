// the agenda's bulk TODO state does what org-todo does for each entry (Emacs 30.1, conformance 0.1.193 and 0.1.194): CLOSED, the State line a log marker asks for, and a repeating entry moving on.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}bulkstate: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: new RegExp(`^${n}(?: \\S)?$`) });
await page.fill('#editor', '#+TODO: TODO(t!) NEXT | DONE(d!)\n* TODO One\n* TODO Two\n* NEXT Three\n');
await page.click('#btn-files'); await btn('Save as').click(); await sheet.getByLabel('File name').fill('b.org'); await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote'));
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); s['org-agenda-files'] = '("b.org")'; s['org-log-done'] = 'time'; localStorage.setItem('serita.settings', JSON.stringify(s)); });
await page.reload(); await page.waitForSelector('.tab.current');
const markTwo = async () => {
  await page.click('#btn-view'); await btn('Agenda').click();
  await page.locator('.sheet.agenda .abar button', { hasText: 'Views' }).click(); await btn('TODO list').click(); await page.waitForTimeout(300);
  await page.locator('.sheet.agenda .abar button', { hasText: 'Mark' }).click();
  await page.locator('.sheet.agenda .arow').nth(0).click(); await page.locator('.sheet.agenda .arow').nth(1).click();
  await page.locator('.sheet.agenda .abar button', { hasText: 'Act on 2' }).click();
};
await markTwo(); await btn('TODO state').click(); await btn('DONE').click();
await page.waitForFunction(() => document.getElementById('message').textContent.includes('Acted on 2 entries'));
const t = await page.evaluate(() => document.getElementById('editor').value);
ok(/\* DONE One\nCLOSED: \[[^\]]+\]\n- State "DONE"\s+from "TODO"/.test(t) && /\* DONE Two\nCLOSED: \[[^\]]+\]\n- State "DONE"\s+from "TODO"/.test(t), `both entries get CLOSED and the State line (${JSON.stringify(t.slice(0, 200))})`);
await page.locator('.sheet.agenda .head button.dismiss').click();
await page.fill('#editor', '#+TODO: TODO NEXT | DONE\n* TODO One\nSCHEDULED: <2026-03-02 Mon +1d>\n* TODO Two\n');
await markTwo(); await btn('TODO state').click(); await btn('DONE').click();
await page.waitForFunction(() => document.getElementById('message').textContent.includes('Acted on 2 entries'));
const t2 = await page.evaluate(() => document.getElementById('editor').value);
ok(/\* TODO One\nSCHEDULED: <2026-03-03 Tue \+1d>\n:PROPERTIES:\n:LAST_REPEAT: \[/.test(t2) && /\* DONE Two\nCLOSED:/.test(t2), `a repeating entry moves on and the other is done (${JSON.stringify(t2.slice(0, 220))})`);
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
if (failed) process.exit(1);
