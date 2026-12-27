// The agenda menu, refiling by typing, captures at the cursor and the keys of the column view, as conformance 0.1.259 showed them, in headless Chrome.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}emacsviews: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
page.setDefaultTimeout(8000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const templates = '(setq org-capture-templates \'(("h" "Here" entry (here) "* H %?") ("c" "Clock" entry (clock) "* C") ("i" "By ID" item (id "xy") "it %?")))';
await page.addInitScript((t) => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true', 'org-agenda-files': '("local:v.org")', 'diary-show-holidays-flag': 'nil', 'org-refile-settings': "(setq org-refile-targets '((nil :maxlevel . 3)))", 'org-capture-templates': t })); }, templates);
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const top = () => page.locator('#layer .sheet').last();
const btn = (name) => top().getByRole('button', { name, exact: true });
const value = () => page.locator('#editor').inputValue();
const caret = () => page.evaluate(() => { const e = document.getElementById('editor'); const b = e.value.slice(0, e.selectionStart).split('\n'); return `${b.length}:${b.at(-1).length}`; });
const at = async (needle, off = 0) => page.evaluate(([n, o]) => { const e = document.getElementById('editor'); e.focus(); const i = e.value.indexOf(n) + o; e.setSelectionRange(i, i); }, [needle, off]);
const msg = () => page.locator('#message').textContent();
const pause = (n = 150) => page.waitForTimeout(n);
const god = async (...ks) => { await page.keyboard.press('Escape'); for (const k of ks) await page.keyboard.press(k); await pause(250); if (await page.locator('#godpad').isVisible() && !(await page.locator('#layer .sheet').count())) await page.keyboard.press('Escape'); };
const p2 = (n) => String(n).padStart(2, '0'); const iso = (k) => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };

const DOC = `* Outer [0/0] :one:\n** TODO Inner\nSCHEDULED: <${iso(0)} 09:00 +1d>\n** DONE Own :two:\n* Plain\n<${iso(0)} 14:00>\n* Last :x:\n:PROPERTIES:\n:ID: xy\n:END:\n`;
await page.fill('#editor', DOC);
await page.click('#btn-files'); await btn('Save as').click(); await top().getByLabel('File name').fill('v.org'); await btn('Save').click(); await pause(700);

// --- refile
await at('** TODO Inner', 5);
await god('c', 'w');
ok(await top().locator('h2').innerText() === 'Refile subtree "Inner" to', 'the sheet names the subtree');
await page.keyboard.type('la');
ok((await top().locator('.item').allInnerTexts()).join() === 'Plain,Last', 'typing keeps the headings that match');
await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await pause();
ok(/\* Last +:x:\n:PROPERTIES:\n:ID: xy\n:END:\n\*\* TODO Inner/.test(await value()), 'RET takes the marked one');
ok(await caret() === '2:0', `the cursor is where the subtree was (${await caret()})`);
await god('c', 'Space', 'Alt+w');
ok(/^Copy subtree "Own" to/.test(await top().innerText()), 'C-c M-w asks where to copy');
await page.keyboard.type('plain'); await page.keyboard.press('Enter'); await pause();
ok(/^Copy to "Plain" in file/.test(await msg()) && (await value()).match(/Own/g).length === 2, `and says so: ${await msg()}`);
await page.fill('#editor', `top\n${DOC}`); await at('top'); await god('c', 'w');
ok(/^Before first headline at position 1/.test(await msg()), 'above the first heading it says where the cursor is');

// --- capture
const capture = async (key) => { await god('c', 'Space', 'c'); await page.keyboard.press(key); await pause(); };
await page.fill('#editor', '* A\nfirst second\n* B\n:PROPERTIES:\n:ID: xy\n:END:\n'); await at('second');
await capture('h'); await page.keyboard.type('x'); await btn('Save').click(); await pause();
ok((await value()).startsWith('* A\nfirst \n* H x\nsecond\n* B'), 'a capture with (here) goes in at the cursor');
await capture('i'); await page.keyboard.type('y'); await btn('Save').click(); await pause();
ok(/:END:\n- it y\n/.test(await value()), 'one with an ID goes to the entry that has it');
await capture('c');
ok(/^No running clock/.test(await msg()), 'one for the clock needs a clock');
await at('* B', 2); await god('c', 'x', 'i'); await capture('c'); ok(await page.evaluate(() => document.activeElement.selectionStart) === 0, 'a template without %? starts with the cursor at the start');
await btn('Save').click(); await pause();
ok(/\n\*\* C\n$/.test(await value()), 'and it goes under the entry with the clock');
await god('c', 'x', 'o');

