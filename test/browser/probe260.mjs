// What the probe 0.1.260 showed, in the app: the agenda's own undo, a repeating task that is done, bulk dates, RET and TAB, J, the limits of the agenda menu, agenda columns,
// org-refile-keep, the widths of the column view, and editing in *Occur*. In headless Chrome.
import { start, godKeys } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}probe260: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 1000, height: 800 } })).newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
const two = (n) => String(n).padStart(2, '0'); const iso = (k = 0) => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true', 'org-agenda-files': '("local:a.org" "local:b.org")', 'diary-show-holidays-flag': 'nil', 'org-agenda-use-time-grid': 'nil', 'org-refile-settings': "(setq org-refile-targets '((nil :maxlevel . 3)) org-refile-keep t)" })); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const s = page.locator('#layer .sheet'); const b = (n) => s.last().getByRole('button', { name: n });
const { ctrl, plain, leave } = godKeys(page);
const save = async (name, text) => { await page.fill('#editor', text); await page.click('#btn-files'); await b('Save as').click(); await s.last().getByLabel('File name').fill(name); await b(/^Save$/).click(); await page.waitForTimeout(400); };
const text = () => page.locator('#editor').inputValue();
const tab = async (n) => { await page.locator('.tab .title', { hasText: n }).click(); await page.waitForTimeout(150); };
const key = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await page.waitForTimeout(170); } };
const msg = () => page.locator('#message').textContent();
const cur = () => page.evaluate(() => document.querySelector('.arow.current')?.innerText.replace(/\s+/g, ' ').trim() ?? null);
const rows = () => page.evaluate(() => [...document.querySelectorAll('.arow')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
const caret = () => page.evaluate(() => document.getElementById('editor').selectionStart);
const at = async (n) => { await page.evaluate((p) => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(p, p); }, n); };
const command = async (name) => { await page.click('#btn-commands'); await page.keyboard.type(name); await page.keyboard.press('Enter'); await page.waitForTimeout(300); };
const agenda = async () => { await command('org-agenda-list'); await page.waitForSelector('.arow'); await page.waitForTimeout(200); };
const quit = async () => { await key('q'); await page.waitForTimeout(100); };

const A = `* P [1/2]\n** TODO Water <x>\nSCHEDULED: <${iso()} 10:00 +1w>\n** DONE old\n* Alone\n`;
const B = `* TODO Bees\nSCHEDULED: <${iso()}>\n* Quiet\n`;
await save('a.org', A);
await page.click('#btn-files'); await b('New').click(); await save('b.org', B);

// --- the agenda's undo
await at(B.length); await page.keyboard.type('typed here');
await agenda();
await key('n'); await key('Control+/');
ok((await msg()) === 'No further undo information', `with nothing changed from the agenda C-/ undoes nothing (${await msg()})`);
await quit();
ok((await text()).endsWith('typed here'), 'and what was typed in the file is still there');
await agenda();
while (!/Water/.test(await cur())) await key('n');
await key('t');
ok(/DONE Water/.test(await cur()), `a repeating task that was done shows it on its line (${await cur()})`);
while (!/Bees/.test(await cur())) await key('ArrowDown');
await key('Control+/');
ok((await msg()) === 'Undo', 'C-/ on a row of another file undoes the change');
await quit();
ok((await text()).endsWith('typed here'), 'the other file stays as it is');
await tab('a.org');
ok((await text()) === A, 'the task is as it was');
await agenda(); while (!/Water/.test(await cur())) await key('n');
await key('t'); await quit();
ok(/^\* P \[1\/2\]/.test(await text()), `the counter above does not count it as done (${(await text()).split('\n')[0]})`);
await at((await text()).length); await page.keyboard.type('later');
await agenda(); await key('n', 'Control+/');
ok(/a\.org was edited since/.test(await msg()), `an edit made since keeps the file as it is (${await msg()})`);
await quit();
ok((await text()).endsWith('later'), 'with the edit in it');
await page.fill('#editor', A);

// --- priority, bulk dates
await agenda(); while (!/Water/.test(await cur())) await key('n');
await key(','); await page.waitForTimeout(200); await key('a'); await page.waitForTimeout(200);
if (!/\[#A\]/.test(await cur() ?? '')) { const c = s.last().getByRole('button', { name: /^A\b/ }).first(); if (await c.count()) await c.click(); await page.waitForTimeout(300); }
ok(/\[#A\] Water/.test(await cur()), `a priority shows on the row at once (${await cur()})`);
await key('m', 'B', 's'); await page.keyboard.type('+3'); await key('Enter'); await page.waitForTimeout(300);
await quit();
ok(new RegExp(`SCHEDULED: <${iso(3)} \\w+ \\+1w>`).test(await text()), `a bulk date keeps the repeater (${(await text()).split('\n')[2]})`);
await page.fill('#editor', A);

// --- RET, TAB, J
await agenda(); while (!/Water/.test(await cur())) await key('n');
await key('Enter'); await page.waitForTimeout(300);
ok((await caret()) === A.indexOf(`<${iso()}`), 'RET goes to the timestamp');
await agenda(); while (!/Water/.test(await cur())) await key('n');
await key('Tab'); await page.waitForTimeout(300);
ok((await caret()) === A.indexOf('Water'), 'TAB goes to the title');
await agenda(); while (!/Water/.test(await cur())) await key('n');
await key('I'); while (!/Bees/.test(await cur())) await key('ArrowDown');
await key('J');
ok(/Water/.test(await cur() ?? ''), 'J goes to the line of the clocked entry');
await key('X');

// --- agenda columns
await key('Control+c', 'Control+x', 'Control+c'); await page.waitForTimeout(300);
ok((await s.last().innerText()).startsWith('Agenda columns') && (await page.locator('.cvt tbody tr').count()) === (await rows()).length, 'C-c C-x C-c shows the entries in columns');
await key('q');
ok((await page.locator('.sheet.agenda').count()) === 1, 'q goes back to the agenda');
await quit();

// --- the limits of the agenda menu
await tab('a.org'); await at(A.indexOf('Water'));
await command('org-agenda');
await key('<', 'a'); await page.waitForTimeout(400);
ok((await rows()).length > 0 && !(await rows()).some((r) => /Bees/.test(r)), '< limits the next view to the file');
await quit();
await agenda();
ok((await rows()).some((r) => /Bees/.test(r)), 'and the one after it has all files again');
await quit();

// --- org-refile-keep
await tab('a.org'); await page.fill('#editor', '* One\n** Kid\n* Two\n'); await at(9);
await command('org-refile'); await page.waitForTimeout(200); await s.last().locator('.item', { hasText: 'Two' }).first().click(); await page.waitForTimeout(300);
ok((await text()) === '* One\n** Kid\n* Two\n** Kid\n', `org-refile-keep leaves the entry (${JSON.stringify(await text())})`);

// --- the column view
await page.fill('#editor', '#+COLUMNS: %10ITEM %TODO %Done{X/}\n* TODO A\n** TODO B\n:PROPERTIES:\n:Done: [ ]\n:END:\n'); await at(50);
await command('org-columns'); await page.waitForSelector('.cvt');
await key('>'); ok(/^#\+COLUMNS: %11ITEM /.test(await text()), `> writes the width (${(await text()).split('\n')[0]})`);
await key('ArrowDown', 'ArrowRight', 'ArrowRight', 'n'); ok(/:Done: +\[X\]/.test(await text()), 'n checks a box column');
await key('ArrowLeft', 'n'); ok(/^\*\* DONE B/m.test(await text()), 'n goes to DONE');
await key('n'); ok(/^\*\* B/m.test(await text()), 'and then to no state');
await key('q');

// --- *Occur*
await page.fill('#editor', 'milk one\nnone\nmilk two\n'); await at(0);
await command('occur'); await page.keyboard.type('milk'); await key('Enter');
await page.locator('#editor').focus(); await key('n', 'e');
await page.keyboard.press('End'); await page.keyboard.type(' more');
await ctrl('c'); await ctrl('c'); await leave();
ok(/^%.*(Occur)/.test(await page.locator('#modeline').textContent()), 'C-c C-c makes the list read-only again');
await tab('a.org');
ok((await text()) === 'milk one more\nnone\nmilk two\n', `e in *Occur* edits the lines in their file (${JSON.stringify(await text())})`);
await close();
process.exit(failed ? 1 : 0);
