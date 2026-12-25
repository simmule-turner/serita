// What the probe 0.1.261 showed, in the app: the agenda's undo after another key, the highlighted entry after a filter, y and n in a question, agenda columns with sums, the column
// view of an entry and of the file, the keys of the list of tabs, g in *Occur* and the C-u forms of capture. In headless Chrome.
import { start, godKeys } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}probe261: ${m}`); if (!c) failed++; };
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
/** Highlights the first entry whose row holds the text. */
const to = async (t) => { for (let i = 0; i < 12 && !(await cur())?.includes(t); i++) await key('p'); for (let i = 0; i < 12 && !(await cur())?.includes(t); i++) await key('n'); };
const rows = () => page.evaluate(() => [...document.querySelectorAll('.arow')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
const caret = () => page.evaluate(() => document.getElementById('editor').selectionStart);
const at = async (n) => { await page.evaluate((p) => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(p, p); }, n); };
const command = async (name) => { await page.click('#btn-commands'); await page.keyboard.type(name); await page.keyboard.press('Enter'); await page.waitForTimeout(300); };
const agenda = async () => { await command('org-agenda-list'); await page.waitForSelector('.arow'); await page.waitForTimeout(200); };
const quit = async () => { await key('q'); await page.waitForTimeout(100); };

const A = `#+COLUMNS: %25ITEM %TODO %Effort{:}\n* P [1/2]\n** TODO Water <x>\nSCHEDULED: <${iso()} 10:00 +1w>\n:PROPERTIES:\n:Effort_ALL: 0:15 0:30\n:Effort:   0:30\n:END:\n** DONE old\n* Alone\n`;
const B = `* TODO Bees\nSCHEDULED: <${iso()}>\n* Quiet\n`;
await save('a.org', A);
await page.click('#btn-files'); await b('New').click(); await save('b.org', B);

