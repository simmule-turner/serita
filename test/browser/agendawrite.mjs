// C-x C-w in the agenda, C-c a e and ? on a flagged entry (conformance 0.1.262), in headless Chrome.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}agendawrite: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
page.setDefaultTimeout(6000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
const commands = '(setq org-agenda-custom-commands \'(("w" "Week" agenda "" nil ("week.txt" "week.ics" "week.html")) ("o" "Open" ((alltodo "")) nil ("open.org")) ("x" "None" tags "work")))';
await page.addInitScript((c) => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true', 'org-agenda-files': '("local:f.org")', 'diary-show-holidays-flag': 'nil', 'org-agenda-custom-commands': c })); }, commands);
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
ok(/plain text, \.org or \.ics/.test(await msg()) && await read('v.html') === null, 'an .html file is refused');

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
ok(/not \.html/.test(await msg()) && await read('week.html') === null, `and says which it cannot (${await msg()})`);
await god('c', 'Space', 'a', 'e'); ok(/Files .*week\.txt.*open\.org.* exist; overwrite\?/.test(await top().innerText()), 'a second time it asks first');
await close(); process.exit(failed ? 1 : 0);
