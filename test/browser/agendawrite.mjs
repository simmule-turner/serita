// C-x C-w in the agenda, C-c a e and ? on a flagged entry (conformance 0.1.262), in headless Chrome.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}agendawrite: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
page.setDefaultTimeout(6000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
const commands = '(setq org-agenda-custom-commands \'(("w" "Week" agenda "" nil ("week.txt" "week.ics" "week.html")) ("p" "Paper" ((alltodo "")) ((ps-landscape-mode t)) ("paper.pdf")) ("o" "Open" ((alltodo "")) nil ("open.org")) ("x" "None" tags "work")))';
await page.addInitScript((c) => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true', 'org-agenda-files': '("local:f.org")', 'org-agenda-exporter-settings': "'((ps-paper-type 'a4) (ps-landscape-mode nil))", 'diary-show-holidays-flag': 'nil', 'org-agenda-custom-commands': c })); }, commands);
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const top = () => page.locator('#layer .sheet').last();
const btn = (n) => top().getByRole('button', { name: n, exact: true });
const msg = () => page.locator('#message').textContent();
const pause = (n = 300) => page.waitForTimeout(n);
const read = (name) => page.evaluate((n) => new Promise((res) => { const r = indexedDB.open('serita-local'); r.onsuccess = () => { const g = r.result.transaction('files').objectStore('files').get(n); g.onsuccess = () => { r.result.close(); res(g.result?.text ?? null); }; }; }), name);
const DOC = '* Top\n** TODO One :FLAGGED:work:\n:PROPERTIES:\n:THEFLAGGINGNOTE: call them\\nand ask\n:END:\nbody\n* TODO Two :FLAGGED:\n* TODO Three\n';
await page.fill('#editor', DOC);
await page.click('#btn-files'); await btn('Save as').click(); await top().getByLabel('File name').fill('f.org'); await btn('Save').click(); await pause(600);
const god = async (...ks) => { await page.locator('#editor').focus(); await page.keyboard.press('Escape'); for (const k of ks) await page.keyboard.press(k); await pause(500); if (await page.locator('#godpad').isVisible() && !(await page.locator('#layer .sheet').count())) await page.keyboard.press('Escape'); };

// --- C-x C-w
await god('c', 'Space', 'a', 't');
const write = async (name) => { await page.keyboard.press('Control+x'); await page.keyboard.press('Control+w'); await pause(); await top().getByLabel('File name').fill(name); };
await write('v.org'); ok(await top().locator('h2').innerText() === 'Write agenda to file', 'C-x C-w asks for a file'); await btn('Save').click(); await pause();
ok(/^Org file written to .*v\.org$/.test(await msg()), `and says what it wrote (${await msg()})`);
const org = await read('v.org');
ok(/^\* TODO One +:FLAGGED:work:\n:PROPERTIES:/.test(org ?? '') && /\* TODO Three\n$/.test(org), 'an .org file has the entries, at level 1');
await write('v.txt'); await btn('Save').click(); await pause();
ok(/^Global list of TODO items of type: ALL\n/.test(await read('v.txt') ?? ''), 'a .txt file has the view');
await write('v.txt'); await btn('Replace').click(); await pause();
ok(/exists; overwrite\?/.test(await top().innerText()), 'a file that exists is not replaced without a question'); await btn('No').click(); await pause();
ok(await msg() === 'Canceled', 'No leaves it');
await write('v.html'); await btn('Save').click(); await pause();
ok(/^HTML written to .*v\.html$/.test(await msg()) && /<span class="todo">TODO<\/span> Three/.test(await read('v.html') ?? ''), `an .html file is a page with colors (${await msg()})`);
await write('v.pdf'); await btn('Save').click(); await pause();
ok(/^PDF written to .*v\.pdf$/.test(await msg()) && /^%PDF-1\.4\n[\s\S]*\(TODO\) Tj[\s\S]*%%EOF\n$/.test(await read('v.pdf') ?? ''), `a .pdf file is a printed page (${await msg()})`);
await write('v.ps'); await btn('Save').click(); await pause();
ok(/^PostScript written to .*v\.ps$/.test(await msg()) && /^%!PS-Adobe/.test(await read('v.ps') ?? ''), 'and a .ps file is PostScript');
const web = await (await browser.newContext()).newPage(); await web.setContent(await read('v.html'));
ok(await web.locator('pre .todo').first().evaluate((e) => getComputedStyle(e).fontWeight) === '700' && /TODO Three/.test(await web.locator('pre').innerText()), 'the page opens in a browser'); await web.close();

// --- Views, Write to file
await btn('Views').click(); await pause();
ok((await top().locator('.row button').allInnerTexts()).join() === '‹ Agenda,Write to file', 'Views has Write to file beside the way back');
await btn('Write to file').click(); await pause();
ok(/\.html, \.pdf, \.ps/.test(await top().locator('.hint').innerText()) && (await top().locator('.row button').allInnerTexts()).join() === '‹ Views,Save', 'the sheet says what a name gives, and has a way back');
await btn('‹ Views').click(); await pause(); ok(await top().locator('h2').innerText() === 'Views', '‹ Views goes back');
await btn('Write to file').click(); await pause(); await top().getByLabel('File name').fill('touch.html'); await btn('Save').click(); await pause();
ok(/TODO<\/span> Three/.test(await read('touch.html') ?? '') && await page.locator('.sheet').count() === 1, 'Save writes the view, and the agenda is there again');
await btn('Views').click(); await pause(); await top().locator('.item', { hasText: /^Show/ }).click(); await pause();
await top().locator('.item', { hasText: /^Entry text/ }).click(); await pause(); await btn('‹ Views').click(); await pause(); await btn('Write to file').click(); await pause(700);
ok(await top().locator('h2').innerText() === 'Write agenda to file' && await page.locator('.actxl').count() > 0, 'a change made in Views shows before the file is asked for');
await btn('Dismiss').click(); await pause(); ok(await page.locator('.sheet').count() === 1, 'the x leaves the agenda');

// --- ?
await page.keyboard.press('Shift+?'); ok(await msg() === 'No linked entry at point', '? on no entry');
await page.keyboard.press('n'); await page.keyboard.press('Shift+?'); await pause();
ok(await page.locator('.apeek pre').innerText() === 'call them\nand ask', '? shows the note');
ok(/^Flagging note pushed to kill ring/.test(await msg()), 'and copies it');
await page.keyboard.press('n'); await page.keyboard.press('Shift+?'); await pause(); ok(await msg() === 'No flagging note', 'an entry without a note says so');
await page.keyboard.press('p'); await page.keyboard.press('Shift+?'); await pause(); await page.keyboard.press('Shift+?'); await pause();
ok(/Unflag and remove any flagging note\?/.test(await top().innerText()), '? again asks to take the flag away'); await btn('Yes').click(); await pause();
ok(await msg() === 'Entry unflagged' && !/FLAGGED/.test(await page.locator('.arow').first().innerText()), 'and does');
await btn('Dismiss').click(); await pause();
ok(/^\* Top\n\*\* TODO One +:work:\nbody\n/.test(await page.locator('#editor').inputValue()), 'the drawer goes with its last property');

// --- C-c a e
await god('c', 'Space', 'a', 'e'); await pause(500);
ok(/agenda \(W\d+/.test(await read('week.txt') ?? '') && /^BEGIN:VCALENDAR/.test(await read('week.ics') ?? '') && /^\* TODO One/.test(await read('open.org') ?? ''), 'C-c a e writes the views of the commands that name files');
ok(/<title>/.test(await read('week.html') ?? ''), 'a page among them');
ok(/BaseFont \/Courier-Bold/.test(await read('paper.pdf') ?? '') && /MediaBox \[0 0 842 595\]/.test(await read('paper.pdf')), 'the settings of a command and of org-agenda-exporter-settings count: A4 from one, sideways from the other');
await god('c', 'Space', 'a', 'e'); ok(/Files .*week\.txt.*open\.org.* exist; overwrite\?/.test(await top().innerText()), 'a second time it asks first');
await btn('No').click(); await pause();

// --- org-agenda-write in the Commands list
const run = async (p, n) => { await p.click('#btn-commands'); await p.keyboard.type(n); await p.waitForTimeout(200); await p.keyboard.press('Enter'); await p.waitForTimeout(700); };
await run(page, 'org-agenda-write'); ok(await top().locator('h2').innerText() === 'Write agenda to file' && await page.locator('.sheet.agenda').count() === 1, 'org-agenda-write shows the last agenda and asks for a file');
const fresh = await (await browser.newContext()).newPage(); await fresh.goto(`${base}/`); await fresh.waitForSelector('.tab.current');
await run(fresh, 'org-agenda-write'); ok(await fresh.locator('#message').textContent() === 'No agenda is open' && await fresh.locator('.sheet').count() === 0, 'and says so when there has been none');
await close(); process.exit(failed ? 1 : 0);