// --- the agenda: undo after another key, the highlighted entry after a filter, y and n
await tab('a.org'); await agenda();
await to('Water');
await key('+'); await key('Control+/'); ok((await text()) === A && (await msg()) === 'Undo', 'C-/ takes the priority back');
await key('ArrowDown', 'Control+/'); ok((await msg()) === 'Redo' && /\[#[AB]\] Water/.test(await text()), `after another key C-/ does it again (${await msg()})`);
ok(/Water/.test(await cur()), `and the highlight is on the entry that changed (${await cur()})`);
await key('Control+/'); ok((await msg()) !== 'Redo', 'a second C-/ in a row goes further back');
await to('Bees');
await key('<'); ok(/Bees/.test(await cur()) && !(await rows()).some((r) => /Water/.test(r)), `a filter leaves the entry highlighted (${await cur()})`);
await key('|'); ok(/Bees/.test(await cur()), 'and so does taking it away');
await key('l'); ok(/Bees/.test(await cur()), 'and log mode'); await key('l');
await to('Water');
await key('Control+k'); ok((await s.last().innerText()).startsWith('Delete entry'), 'C-k asks');
await key('n'); await page.waitForTimeout(150); ok((await rows()).some((r) => /Water/.test(r)) && (await s.count()) === 1, 'n is No');
await key('Control+k', 'y'); await page.waitForTimeout(250); ok(!(await rows()).some((r) => /Water/.test(r)), 'y is Yes');
await key('Control+/'); await quit();
await tab('a.org'); await page.fill('#editor', A);
await command('org-todo-list'); await page.waitForSelector('.arow');
await to('Water');
await key('t'); ok(/TODO Water/.test(await cur()), `in the TODO list a repeating task reads TODO again (${await cur()})`);
await quit(); await tab('a.org'); await page.fill('#editor', A);

// --- the agenda's columns
await agenda(); await to('Water');
await key('Control+c', 'Control+x', 'Control+c'); await page.waitForTimeout(300);
const cells = () => page.evaluate(() => [...document.querySelectorAll('.cvt tbody tr')].map((r) => [...r.cells].map((c) => c.textContent)));
const first = await cells();
ok(first[0][2] === '0:30' && first[0][1] === '' && first.some((r) => r[0] === 'Water' || r[0].startsWith('Water')), `each day has a row of sums (${JSON.stringify(first[0])})`);
await key('ArrowRight', 'ArrowRight', '1'); await page.waitForTimeout(250);
ok((await cells())[0][2] === '0:15', `1 puts the first allowed value, and the sum follows (${JSON.stringify((await cells())[0])})`);
await key('ArrowUp', 'ArrowUp', 'ArrowUp', 'n'); ok((await msg()) === 'Command not allowed in this line', `a row of sums cannot be changed (${await msg()})`);
await key('q'); await quit();

// --- column view: the entry at the cursor, or the file
await tab('a.org'); await page.fill('#editor', A); await at(A.indexOf('Water'));
await key('Escape', 'c', 'x', 'c'); await page.waitForTimeout(300);
ok((await cells()).length === 1, `on a heading the column view has that entry (${(await cells()).length})`);
await key('q'); await command('org-columns-file'); ok((await cells()).length === 4, `the whole file has all of them (${(await cells()).length})`);
await key('q');

// --- the list of tabs
await command('list-buffers'); const list = async () => (await text()).split('\n').slice(1).filter(Boolean);
await page.keyboard.press('Shift+<'); await key('s');
ok(/^. ?S|^..S/.test((await list())[0]), `s marks a tab to be saved (${(await list())[0]})`);
await key('m'); ok((await list())[1].startsWith('>'), `and moves down; m marks with > (${(await list())[1]})`);
await key('U'); ok(!(await list()).some((l) => /^[>D]|^..S/.test(l)), 'U takes every mark away');
const top = (await list())[0]; await page.keyboard.press('Shift+<'); await key('b'); ok((await list()).at(-1).slice(4) === top.slice(4) && (await msg()) === 'Buffer buried.', `b moves a tab to the end (${await msg()})`);
await page.keyboard.press('Shift+<'); await key('S'); const names = (await list()).map((l) => l.slice(4, 23).trim());
await key('T'); ok((await msg()) === 'Showing only file-visiting buffers.' && (await list()).length === 2, `T lists the files only (${(await list()).length} of ${names.length})`);
await key('T');
await key('q');

// --- *Occur*: g, and a replacement the list refuses
await page.fill('#editor', 'some milk\nno\n'); await at(0);
await key('Alt+s', 'o'); await page.keyboard.type('milk'); await key('Enter');
await key('n', 'g');
ok(/^Searched 1 buffer; \d+ match/.test(await msg()), `g searches again (${await msg()})`);
await key('q');

// --- C-M-h with a negative count
const D = '* A\n\npara one\n\npara two\n'; await page.fill('#editor', D); await at(D.indexOf('two'));
await key('Control+u', '-', '2', 'Control+Alt+h');
ok((await caret()) === D.indexOf('para one') - 1, `C-u -2 C-M-h takes in the paragraph before (${await caret()})`);

// --- captures: C-u, C-u 0, C-u C-c C-c and C-u C-u
await page.evaluate(() => { const x = JSON.parse(localStorage.getItem('serita.settings')); x['org-capture-templates'] = '(setq org-capture-templates \'(("k" "K" entry (file+headline "local:b.org" "Quiet") "* E %^{P}p%?")))'; localStorage.setItem('serita.settings', JSON.stringify(x)); });
await page.goto(`${base}/LICENSE`).catch(() => {}); await page.goto(`${base}/`); await page.waitForSelector('.tab.current'); await page.waitForTimeout(400);
await tab('b.org'); await page.fill('#editor', B); await tab('a.org'); await page.fill('#editor', '* Top\nxy\n');
const god = async (...ks) => { await key('Escape', ...ks); await page.waitForTimeout(250); };
await at(3); await god('u', 'c', 'Space', 'c'); await key('k'); await page.waitForTimeout(300);
ok(/b\.org/.test(await page.locator('.tab.current').textContent()) && (await text()).slice(await caret()).startsWith('* Quiet'), 'C-u C-c c goes to the target of a template');
if (await page.locator('#godpad').isVisible()) await key('Escape');
await tab('a.org'); await at(7); await god('u', '0', 'c', 'Space', 'c'); await key('k'); await page.waitForTimeout(250);
await page.keyboard.type('v'); await key('Enter'); await page.waitForTimeout(200); await page.keyboard.type('here');
await key('Control+u', 'Control+c', 'Control+c'); await page.waitForTimeout(400);
ok(/x\n\* E .*here|\*+ E here/.test(await text()) && /:P: +v/.test(await text()), `C-u 0 C-c c files at the cursor, with the property asked for (${JSON.stringify(await text())})`);
if (await page.locator('#godpad').isVisible()) await key('Escape');
await tab('b.org'); await god('u', 'u', 'c', 'Space', 'c');
ok((await msg()) === 'This is the last note stored by a capture process' && /a\.org/.test(await page.locator('.tab.current').textContent()), `C-u C-u C-c c goes to the last one (${await msg()})`);
if (failed) console.log(`${failed} failed`); await close(); process.exit(failed ? 1 : 0);