// --- the agenda
await page.fill('#editor', DOC); await god('x', 's'); await pause(400);
const rows = () => page.evaluate(() => [...document.querySelectorAll('.arow')].map((r) => r.innerText.replace(/\s+/g, ' ').trim()));
await page.keyboard.press('Alt+x'); await page.keyboard.type('org-agenda'); await page.keyboard.press('ArrowDown'); for (let i = 0; i < 12 && !/Agenda menu/.test(await page.locator('#completions .on, #completions .current, #completions [aria-selected="true"]').first().innerText().catch(() => '')); i++) await page.keyboard.press('ArrowDown');
await page.keyboard.press('Enter'); await pause(300);
ok((await top().locator('.item .meta').allInnerTexts()).join('') === 'atTmMsS/?#CeOff *n<', `the menu has Emacs's keys (${(await top().locator('.item .meta').allInnerTexts()).join('')})`);
await page.keyboard.press('t'); await pause(500);
ok((await rows()).some((r) => /TODO Inner :one::$/.test(r)), `inherited tags show, two colons after them (${await rows()})`);
await page.keyboard.press('p'); ok(await msg() === 'Beginning of buffer', 'p with nothing above');
await page.keyboard.press('m'); ok(await msg() === 'Nothing to mark at point', 'm with no entry');
await page.keyboard.press('O'); await pause(); ok(await msg() === 'No running clock', 'O with no clock');
await page.keyboard.press('}'); ok(await msg() === 'Cannot manipulate query for todo-type agenda buffers', '} in the TODO list');
await page.keyboard.press('|'); await pause(300); ok(await msg() === 'All agenda filters removed', '| says the filters are gone');
await btn('Dismiss').click();
await god('c', 'Space', 'a', 'a'); await pause(300);
ok(await page.locator('.arow .acol.late').count() === 0, 'a later day of a repeating task is not marked late');
ok((await rows()).filter((r) => /9:00.*Scheduled: TODO Inner/.test(r)).length >= 1 && !(await rows()).some((r) => /Scheduled: TODO Inner/.test(r) && !/9:00/.test(r)), 'a repeating task shows its time each day');
await page.keyboard.press('}'); await pause(300); ok(/inactive timestamps as well/.test(await msg()), '} turns inactive timestamps on');
for (let i = 0; i < 6 && !/Plain/.test(await page.evaluate(() => document.querySelector('.arow.current')?.innerText ?? '')); i++) await page.keyboard.press('n');
await page.keyboard.press('>'); await pause(200); await page.keyboard.press('Home'); await page.keyboard.type('+1 '); await page.keyboard.press('Enter'); await pause(300);
await btn('Dismiss').click();
ok((await value()).includes(`* Plain\n<${iso(1)}`) && !/undefined/.test(await value()), '> changes the date of an entry');
await god('c', 'Space', 'a', 'M'); await page.keyboard.type('one'); await page.keyboard.press('Enter'); await pause(500);
ok((await rows()).join('|').includes('Inner') && !(await rows()).join('|').includes('Outer'), 'C-c a M keeps to TODO entries');
await btn('Dismiss').click();
await god('c', 'Space', 'a', 'n'); await pause(500);
ok(await page.locator('.sheet.agenda').count() === 1 && (await rows()).length >= 2, 'C-c a n shows the agenda and the TODO list');
ok(await page.locator('.asep').count() === 1 && /^=+$/.test(await page.locator('.asep').innerText()) && await page.evaluate(() => { const b = document.querySelector('.agenda .abody'); return b.scrollWidth <= b.clientWidth; }), 'with a line of = between them, no wider than the screen');
if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });
await btn('Dismiss').click();

// --- the column view
await page.fill('#editor', '* TODO A\n:PROPERTIES:\n:Effort_ALL: 0:30 1:00\n:END:\n** B\n:PROPERTIES:\n:Effort:   0:30\n:END:\n'); await at('** B');
await god('c', 'x', 'c'); await page.waitForSelector('.sheet.cv');
const heads = () => page.locator('.cv th').allInnerTexts();
await page.keyboard.press('Alt+Shift+ArrowRight'); await page.keyboard.type('Effort'); await page.keyboard.press('Enter'); await pause();
ok((await heads()).join() === 'Effort,ITEM,TODO,PRIORITY,TAGS' && (await value()).startsWith('#+COLUMNS: %Effort %25ITEM'), 'M-S-right adds a column to the left and keeps the format in the file');
await page.keyboard.press('n'); await pause(); ok(/:Effort: +1:00/.test(await value()), 'n puts the next allowed value in the cell');
await page.keyboard.press('1'); await pause(); ok(/:Effort: +0:30/.test(await value()), '1 puts the first');
await page.keyboard.press('v'); ok(await msg() === 'Value is: 0:30', 'v shows the value');
await page.keyboard.press('Alt+ArrowRight'); await pause(); ok((await value()).startsWith('#+COLUMNS: %25ITEM %Effort'), 'M-right moves the column');
await page.keyboard.press('a'); await page.keyboard.press('Control+a'); await page.keyboard.type('5:00 '); await btn('Save').click(); await pause();
ok(/:Effort_ALL: +[^\n]*5:00/.test(await value()), `a edits the allowed values where they are`);
await page.keyboard.press('Control+f'); await page.keyboard.press('Control+c'); await page.keyboard.press('Control+t'); await pause(300);
ok(/\*\* TODO B/.test(await value()), 'C-c C-t changes the state');
await page.keyboard.press('o'); await pause(); ok(await page.locator('.cv tbody tr').count() === 1, 'o shows the top entries'); await page.keyboard.press('c'); await pause();
await page.locator('.cv th').nth(4).click(); ok(await page.locator('.sheet').count() === 1, 'a tap on a title marks the column');
await page.locator('.cv th').nth(4).click(); await pause();
ok((await top().locator('.item').allInnerTexts()).map((t) => t.split('\n')[0]).join() === 'Allowed values,Move left,Move right,Insert column,Delete column', 'another one lists what can be done with it');
await page.locator('#layer .sheet').last().screenshot({ path: process.env.SHOT ?? '/tmp/serita-column.png' });
await top().locator('.item', { hasText: 'Delete column' }).click(); await btn('Yes').click(); await pause();
ok((await heads()).join() === 'ITEM,Effort,TODO,PRIORITY', 'Delete column removes it');
await page.keyboard.press('q'); await pause(); ok(await page.locator('.sheet.cv').count() === 0, 'q closes the table');
ok(errors.length === 0, `no page errors ${errors.join(' ')}`);
await close();
process.exit(failed ? 1 : 0);
