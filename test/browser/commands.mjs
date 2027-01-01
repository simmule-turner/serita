// The minibuffer, Find row, priorities, properties, the shifted arrows and the command palette in headless Chrome.
// Expected texts are what Emacs 29.3 gave for the same keys (cases pri-*, prop-*, todo2-*).
import { start, godKeys } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}commands: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
const lisp = async (label, text) => { await btn(label).click(); await sheet.locator('textarea').fill(text); await btn('Save').click(); };
const chip = async (label, name) => { await btn(label).click(); await sheet.getByRole('button', { name, exact: true }).click(); await btn('Save').click(); };
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn('‹ Settings').click(); await btn('Dismiss').click();
const setting = async (v) => { await page.evaluate((x) => localStorage.setItem('serita.settings', JSON.stringify(x)), v); await page.reload(); await page.waitForSelector('.tab.current'); };
const at = async (text, line) => {
  await page.fill('#editor', text);
  await page.evaluate((l) => { const e = document.getElementById('editor'); const o = e.value.split('\n').slice(0, l - 1).reduce((n, s) => n + s.length + 1, 0); e.focus(); e.setSelectionRange(o, o); }, line);
};
const text = () => page.inputValue('#editor');
const { ctrl, meta, plain, leave } = godKeys(page);
const mini = () => page.locator('#findbar .field > :is(input, textarea)');
const sel = () => page.evaluate(() => { const e = document.getElementById('editor'); return `${e.selectionStart}-${e.selectionEnd}`; });
const prompt = () => page.locator('#findbar .prompt').textContent();

// Priorities and TODO from the shifted arrows (Emacs: pri-*, todo2-*)
await at('* TODO A :work:\n', 1); await page.keyboard.press('Shift+ArrowUp');
ok((await text()) === `* TODO [#B] A${' '.repeat(58)}:work:\n`, 'S-up gives the default priority, [#B], and keeps the tags aligned');
await at('* TODO [#C] A\n', 1); await page.keyboard.press('Shift+ArrowDown');
ok((await text()) === '* TODO A\n', 'S-down past C removes the priority');
await at('#+TODO: TODO NEXT | DONE\n* DONE A\n', 2); await page.keyboard.press('Shift+ArrowLeft');
ok((await text()) === '#+TODO: TODO NEXT | DONE\n* NEXT A\n', 'S-left goes back one state');
await at('* A\nbody\n', 2); await ctrl('c'); await ctrl('t');
ok((await text()) === '* TODO A\nbody\n', 'C-c C-t on a body line changes its heading');
await at('abc\n', 1); await page.keyboard.press('Shift+ArrowRight');
ok(await page.evaluate(() => document.getElementById('editor').selectionEnd === 0) && (await page.locator('#message').textContent()).includes('org-support-shift-select'), 'off a heading, a stamp and an item S-right selects nothing and says how to turn it on (Emacs: li4-sel-*)');
await setting({ 'org-support-shift-select': 't' });
await at('abc\n', 1); await page.keyboard.press('Shift+ArrowRight');
ok(await page.evaluate(() => document.getElementById('editor').selectionEnd === 1), 'with org-support-shift-select on, S-right selects');
await setting({});

// Priority prompt (pri-set, pri-clear)
await at('* TODO A\n', 1); await ctrl('c'); await plain(',');
ok(await page.locator('#findbar .prompt').textContent() === 'Priority A-C, SPC to remove:', 'C-c , opens the priority prompt in the minibuffer');
await page.keyboard.type('B'); await page.waitForTimeout(100);
ok((await text()) === '* TODO [#B] A\n', 'the prompt sets [#B]');
await ctrl('c'); await plain(','); await page.keyboard.type(' '); await page.waitForTimeout(100);
ok((await text()) === '* TODO A\n', 'SPC removes the priority');

// Properties (prop-*)
await at('* H\nbody\n', 2); await ctrl('c'); await ctrl('x'); await page.keyboard.press(' '); await plain('p');
ok(await page.locator('#findbar .prompt').textContent() === 'Property:', 'C-c C-x p asks for the property');
await page.keyboard.type('Foo'); await page.keyboard.press('Enter'); await page.keyboard.type('bar'); await page.keyboard.press('Enter');
ok((await text()) === '* H\n:PROPERTIES:...\nbody\n', 'the property goes into a new drawer under the heading, which starts folded');
await at('* H\n:PROPERTIES:\n:Foo: bar\n:Baz: qux\n:END:\n', 1);
await page.keyboard.press('Alt+x'); await page.keyboard.type('org-delete-property'); await page.keyboard.press('Enter');
await page.keyboard.type('Foo'); await page.keyboard.press('Enter');
ok(!(await text()).includes('Foo') && (await text()).includes('PROPERTIES'), 'M-x org-delete-property removes the property and keeps the drawer');

// M-x
await page.keyboard.press('Alt+x'); await page.keyboard.type('tags');
ok((await page.locator('#completions .choice').count()) >= 1, 'M-x lists matching commands as you type');
await page.keyboard.press('Escape');
ok(await page.locator('#findbar').isHidden() && await page.locator('#completions').isHidden(), 'Escape closes the minibuffer');

// Find row
await at('plant Plant\n', 1); await page.click('#btn-find');
const box = await page.locator('#findbar button').first().boundingBox();
ok(Math.round(box.width) === 36 && Math.round(box.height) === 36, 'the Find buttons are 36 px');
await page.keyboard.type('zzz');
ok(await page.locator('#findbar .prompt').textContent() === 'Failing I-search:', 'a failing search says so in the prompt');
await mini().fill('plant');
ok(await page.locator('#findbar .prompt').textContent() === 'I-search:', 'a hit shows the plain prompt');
await page.keyboard.press('Escape');

// C-s and C-r start a search from the keyboard; the cancel button goes back to where it began
await at('one two one two one\n', 1);
await page.evaluate(() => { const e = document.getElementById('editor'); e.setSelectionRange(8, 8); });
await page.keyboard.press('Control+s'); await page.keyboard.type('one');
ok(await page.locator('#findbar .prompt').textContent() === 'I-search:', 'C-s opens Find');
await page.keyboard.press('Control+s');
await page.getByLabel('Cancel search').click();
ok(await page.evaluate(() => { const e = document.getElementById('editor'); return e.selectionStart === 8 && e.selectionEnd === 8; }), 'cancelling returns the cursor to where the search began');
await page.keyboard.press('Control+r'); await page.keyboard.type('two');
ok(await page.locator('#findbar .prompt').textContent() === 'I-search backward:', 'C-r opens a backward search');
ok(await page.evaluate(() => { const e = document.getElementById('editor'); return e.selectionStart === 4; }), 'C-r finds the match before the cursor');
await page.keyboard.press('Escape');

// Emacs's editing keys work in the field of a question: C-a, M-d, C-e, C-y, C-t, M-u, C-SPC with C-w
await at('zzz\n', 1);
await page.keyboard.press('Alt+%'); await page.keyboard.type('abc def');
await page.keyboard.press('Control+a'); await page.keyboard.press('Alt+d');
ok(await mini().inputValue() === ' def', 'C-a goes to the start and M-d kills the word after it');
await page.keyboard.press('Control+e'); await page.keyboard.press('Control+y');
ok(await mini().inputValue() === ' defabc', 'C-y yanks what M-d killed');
await page.keyboard.press('Control+t');
ok(await mini().inputValue() === ' defacb', 'C-t swaps the characters around point');
await page.keyboard.press('Alt+b'); await page.keyboard.press('Alt+u');
ok(await mini().inputValue() === ' DEFACB', 'M-b and M-u uppercase the word');
await page.keyboard.press('Control+a'); await page.keyboard.press('Control+f'); await page.keyboard.press('Control+Space'); await page.keyboard.press('Alt+f'); await page.keyboard.press('Control+w');
ok(await mini().inputValue() === ' ', 'C-SPC, M-f and C-w cut the region');
await page.keyboard.press('Control+w');
ok(await mini().inputValue() === ' ', 'C-w without a region changes nothing');
await page.keyboard.press('Escape');

// Letters from an on-screen keyboard arrive as an Unidentified key press (code 229) and then typed text: after a prefix they are chords
const soft = (c) => page.evaluate(() => document.getElementById('editor').dispatchEvent(new KeyboardEvent('keydown', { key: 'Unidentified', keyCode: 229, bubbles: true, cancelable: true }))).then(() => page.keyboard.insertText(c));
await at('ab\ncd\n', 1);
await page.keyboard.press('Alt+g'); await soft('g');
ok(await mini().isVisible(), 'a letter typed after M-g is the key chord M-g g');
await page.keyboard.press('Escape');

// The debug log shows what the keyboard sends
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/^Debug/).click(); await sheet.getByLabel('Keys').check(); ok((await sheet.locator('.debugnote').textContent()).startsWith('Ticking an item includes it in the log.'), 'the note is the same whatever is ticked'); await btn('‹ Settings').click(); await btn('Dismiss').click();
await at('x\n', 1); await page.keyboard.press('Control+e');
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/^Debug/).click(); 
const logged = await page.locator('.debuglogtext').textContent();
ok(logged.includes('keydown') && logged.includes('chord C-e run end-of-line'), 'the debug log lists key events and the chord they became');
ok(await btn('Copy').count() === 1 && await btn('Clear').count() === 1, 'the log can be copied and cleared');
ok(logged.includes(' key keydown') && !/ (sync|export|github) /.test(logged), 'only what is ticked is recorded, each line with its kind');
await sheet.getByLabel('Last lines').selectOption('25'); ok((await page.locator('.debuglogtext').textContent()).split('\n').length <= 25, 'Last lines limits how many lines show');
await sheet.getByLabel('Keys').uncheck(); ok((await page.locator('.debuglogtext').textContent()).includes('keydown') && (await btn('Copy').isEnabled()), 'taking the tick away keeps the lines');
const tallLog = (await sheet.boundingBox()).height; await sheet.getByRole('tab', { name: 'Immediate' }).click();
ok(Math.abs((await sheet.boundingBox()).height - tallLog) < 2 && (await btn('Clear').count()) === 0 && (await sheet.getByLabel('Last lines').count()) === 0 && (await btn('Copy').isDisabled()), `Immediate is as tall and has nothing to clear or copy yet (${tallLog}, ${(await sheet.boundingBox()).height})`);
await sheet.getByRole('tab', { name: 'Logging' }).click(); await btn('Clear').click(); ok((await page.locator('.debuglogtext').textContent()) === '(nothing recorded yet)' && (await btn('Clear').isDisabled()), 'Clear empties the log');
await btn('‹ Settings').click(); await btn('Dismiss').click();

// Settings: one search over every setting, the Emacs sections, new rows, Appearance and Debugging
await page.click('#btn-menu'); await btn('Settings').click();
const top = await sheet.textContent();
ok(['GitHub', 'WebDAV', 'Emacs', 'Appearance', 'Debug', 'Settings file'].every((n) => top.includes(n)) && !top.includes('Key event log') && !top.includes('Tool row') && !top.includes('Restore open files'), 'Settings lists GitHub, WebDAV, Emacs, Appearance, Debugging and the settings file; the rest moved into them');
ok((await sheet.getByRole('searchbox', { name: 'Search settings' }).count()) === 1, 'Settings has a search field');
const find = (q) => sheet.getByRole('searchbox', { name: 'Search settings' }).fill(q);
await btn(/\d+ settings/).click();
ok((await sheet.getByPlaceholder('Search settings and commands').count()) === 1, 'the Emacs screen has a search field for its settings and the commands');
const secs = await sheet.locator('.sec').allTextContents();
ok(JSON.stringify(secs) === JSON.stringify(['Agenda and calendar', 'Agenda entries', 'Agenda line', 'Agenda opening', 'Agenda TODO list', 'Agenda views', 'Alerts', 'Attachments', 'Babel', 'Capture, refile and archive', 'Column view', 'Dates', 'Export', 'Export: ASCII', 'Export: General', 'Export: HTML', 'Export: LaTeX', 'Headings and folding', 'iCalendar', 'Keys and editing', 'Links and footnotes', 'Lists', 'Properties', 'Startup', 'Sun and weather', 'Tables', 'Tasks and logging', 'You']), 'Settings, Emacs groups its rows in sections');
const em = await sheet.textContent();
ok(['When a task is done', 'When rescheduled', 'When a deadline changes', 'Shift-selection', 'Restore open files on start'].every((n) => em.includes(n)) && !em.includes('Wrap table cells') && !em.includes('Tool row'), 'Settings, Emacs has the new rows and not the appearance ones');
await btn('‹ Settings').click();
await find('org-log');
ok(!(await btn(/^GitHub/).isVisible()) && !(await btn(/^Debug/).isVisible()) && (await sheet.locator('.sec').first().boundingBox()).y - (await sheet.getByRole('searchbox').boundingBox()).y < 60, 'while searching, the normal Settings rows are gone and the results start under the field');
ok((await sheet.locator('.item:visible').count()) === 37 && (await sheet.locator('.sec').allTextContents()).join() === 'Emacs · Agenda opening,Emacs · Tasks and logging', 'search finds rows by their Emacs variable name, under the screen and section they are in');
await find('org log done'); ok((await sheet.locator('.item:visible').count()) === 6, 'hyphens in a name count as spaces');
await find('shift arrow'); ok((await sheet.locator('.item:visible').count()) === 1 && (await btn(/Shift-selection/).count()) === 1, 'search matches other words a setting goes by');
await find('org-tags-column'); ok((await btn(/Tag column/).count()) === 1, 'Tag column is found by org-tags-column');
await find('org-table-widget-zebra'); ok((await sheet.locator('.sec').allTextContents()).join() === 'Appearance · Tables' && (await btn(/Stripe table rows/).count()) === 1, 'search reaches Appearance rows by their variable');
await find('token'); ok((await sheet.locator('.sec').allTextContents()).join() === 'GitHub' && (await btn(/Access token/).count()) === 1, 'search finds the GitHub token field');
await find('keyboard'); ok((await btn(/Debug log/).count()) === 1, 'search finds the debug log by the word keyboard');
await find('zzzz'); ok((await sheet.textContent()).includes('No setting matches'), 'a search with no match says so');
await find('shift');
await chip(/Shift-selection/, 'On');
ok((await btn(/Shift-selection/).textContent()).includes('On') && (await sheet.getByRole('searchbox').inputValue()) === 'shift', 'an On/Off row changes through its Lisp screen and the search stays');
await chip(/Shift-selection/, 'Off');
await find('deadline'); await btn(/When a deadline changes/).click();
ok((await sheet.locator('.chips .chip').allTextContents()).join() === 'Off,Time,Note' && (await sheet.locator('textarea').inputValue()) === '(setq org-log-redeadline nil)', 'When a deadline changes shows its Lisp and offers Off, Time and Note');
await btn('Note').click(); await btn('Save').click();
ok((await btn(/When a deadline changes/).textContent()).includes('Note') && (await sheet.getByRole('searchbox').inputValue()) === 'deadline', 'the choice is kept and the search stays');
await chip(/When a deadline changes/, 'Off');
await find('');
await btn(/^Appearance/).click();
const ap = await sheet.textContent();
ok(['Tool row in the Emacs view', 'Tool row in the Document view', 'Wrap table cells', 'Table width', 'Stripe table rows'].every((n) => ap.includes(n)), 'Appearance has the tool rows and the table settings');
await btn(/Table width/).click(); ok((await btn('‹ Appearance').count()) === 1, 'Table width goes back to Appearance');
await btn('‹ Appearance').click(); await btn('‹ Settings').click();
await btn(/^Debug/).click();
ok((await sheet.locator('.tick').allTextContents()).join() === 'Export,GitHub,Keys,Sync' && (await sheet.locator('.tick input:checked').count()) === 0 && (await btn('Clear').count()) === 1 && (await btn('Copy').count()) === 1 && (await sheet.locator('.debuglogtext').count()) === 1 && (await sheet.getByLabel('Last lines').locator('option').count()) === 4, 'Logging has a box for each log and the number of lines');
ok(!(await sheet.locator('.scrolltrack').isVisible()), 'the four boxes fit, so there is no scroll bar');
const debugHeight = (await sheet.boundingBox()).height;
await sheet.locator('.ticks').evaluate((g) => { for (let i = 0; i < 6; i++) g.append(g.firstChild.cloneNode(true)); g.dispatchEvent(new Event('scroll')); });
const bar = await sheet.locator('.scrolltrack').boundingBox(), ticks = await sheet.locator('.ticks').boundingBox(), boxAt = await sheet.locator('.tick').nth(1).boundingBox();
ok(bar && Math.abs(bar.x + bar.width - ticks.x - ticks.width) < 1 && boxAt.x + boxAt.width <= bar.x - 4 && (await sheet.boundingBox()).height === debugHeight, 'with ten, a scroll bar stands at the right, beside the boxes, and the sheet is as tall as before');
await page.mouse.move(bar.x + 4, bar.y + 10); await page.mouse.down(); await page.mouse.move(bar.x + 4, bar.y + 95); await page.mouse.up();
ok(await sheet.locator('.ticks').evaluate((g) => { const t = g.parentElement.querySelector('.scrolltrack div').getBoundingClientRect(), r = g.getBoundingClientRect(); return Math.abs(g.scrollTop + g.clientHeight - g.scrollHeight) < 2 && Math.abs(t.bottom - r.bottom) < 3; }), 'dragging it scrolls to the end');
ok((await sheet.locator('.debuglogtext').boundingBox()).height >= 120 && (await btn('Copy').isVisible()) && (await btn('Copy').boundingBox()).y + 44 <= 740, 'the log is a scrolling area of its own and Copy stays on screen');
const folds = () => sheet.locator('.debuglogtext').evaluate((e) => getComputedStyle(e).whiteSpace);
ok(await sheet.getByLabel('Wrap lines').isChecked() && (await folds()) === 'pre-wrap', 'long lines wrap at first');
await sheet.getByLabel('Wrap lines').uncheck(); ok((await folds()) === 'pre', 'and run on without the tick');
await sheet.getByRole('tab', { name: 'Immediate' }).click(); ok(!(await sheet.getByLabel('Wrap lines').isChecked()) && (await folds()) === 'pre' && await page.evaluate(() => JSON.parse(localStorage.getItem('serita.settings'))['view.debugWrap']) === 'false', 'in Immediate too, and it is kept');
await sheet.getByLabel('Wrap lines').check(); await sheet.getByRole('tab', { name: 'Logging' }).click();
await btn('‹ Settings').click(); await btn('Dismiss').click();

// Screens that change a setting stay where they were scrolled; the Menu leaves an open keyboard alone; the capture menu takes typed keys
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click();
await btn(/Beep on errors/).scrollIntoViewIfNeeded(); await sheet.locator('.body').evaluate((e) => { e.scrollTop += 150; });
const was = await sheet.locator('.body').evaluate((e) => e.scrollTop);
await chip(/Beep on errors/, 'Off');
const now = await sheet.locator('.body').evaluate((e) => e.scrollTop);
ok(was > 100 && Math.abs(now - was) < 2, 'Settings, Emacs stays scrolled where it was after a setting changes');
await chip(/Beep on errors/, 'On');
await btn('‹ Settings').click(); await btn('Dismiss').click();
await page.evaluate(() => document.getElementById('editor').focus());
await page.click('#btn-menu');
ok(await page.evaluate(() => document.activeElement.id) === 'editor', 'the Menu button leaves the focus, and so an open keyboard, in the editor');
await page.keyboard.press('Escape');
ok(await page.evaluate(() => document.activeElement.id) === 'editor', 'closing the Menu keeps the focus in the editor');
await at('x\n', 1);
await page.click('#btn-menu'); await btn(/Commands/).click(); await page.keyboard.type('org-capture'); await page.keyboard.press('Enter');
await page.keyboard.insertText('t');
ok((await sheet.locator('textarea').inputValue()).startsWith('* TODO ') && (await text()) === 'x\n', 'a key typed on the screen keyboard picks the capture template and is not typed into the text');
await page.locator('.sheet').last().locator('button.dismiss').click();

// Movement and search scroll the text to the cursor
const long = Array.from({ length: 200 }, (_, i) => `line ${i + 1}`).join('\n') + '\nneedle\n';
await at(long, 1);
const visible = () => page.evaluate(() => { const e = document.getElementById('editor'); const lh = parseFloat(getComputedStyle(e).lineHeight); const row = e.value.slice(0, e.selectionStart).split('\n').length - 1; const y = 10 + row * lh; const sc = document.getElementById('scroller'); return y >= sc.scrollTop && y <= sc.scrollTop + sc.clientHeight; });
await page.keyboard.press('Alt+>');
ok(await visible() && await page.evaluate(() => document.getElementById('scroller').scrollTop > 1000), 'M-> shows the end of the buffer');
await page.keyboard.press('Alt+<');
ok(await visible() && await page.evaluate(() => document.getElementById('scroller').scrollTop === 0), 'M-< shows the start of the buffer');
await page.keyboard.press('Control+s'); await page.keyboard.type('needle');
ok(await visible(), 'a search scrolls to the match');
await page.keyboard.press('Escape');

// The god-mode pad's arrows are next-line, previous-line, forward-char and backward-char
await at('long line here\nab\nlong line here\n', 1);
await page.evaluate(() => document.getElementById('editor').setSelectionRange(8, 8));
await page.keyboard.press('Escape');
const rowKey = (n) => page.locator(`#godpad button[aria-label="${{ '↓': 'Down', '→': 'Right', '←': 'Left', '↑': 'Up' }[n]}"]`).click();
const where = () => page.evaluate(() => { const e = document.getElementById('editor'); const b = e.value.slice(0, e.selectionStart).split('\n'); return `${b.length}:${b.at(-1).length}`; });
await rowKey('↓'); ok((await where()) === '2:2', 'the down arrow stops at the end of a short line');
await rowKey('↓'); ok((await where()) === '3:8', 'and keeps the goal column, as C-n does');
await rowKey('→'); await rowKey('←'); ok((await where()) === '3:8', 'the right and left arrows move one character');
await page.keyboard.press('Escape');

// The first C-g in a failing search removes the failing text (Emacs: is2-fail-g1, is2-fail-g2)
await at('one two one two one\nthree\n', 1);
await page.keyboard.press('Control+s'); await page.keyboard.type('onx');
await page.keyboard.press('Control+g');
ok(await page.locator('#findbar .field > :is(input, textarea)').inputValue() === 'on' && await page.locator('#findbar .prompt').textContent() === 'I-search:', 'the first C-g in a failing search removes the failing text');
await page.keyboard.press('Control+g');
ok(await page.locator('#findbar').isHidden(), 'a second C-g ends the search');

// Query replace (M-%): Emacs's keys y n ! q
await at('a a a a\n', 1);
await page.keyboard.press('Alt+%');
ok((await prompt()) === 'Query replace:', 'M-% asks for the text to replace');
await page.keyboard.type('a'); await page.keyboard.press('Enter');
ok((await prompt()) === 'Query replace a with:', 'then for the replacement');
await page.keyboard.type('b'); await page.keyboard.press('Enter');
ok((await prompt()) === 'Query replacing a with b: (? for help)', 'the per-match prompt is Emacs\'s');
ok(await page.evaluate(() => { const f = document.querySelector('#findbar .field').getBoundingClientRect(); const b = document.querySelector('#findbar button').getBoundingClientRect(); return b.top >= f.bottom - 1; }), 'the answer buttons sit on a row below the prompt');
await page.keyboard.press('y'); await page.keyboard.press('n'); await page.keyboard.press('y');
ok((await text()) === 'b a b a\n', 'y replaces, n skips');
await page.keyboard.press('q');
ok((await text()) === 'b a b a\n' && (await page.locator('#findbar').isHidden()), 'q stops and closes the row');
await at('a a a\n', 1);
await page.keyboard.press('Alt+%'); await page.keyboard.type('a'); await page.keyboard.press('Enter'); await page.keyboard.type('b'); await page.keyboard.press('Enter');
await page.locator('#findbar button[aria-label="Answer !"]').click();
ok((await text()) === 'b b b\n', 'the ! button replaces the rest');

// Timestamps: S-up on a stamp, C-c C-s, C-c C-d, C-c . (Emacs: ts-* cases)
await at('* TODO Pay rent\nSCHEDULED: <2026-11-30 Mon>\n', 2);
await page.evaluate(() => { const e = document.getElementById('editor'); const o = e.value.indexOf('30'); e.focus(); e.setSelectionRange(o, o); });
await page.keyboard.press('Shift+ArrowUp');
ok((await text()) === '* TODO Pay rent\nSCHEDULED: <2026-12-01 Tue>\n', 'S-up on the day of a stamp makes it the next day');
await at('* TODO Pay rent\nSCHEDULED: <2026-11-30 Mon>\n', 2);
await page.evaluate(() => { const e = document.getElementById('editor'); const o = e.value.indexOf('30'); e.focus(); e.setSelectionRange(o, o); });
await page.keyboard.press('Shift+ArrowUp');
ok((await text()) === '* TODO Pay rent\nSCHEDULED: <2026-12-01 Tue>\n', 'Shift and the arrow change the timestamp instead of selecting');
await at('* TODO Pay rent\nSCHEDULED: <2026-11-30 Mon>\n', 2);
await page.evaluate(() => { const e = document.getElementById('editor'); const o = e.value.indexOf('2026'); e.focus(); e.setSelectionRange(o, o); });
await page.keyboard.press('Shift+ArrowRight');
ok((await text()) === '* TODO Pay rent\nSCHEDULED: <2026-12-01 Tue>\n', 'S-right on a stamp moves the date a day, wherever the cursor is in it (Emacs: ts-sright-year)');
await at('* TODO Report\n', 1); await ctrl('c'); await ctrl('s');
ok((await prompt()).startsWith('SCHEDULED Date+time ['), 'C-c C-s asks for a date');
await page.keyboard.type('2026-12-01'); await page.keyboard.press('Enter');
ok((await text()) === '* TODO Report\nSCHEDULED: <2026-12-01 Tue>\n', 'the date lands on a planning line');
await at('* TODO Report\n', 1); await ctrl('c'); await ctrl('d');
await page.keyboard.type('2026-12-25'); await page.keyboard.press('Enter');
ok((await text()) === '* TODO Report\nDEADLINE: <2026-12-25 Fri>\n', 'C-c C-d sets a deadline');

// Sparse tree (C-c / r) and C-c C-c to clear its highlights
const sparseText = '* Alpha\nbody a\n** Sub\nmatch here\n* Beta\nbody b\n';
await at(sparseText, 1);
await ctrl('c'); await plain('/'); await plain('r');
ok((await prompt()) === 'Regexp:', 'C-c / r asks for a regexp');
await page.keyboard.type('MATCH'); await page.keyboard.press('Enter');
const lines = await page.evaluate(() => document.getElementById('editor').value);
ok(lines.includes('match here') && lines.includes('Sub') && !lines.includes('body a') && !lines.includes('body b'), 'only the match and the headings above it show');
await ctrl('c'); await ctrl('c');
ok(await page.locator('#hl mark').count() === 0, 'C-c C-c removes the highlights');
await at('* TODO A\n* TODO B\n* C\n', 1); await ctrl('c'); await plain('/'); await plain('t');
ok(await page.locator('#hl mark').count() === 2 && (await page.locator('#hl mark').first().textContent()) === 'TODO', 'C-c / t highlights the TODO keyword of each entry');
await page.keyboard.press('Tab');
ok(!(await page.evaluate(() => document.getElementById('editor').value)).includes('match here'), 'the first TAB folds the heading');

// A sparse tree by date: C-c / b asks for a date and keeps the entries before it
await at('* A\nSCHEDULED: <2020-01-05 Sun>\n* B\nDEADLINE: <2099-01-05 Mon>\n', 1);
await ctrl('c'); await plain('/'); await plain('b');
ok(/Date\+time \[/.test(await prompt()), 'C-c / b asks for a date');
await page.keyboard.type('2021-01-01'); await page.keyboard.press('Enter');
const byDate = await page.evaluate(() => document.getElementById('editor').value);
ok(byDate.includes('2020-01-05') && !byDate.includes('2099-01-05'), 'C-c / b shows the entries dated before the date');

// C-c . on a timestamp changes it: the prompt starts from its date, a repeater stays and a time goes
await at('* H\nMeet <2026-12-01 Tue 14:30 +1w> now\n', 2);
await page.evaluate(() => { const e = document.getElementById('editor'); const o = e.value.indexOf('2026-12-01') + 2; e.setSelectionRange(o, o); });
await ctrl('c'); await plain('.');
ok((await prompt()) === 'Date+time [2026-12-01]:', 'C-c . on a stamp starts from its date');
await page.keyboard.type('2026-12-05'); await page.keyboard.press('Enter');
ok((await page.evaluate(() => document.getElementById('editor').value)).includes('Meet <2026-12-05 Sat +1w> now'), 'the stamp is replaced, keeping its repeater');

// just after the closing bracket still edits the stamp, and a warning period stays (conformance v0.1.81: ts-after-gt, ts-warning)
await at('* H\nMeet <2026-12-01 Tue +1w -2d> now\n', 2);
await page.evaluate(() => { const e = document.getElementById('editor'); const o = e.value.indexOf('>') + 1; e.setSelectionRange(o, o); });
await ctrl('c'); await plain('.');
await page.keyboard.type('2026-12-25'); await page.keyboard.press('Enter');
ok((await page.evaluate(() => document.getElementById('editor').value)).includes('Meet <2026-12-25 Fri +1w -2d> now'), 'C-c . just after a stamp changes it and keeps repeater and warning');

// C-u C-c . on a stamp: the prompt shows its time (00:00 when it has none), the answer keeps it, a range loses its end (conformance v0.1.81: ts-cu-*)
for (const [src, shown, answer, want] of [
  ['Meet <2026-12-01 Tue 14:30> now', 'Date+time [2026-12-01 14:30]:', '2026-12-25', 'Meet <2026-12-25 Fri 14:30> now'],
  ['Meet <2026-12-01 Tue 10:00-11:00> now', 'Date+time [2026-12-01 10:00]:', '', 'Meet <2026-12-01 Tue 10:00> now'],
  ['Meet <2026-12-01 Tue +1w> now', 'Date+time [2026-12-01 00:00]:', '', 'Meet <2026-12-01 Tue 00:00 +1w> now'],
]) {
  await at(`* H\n${src}\n`, 2);
  await page.evaluate(() => { const e = document.getElementById('editor'); const o = e.value.indexOf('2026-12-01') + 2; e.setSelectionRange(o, o); });
  await ctrl('u'); await ctrl('c'); await plain('.');
  ok((await prompt()) === shown, `C-u C-c . asks ${shown}`);
  if (answer) await page.keyboard.type(answer);
  await page.keyboard.press('Enter');
  ok((await page.evaluate(() => document.getElementById('editor').value)).includes(want), `C-u C-c . gives ${want}`);
}

// A sparse tree puts the cursor on the title of the first heading (conformance 0.1.252)
await at('* A\nbody\n* B\nneedle here\n', 4);
await ctrl('c'); await plain('/'); await plain('r'); await page.keyboard.type('needle'); await page.keyboard.press('Enter');
ok(await page.evaluate(() => document.getElementById('editor').selectionStart) === 2, 'after a sparse tree the cursor is on the first heading');

// Sparse tree by tag (C-c / m): tags are inherited, so work shows Sub two but not the body lines
await at('* A :work:\nbody\n** B\nnote\n* C\nother\n', 1);
await ctrl('c'); await plain('/'); await plain('m');
ok((await prompt()) === 'Match:', 'C-c / m asks for a match');
await page.keyboard.type('work'); await page.keyboard.press('Enter');
const byTag = await page.evaluate(() => document.getElementById('editor').value);
ok(byTag.includes('** B') && !byTag.includes('note') && !byTag.includes('body'), 'headings that carry the tag, or inherit it, show; their text does not');

// Back: M-> leaves a place; the button returns to it; a long press says where it goes; C-x C-SPC does the same as a tap
for (let i = 0; i < 40 && await page.locator('#back').isVisible(); i++) await page.locator('#back').click();
await at('one\ntwo\nthree\nfour\n', 2);
ok(await page.locator('#back').isHidden(), 'Back is hidden when there is nowhere to go');
await page.keyboard.press('Alt+>');
ok(await page.locator('#back').isVisible(), 'Back shows after a jump');
const before = await sel();
await page.locator('#back').dispatchEvent('pointerdown'); await page.waitForTimeout(650); await page.locator('#back').dispatchEvent('pointerup');
ok((await page.locator('#backnote').textContent()).startsWith('Back to ') && (await page.locator('#backnote').textContent()).endsWith('line 2') && (await sel()) === before, 'a long press says where Back goes and does not go');
await page.locator('#back').click();
ok((await sel()) === '4-4' && await page.locator('#back').isHidden(), 'tapping Back returns to the place and hides the button');
await page.keyboard.press('Alt+>');
await ctrl('x'); await page.keyboard.press('Control+ ');
ok((await sel()) === '4-4', 'C-x C-SPC goes back too');
await leave();
// Effort: C-c C-x e asks and sets the Effort property (Emacs: ef-* cases)
await at('* A\n', 1);
await page.keyboard.press('Alt+x'); await page.keyboard.type('org-set-effort'); await page.keyboard.press('Enter');
await page.keyboard.type('2:00'); await page.keyboard.press('Enter');
ok((await text()) === '* A\n:PROPERTIES:...\n' && (await page.locator('#message').textContent()) === 'Effort is now 2:00', 'Set effort says so, and its new drawer is folded');
const opened = async () => { for (const k of ['Escape', 'u', 'u', 'u', 'Tab', 'Escape']) await page.keyboard.press(k); return text(); }; // C-u C-u C-u TAB shows everything
ok((await opened()) === '* A\n:PROPERTIES:\n:Effort:   2:00\n:END:\n', 'the drawer has :Effort:');
await at('* A\n', 1);
await page.keyboard.press('Alt+x'); await page.keyboard.type('org-set-effort'); await page.keyboard.press('Enter');
await page.keyboard.type('abc'); await page.keyboard.press('Enter');
ok((await text()) === '* A\n' && (await page.locator('#message').textContent()).startsWith('Invalid duration format'), 'an effort that is not a duration is refused');

// Clocking: in writes the CLOCK entry, out closes it, cancel removes it (Emacs: ck-* cases)
await at('* A\n', 1);
const run = async (cmd) => { await page.keyboard.press('Alt+x'); await page.keyboard.type(cmd); await page.keyboard.press('Enter'); };
await run('org-clock-in');
ok((await page.locator('#message').textContent()).startsWith('Clock starts at [') && /^\* A\n:LOGBOOK:\nCLOCK: \[\d{4}-\d\d-\d\d \w+ \d\d:\d\d\]\n:END:\n$/.test(await opened()), 'Clock in writes a CLOCK entry');
await run('org-clock-out');
ok((await page.locator('#message').textContent()).startsWith('Clock stopped at [') && /--\[[^\]]+\] =>  0:0[01]\n/.test(await opened()), 'Clock out records the time spent');
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await lisp(/Clock total shown/, "(setq org-clock-mode-line-total 'today)"); await sheet.getByLabel('Dismiss').click();
await at('* B\n', 1); await run('org-clock-in');
ok((await page.locator('#message').textContent()).endsWith("showing today's task time."), 'the clock-in message names the total org-clock-mode-line-total shows');
ok(/^\[0:0\d\] \(B\)$/.test(await page.evaluate(() => document.querySelector('#modeline .clock-string')?.textContent ?? '')), 'the mode line shows the clock string while a clock runs');
await page.keyboard.press('Control+End'); await run('org-clock-goto');
ok(!(await page.locator('#message').textContent()).includes('most recently'), 'org-clock-goto with a clock running goes to the clocked heading without a note');
await page.locator('#modeline .clock-string').click();
await run('org-clock-out');
ok(!(await page.evaluate(() => document.querySelector('#modeline .clock-string'))), 'the clock string leaves the mode line when the clock stops');
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await lisp(/Clock in changes state/, '(setq org-clock-in-switch-to-state "TODO")'); await sheet.getByLabel('Dismiss').click();
await at('* C\n', 1); await run('org-clock-in');
ok(/^\* TODO C\n/.test(await text()), 'clocking in gives a heading without a keyword the state org-clock-in-switch-to-state names');
await run('org-clock-out');
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await lisp(/Clock in changes state/, '(setq org-clock-in-switch-to-state nil)'); await sheet.getByLabel('Dismiss').click();
await run('org-clock-goto');
ok((await page.locator('#message').textContent()).startsWith('No running clock, this is the most recently clocked task'), 'org-clock-goto after the clock stops names the most recent task');
await run('org-clock-in'); await run('org-clock-out');
await run('org-clock-out');
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Clock total shown/).click(); await btn('Reset').click(); await sheet.getByLabel('Dismiss').click();
await at('* A\n', 1);
await at('* A\n', 1);
await run('org-clock-in'); await run('org-clock-cancel');
ok((await text()) === '* A\n' && (await page.locator('#message').textContent()) === 'Clock canceled', 'Cancel removes the clock and its drawer');
await at('* A\n', 1);
await run('org-clock-in'); await run('org-clock-out'); await run('org-clock-in-last');
ok((await page.locator('#message').textContent()).includes('Clocking back: A'), 'Clock in last clocks the heading again and says so');
await run('org-clock-modify-effort-estimate'); await page.keyboard.type('+0:30'); await page.keyboard.press('Enter');
ok((await page.locator('#message').textContent()) === 'Effort is now 0:30' && /:Effort: +0:30/.test(await opened()), 'Modifying the effort of the clocked heading adds to it');
await run('org-clock-cancel');
await at('* A\n:PROPERTIES:\n:CLOCK_INTO_DRAWER: nil\n:END:\n', 1);
await run('org-clock-in'); await run('org-clock-out');
ok(/^\* A\n:PROPERTIES:\n:CLOCK_INTO_DRAWER: nil\n:END:\nCLOCK: \[[^\]]+\]--\[[^\]]+\] =>  0:0[01]\n$/.test(await text()), 'A CLOCK_INTO_DRAWER property of nil puts the clock line under the heading');

// The agenda (View, Agenda): a week with a scheduled entry; tapping the row goes to the heading
const nowDate = new Date(); const todayStamp = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')} ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][nowDate.getDay()]} 10:00`;
await at(`* TODO Pay rent :home:\nSCHEDULED: <2999-01-01 Mon>\n* Other\n* Timed\n<${todayStamp}>\n`, 1);
// The agenda reads the agenda files: with none listed it is empty; the file is listed with C-c [ (org-agenda-file-to-front)
await page.click('#btn-files'); await btn('Save as').click(); await sheet.getByLabel('File name').fill('agenda-test.org'); await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote'));
await page.click('#btn-view'); await btn('Agenda').click();
ok((await page.locator('.sheet.agenda .arow').allInnerTexts()).filter((t) => !/^Diary/.test(t)).length === 0, 'the agenda is empty while no agenda files are listed');
await page.locator('.sheet.agenda .head button.dismiss').click();
await page.evaluate(() => document.getElementById('editor').focus());
await page.keyboard.press('Alt+x'); await page.keyboard.type('org-agenda-file-to-front'); await page.keyboard.press('Enter');
ok((await page.locator('#message').textContent()).includes('File added to front of agenda file list'), 'C-c [ lists the current file');
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click();
ok((await btn(/Agenda files/).textContent()).includes('agenda-test.org'), 'Settings shows the agenda file name, not a count');
await btn(/Agenda files/).click();
ok((await sheet.locator('textarea').inputValue()).includes('(setq org-agenda-files \'("agenda-test.org"') || (await sheet.locator('textarea').inputValue()).includes('agenda-test.org'), 'the Agenda files screen shows the Lisp list holding the file');
await sheet.locator('textarea').fill('(setq org-agenda-files nil)'); await btn('Save').click();
ok((await btn(/Agenda files/).textContent()).includes('None'), 'Saving nil takes the file off the list');
await lisp(/Agenda files/, `(setq org-agenda-files '("agenda-test.org"))`);
ok((await btn(/Agenda files/).textContent()).includes('local:agenda-test.org'), 'a file name is stored with its storage, as the init file would give it');
await btn('‹ Settings').click(); await btn('Dismiss').click();
await page.click('#btn-view'); await btn('Agenda').click();
ok(JSON.stringify((await page.locator('.sheet.agenda .abar button').allTextContents()).filter((t) => t.trim())).includes('"Day","Week","2 weeks","Month","Year"'), 'the agenda has Day, Week, 2 weeks, Month and Year');
await page.locator('.sheet.agenda .abar button', { hasText: '2 weeks' }).click();
ok(/^Fortnight-agenda/.test((await page.locator('.sheet.agenda').textContent()).trim()) || (await page.locator('.sheet.agenda .aday').count()) === 14, 'the 2 weeks span shows fourteen days');
await page.locator('.sheet.agenda .abar button', { hasText: 'Year' }).click();
ok((await page.locator('.sheet.agenda .aday').count()) >= 365, 'the Year span shows every day of the year');
await page.locator('.sheet.agenda .abar button', { hasText: /^Week$/ }).click();
// Filter and Mark on the TODO list
await page.locator('.sheet.agenda .abar button', { hasText: 'Views' }).click(); await btn('TODO list').click();
await page.locator('.sheet.agenda .abar button', { hasText: /^Filter/ }).click(); await btn(/^Tag/).click();
await page.keyboard.type('+nothing'); await page.keyboard.press('Enter');
ok(await page.locator('.sheet.agenda .arow').count() === 0 && (await page.locator('.sheet.agenda .atitlebar').textContent()).includes('[+nothing]'), 'Filter by a tag nothing has hides every row and shows the filter in the title');
await page.locator('.sheet.agenda .abar button', { hasText: /^Filter/ }).click(); await btn(/^Tag/).click();
await page.keyboard.type('+home'); await page.keyboard.press('Enter');
ok(await page.locator('.sheet.agenda .arow').count() === 1, 'Filter by +home keeps the entry with that tag');
await page.locator('.sheet.agenda .abar button', { hasText: /^Filter/ }).click();
ok(await page.locator('.sheet.agenda').count() === 1, 'the Filter sheet opens over the agenda');
await page.locator('.sheet button.dismiss').last().click();
ok(await page.locator('.sheet.agenda').count() === 1, 'closing the Filter sheet leaves the agenda as it was');
// Top headline: keep the entries under one top-level heading, then hide them
await page.locator('.sheet.agenda .abar button', { hasText: /^Filter/ }).click(); await btn(/^Top headline/).click();
await page.locator('.sheet button', { hasText: /^Pay rent.*agenda-test$/ }).last().click();
await btn(/^Show only entries/).click();
ok(await page.locator('.sheet.agenda .arow').count() === 1 && (await page.locator('.sheet.agenda .atitlebar').textContent()).includes('[+'), 'Top headline keeps the entries under one top-level heading and shows it in the title');
await page.locator('.sheet.agenda .abar button', { hasText: /^Filter/ }).click(); await btn(/^Top headline/).click();
await page.locator('.sheet button', { hasText: /^Pay rent.*agenda-test$/ }).last().click();
await btn(/^Hide entries/).click();
ok(await page.locator('.sheet.agenda .arow').count() === 0 && (await page.locator('.sheet.agenda .atitlebar').textContent()).includes('[-'), 'Hide removes the entries under that heading');
await page.locator('.sheet.agenda .abar button', { hasText: /^Filter/ }).click(); await page.locator('.sheet button', { hasText: /Clear all filters/ }).last().click();
await page.locator('.sheet.agenda .abar button', { hasText: /^Filter/ }).click(); await btn(/^Tag/).click();
await page.keyboard.type('+home'); await page.keyboard.press('Enter');
await page.locator('.sheet.agenda .abar button', { hasText: 'Mark' }).click();
await page.locator('.sheet.agenda .arow').first().click();
ok((await page.locator('.sheet.agenda .arow.marked').count()) === 1 && (await page.locator('.sheet.agenda .abar button', { hasText: 'Act on 1' }).count()) === 1, 'Mark turns a tap into a mark and counts them');
await page.locator('.sheet.agenda .abar button', { hasText: 'Act on 1' }).click();
ok(await page.locator('.sheet.agenda').count() === 1 && await page.locator('.sheet', { hasText: 'TODO state' }).count() >= 1, 'the action sheet opens over the agenda');
await page.locator('.sheet button.dismiss').last().click();
ok(await page.locator('.sheet.agenda .arow.marked').count() === 1, 'closing the action sheet leaves the agenda and its marks as they were');
await page.locator('.sheet.agenda .abar button', { hasText: 'Act on 1' }).click(); await btn('Priority').click(); await btn('A').click();
await page.waitForFunction(() => document.getElementById('message').textContent.includes('Acted on 1 entries'));
await page.locator('.sheet.agenda .abar button', { hasText: /^Filter/ }).click(); await btn('Clear all filters').click();
ok((await page.locator('.sheet.agenda .arow').first().textContent()).includes('[#A]'), 'the bulk action set the priority of the marked entry');
await page.locator('.sheet.agenda .abar button', { hasText: 'Views' }).click(); await btn('Agenda').click();
await page.locator('.sheet.agenda .head button.dismiss').click();
// The calendar: a month, a dot under today (it has an entry), the entries of the tapped day
await page.click('#btn-view'); await btn(/^Calendar/).click();
const monthName = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][nowDate.getMonth()];
ok((await page.locator('.sheet.calendar .atitlebar').textContent()) === `${monthName} ${nowDate.getFullYear()}`, 'View, Calendar shows this month');
ok(await page.locator('.sheet.calendar .day.today .marks i').count() >= 1, 'today has a marker because an agenda entry is dated today');
ok((await page.locator('.sheet.calendar .arow', { hasText: 'Timed' }).count()) >= 1, 'the entries of the selected day are listed under the month');
{ const cells = await page.locator('.sheet.calendar .day').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
  ok(new Set(cells.map((c) => Math.round(c))).size === 1, 'every calendar cell has the same height, with or without markers');
  const r = await page.locator('.sheet.calendar .arow:not(.holiday)').first().evaluate((el) => [el.querySelectorAll('.ameta .acol').length, el.children.length, el.lastElementChild.className]);
  ok(r.join() === '2,2,atitle', `a row is the category and the time, then the text (${r})`); }
await page.getByLabel('Later').click();
ok((await page.locator('.sheet.calendar .atitlebar').textContent()) !== `${monthName} ${nowDate.getFullYear()}`, 'the arrow moves to the next month');
await page.locator('.sheet.calendar .abar button', { hasText: 'Today' }).click();
await page.locator('.sheet.calendar .arow', { hasText: 'Timed' }).first().click();
ok((await page.locator('#editor').inputValue()).includes('Timed'), 'tapping an entry opens its heading');
await page.click('#back');
ok(await page.locator('.sheet.calendar').count() === 1, 'Back returns to the calendar');
await page.locator('.sheet.calendar .head button.dismiss').click();
await page.click('#btn-view'); await btn('Agenda').click();
{
  const head = async () => (await page.locator('.sheet.agenda .abody .aday').first().textContent());
  const first = await head();
  await page.keyboard.press('f');
  const later = await head();
  await page.keyboard.press('b');
  ok(later !== first && (await head()) === first, 'f moves the agenda later and b earlier, as in Emacs');
  const box = await page.locator('.sheet.agenda .abody').boundingBox();
  const swipe = async (dx, dy = 60) => { const y = box.y + dy; const x = box.x + box.width / 2; await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + 5, { steps: 4 }); await page.mouse.up(); };
  await swipe(-120);
  ok((await head()) === later, 'a swipe left moves the agenda later, like the arrow');
  await swipe(120);
  ok((await head()) === first, 'a swipe right moves it earlier');
  await swipe(-30, 2);
  ok((await head()) === first, 'a short swipe does nothing');
  ok(await page.locator('.sheet.agenda .abar button .chev').count() === 2, 'the arrows are drawn chevrons');
  await page.keyboard.press('f'); await page.keyboard.press('f');
  ok((await head()) !== first, 'two steps later leave this week');
  await page.locator('.sheet.agenda .abar button', { hasText: 'Today' }).click();
  ok((await head()) === first, 'Today returns to the span that holds today');
  await page.keyboard.press('b'); await page.keyboard.press('.');
  ok((await head()) === first, '. goes to today as well');
  ok((await page.locator('.sheet.agenda .agrid').count()) >= 7 && (await page.locator('.sheet.agenda .agrid.now').count()) === 1, 'today with a timed entry shows the time grid and the now line');
}
await page.locator('.sheet.agenda .abar button', { hasText: 'Views' }).click();
ok(await page.locator('.sheet.agenda').count() === 1 && await page.locator('.sheet', { hasText: 'TODO list' }).count() >= 1, 'the Views sheet opens over the agenda, which stays on screen');
await page.locator('.sheet button.dismiss').last().click();
ok(await page.locator('.sheet.agenda').count() === 1, 'the x on the Views sheet leaves the agenda on screen');
await page.locator('.sheet.agenda .abar button', { hasText: 'Views' }).click();
await page.keyboard.press('Escape');
ok(await page.locator('.sheet.agenda').count() === 1, 'Escape on the Views sheet leaves the agenda on screen');
await page.locator('.sheet.agenda .abar button', { hasText: 'Views' }).click();
await btn('TODO list').click();
ok((await page.locator('.sheet.agenda .atitlebar').textContent()).startsWith('Global list of TODO items'), 'Views, TODO list opens the TODO list');
await page.locator('.sheet.agenda .arow', { hasText: 'Pay rent' }).click();
ok(await page.locator('.sheet.agenda').count() === 0 && (await sel()).startsWith('0-'), 'tapping a row closes the agenda and goes to the heading');
await page.locator('#back').click();
ok(await page.locator('.sheet.agenda').count() === 1, 'Back after an agenda jump returns to the agenda');
await page.locator('.sheet.agenda .head button.dismiss').click();

// Regexp search (C-M-s, M-r)
await at('Meeting foo2 notes foo9\n', 1);
await page.keyboard.press('Alt+Control+s');
ok((await prompt()) === 'Regexp I-search:', 'C-M-s opens a regexp search');
await page.keyboard.type('foo[0-9]');
ok((await sel()) === '8-12', 'the regexp finds the first match');
await page.keyboard.press('Control+s');
ok((await sel()) === '19-23', 'C-s goes to the next regexp match');
await page.keyboard.press('Alt+r');
ok((await prompt()) === 'Failing I-search:' || (await prompt()) === 'I-search:', 'M-r switches to plain search');
await page.keyboard.press('Escape');
await page.keyboard.press('Alt+Control+s'); await page.keyboard.type('\\(x');
ok((await prompt()) === 'Failing regexp I-search:', 'an invalid regexp fails');
await page.keyboard.press('Escape');

// Emacs results (v0.1.5): search fails before it wraps, direction changes keep the match, an empty C-s recalls
await at('one two one two one\nthree\n', 1);
await page.evaluate(() => document.getElementById('editor').setSelectionRange(16, 16));
await page.keyboard.press('Control+s'); await page.keyboard.type('one');
await page.keyboard.press('Control+s');
ok((await prompt()) === 'Failing I-search:', 'C-s past the last match fails first');
await page.keyboard.press('Control+s');
ok((await prompt()) === 'Wrapped I-search:' && (await sel()) === '0-3', 'a further C-s wraps to the first match');
await page.keyboard.press('Escape');
await page.evaluate(() => document.getElementById('editor').setSelectionRange(12, 12));
await page.keyboard.press('Control+r'); await page.keyboard.type('one'); await page.keyboard.press('Control+s'); await page.keyboard.press('Enter');
ok((await sel()) === '11-11', 'C-r then C-s keeps the current match, with the cursor after it and nothing selected');
await page.evaluate(() => document.getElementById('editor').setSelectionRange(0, 0));
await page.keyboard.press('Control+s'); await page.keyboard.type('two'); await page.keyboard.press('Enter');
await page.keyboard.press('Control+s'); await page.keyboard.press('Control+s'); await page.keyboard.press('Enter');
ok((await sel()) === '15-15', 'C-s with an empty field recalls the last search and finds the next match');
await at('foo bar baz\n', 1);
await page.evaluate(() => document.getElementById('editor').setSelectionRange(8, 8));
await page.keyboard.press('Alt+ArrowLeft');
ok((await where()) === '1:4', 'M-left on plain text moves a word back');
await at('* TODO A\n', 1); await page.keyboard.press('Shift+ArrowUp');
ok((await page.locator('#message').textContent()) === 'Priority of current item set to B', 'S-up says what the priority is now');
await at('* A\n', 1); await ctrl('c'); await ctrl('t');
ok((await page.locator('#message').textContent()) === 'TODO state changed to TODO', 'C-c C-t says the new state');
await at('* TODO H\n', 1); await ctrl('c'); await plain(',');
ok((await prompt()) === 'Priority A-C, SPC to remove:', 'the priority prompt is the one Emacs shows');
await page.keyboard.press('Escape');
await at('* H\n', 1); await ctrl('c'); await ctrl('x'); await page.keyboard.press(' '); await plain('p'); await page.keyboard.type('Foo'); await page.keyboard.press('Enter');
ok((await prompt()) === 'Foo value:', 'the value prompt names the property');
await page.keyboard.press('Escape');

// Capture: templates are set as init.el writes them; Capture asks the template's questions, shows the text, and files it
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click();
ok((await btn(/Capture templates/).textContent()).includes('(setq org-capture'), 'Emacs\'s default Task template is a real setting, shown as Lisp');
await btn('‹ Settings').click(); await btn('Dismiss').click();
await page.click('#btn-menu'); await btn(/Commands/).click(); await page.keyboard.type('org-capture'); await page.keyboard.press('Enter'); await btn(/Task/).click();
ok((await sheet.locator('textarea').inputValue()).startsWith('* TODO '), 'the default Task template expands');
await btn('Save').click();
await page.waitForFunction(() => /^Captured|does not exist|Heading|Cannot/.test(document.getElementById('message').textContent));
ok((await page.locator('#message').textContent()) === 'Captured to .notes', 'the default Task template files to .notes');
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await lisp(/Capture templates/, `(setq org-capture-templates '(("t" "Todo" entry (file+headline "agenda-test.org" "Inbox") "* TODO %^{What}\\n")))`);
ok((await page.locator('#message').textContent()) === 'Capture templates saved', 'saving the templates says so');
await btn('‹ Settings').click(); await btn('Dismiss').click();
await page.click('#btn-menu'); await btn(/Commands/).click(); await page.keyboard.type('org-capture'); await page.keyboard.press('Enter');
ok((await sheet.textContent()).includes('t  Todo'), 'Capture lists the templates by key and description');
await btn(/Todo/).click();
ok((await prompt()) === 'What:', 'the template question is asked');
await page.keyboard.type('Milk'); await page.keyboard.press('Enter');
ok((await sheet.locator('textarea').inputValue()) === '* TODO Milk\n', 'the capture screen shows the expanded template');
await btn('Save').click();
await page.waitForFunction(() => /^Captured|does not exist|Heading/.test(document.getElementById('message').textContent));
ok((await page.locator('#message').textContent()) === 'Captured to agenda-test.org', 'Save files the captured text');

// Settings: GitHub and WebDAV say Configured, with the arrow, instead of showing the address
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ ...JSON.parse(localStorage.getItem('serita.settings') ?? '{}'), 'webdav.url': 'https://cloud.example.com/remote.php/dav/files/someone/a/very/long/path/to/org-files', 'webdav.username': 'someone' })));
await page.evaluate(() => localStorage.setItem('serita.secrets', JSON.stringify({ ...JSON.parse(localStorage.getItem('serita.secrets') ?? '{}'), 'webdav.password': 'pw' })));
await page.reload(); await page.waitForSelector('.tab.current');
await page.click('#btn-menu'); await btn('Settings').click();
ok((await sheet.locator('.item', { hasText: 'WebDAV' }).locator('.meta').textContent()) === 'Configured ›', 'a set-up WebDAV row says Configured');
ok((await sheet.locator('.item', { hasText: 'GitHub' }).locator('.meta').textContent()) === 'Not set up ›', 'a GitHub row that is not set up says so');
await sheet.getByLabel('Dismiss').click();

// Refile and archive: Refile lists the targets; Archive tags and archives from the command list
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click();
ok((await sheet.textContent()).includes('Refile targets') && (await sheet.textContent()).includes('Archive location'), 'Settings, Emacs lists Refile targets and Archive location');
const emacsText = await sheet.textContent();
ok(['Archive marks done', 'Archive saves', 'Refile new headings', 'Log repeats'].every((n) => emacsText.includes(n)), 'Settings, Emacs lists the archive, refile and log options');
await chip(/Log repeats/, 'Note');
ok((await btn(/Log repeats/).textContent()).includes('Note'), 'Log repeats can be set to Note');
await btn(/Archive saves/).click(); await sheet.locator('textarea').fill("(setq org-archive-save-context-info '(time bogus))"); await btn('Save').click();
ok((await sheet.textContent()).includes('bogus is not one of'), 'Archive saves refuses a name Emacs does not have and keeps the text');
await sheet.locator('textarea').fill("(setq org-archive-save-context-info '(time file))"); await btn('Save').click();
ok((await btn(/Archive saves/).textContent()).includes('time +1'), 'Archive saves keeps the names given');
await btn(/Refile targets/).click(); await btn('Save').click();
ok((await sheet.textContent()).includes('Refile targets saved'), 'saving the refile targets says so on the Emacs screen');
await sheet.getByLabel('Dismiss').click();
await page.waitForTimeout(100);
ok((await page.locator('.sheet').count()) === 0, 'the x on the Emacs screen leaves Settings at once');
await page.click('#btn-menu'); await btn(/Commands/).click(); await page.keyboard.type('org-refile'); await page.keyboard.press('Enter');
await page.waitForFunction(() => /Refile subtree|Not at a heading|No refile/.test(document.body.textContent));
const refileShown = /Refile subtree/.test(await page.locator('.sheet').first().textContent().catch(() => ''));
if (refileShown) { ok(true, 'Refile lists the targets'); await page.keyboard.press('Escape'); }
else ok(/Not at a heading/.test(await page.locator('#message').textContent()), 'Refile off a heading says so');

// Menu: Commands
await page.click('#btn-menu');
const items = await sheet.locator('.item').allTextContents();
ok(items[0].startsWith('Commands') && items[3].startsWith('Settings') && items.length === 5, 'the menu has Commands, Export, Import, Settings and Info; Capture is in the palette and on C-c c');
await btn(/Commands/).click(); await page.keyboard.type('flip');
await page.keyboard.press('Escape');
// The diary: a file of entries, shown in the calendar and the agenda when the setting is on
await at('*/*/* Every day\n', 0);
await page.click('#btn-files'); await btn('Save as').click(); await sheet.getByLabel('File name').fill('diary-test.org'); await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote'));
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click();
await lisp(/Diary file/, '(setq diary-file "diary-test.org")');
await chip(/Diary in the agenda/, 'On');
ok((await btn(/Diary in the agenda/).textContent()).includes('On') && (await btn(/Diary file/).textContent()).includes('diary-test.org'), 'Settings, Emacs sets the diary file and turns the diary on');
await sheet.getByLabel('Dismiss').click();
await page.click('#btn-view'); await btn(/^Calendar/).click();
await page.locator('.sheet.calendar .arow', { hasText: 'Every day' }).waitFor({ timeout: 3000 }).catch(() => {});
ok((await page.locator('.sheet.calendar .arow').allTextContents()).some((t) => t.includes('Diary') && t.includes('Every day')), 'the calendar lists the diary entry of the day with the category Diary');
await page.locator('.sheet.calendar .head button.dismiss').click();
// Settings: the holiday categories and whether holidays show in the agenda
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click();
ok((await btn(/^Holidays General/).textContent()).includes('General +6'), 'all seven holiday categories are on by default');
await chip(/Holidays in the agenda/, 'On');
ok((await btn(/Holidays in the agenda/).textContent()).includes('On'), 'Holidays in the agenda turns on');
await lisp(/^Holidays General/, '(setq holiday-solar-holidays nil)');
ok((await btn(/^Holidays General/).textContent()).includes('General +5'), 'a holiday category can be turned off');
await sheet.getByLabel('Dismiss').click();
// Holidays: the calendar lists them for the chosen day
await page.click('#btn-view'); await btn(/^Calendar/).click();
for (let i = 0; i < 1000 && (await page.locator('.sheet.calendar .atitlebar').textContent()) !== 'December 2026'; i++) await page.locator('.sheet.calendar [aria-label="Earlier"]').click();
await page.locator('.sheet.calendar .day:not(.other)', { hasText: /^25$/ }).click();
ok((await page.locator('.sheet.calendar .arow.holiday').allTextContents()).some((t) => t.includes('Christmas')), 'the calendar lists Christmas on December 25');
await page.locator('.sheet.calendar .day:not(.other)', { hasText: /^5$/ }).click();
ok((await page.locator('.sheet.calendar .arow.holiday').allTextContents()).some((t) => t.includes('Hanukkah')), 'the calendar lists Hanukkah on December 5, 2026');
await page.locator('.sheet.calendar .head button.dismiss').click();

// Settings, Emacs: every row is the Lisp an init file would hold, in a text box
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click();
const rowsText = await sheet.textContent();
ok(!/Custom|\d+ templates?|Top level/.test(rowsText) && (await btn(/Refile targets/).textContent()).includes('(setq org-refile-targets') && (await btn(/Local holidays/).textContent()).includes('(setq holiday-local'), 'rows show the start of their Lisp, never Custom or a count');
await btn(/Tag column/).click();
ok((await sheet.locator('textarea').inputValue()) === '(setq org-tags-column -77)', 'an unset row shows the Emacs default as Lisp');
await sheet.locator('textarea').fill('(setq org-tags-column "x")'); await btn('Save').click();
ok((await sheet.textContent()).includes('Expected an integer') && (await sheet.locator('textarea').inputValue()) === '(setq org-tags-column "x")', 'Lisp the row cannot take is refused with the reason and stays in the box');
await sheet.locator('textarea').fill('(setq org-tags-column -60)'); await btn('Save').click();
ok((await btn(/Tag column/).textContent()).includes('-60'), 'Save stores the value');
await btn(/Tag column/).click(); await btn('Reset').click();
ok((await btn(/Tag column/).textContent()).includes('-77'), 'Reset goes back to the Emacs default');
await btn(/Refile targets/).click();
ok((await sheet.locator('textarea').inputValue()) === '(setq org-refile-targets nil)', 'Refile targets shows Emacs\'s own default');
await btn('‹ Emacs').click();
await btn(/Keep stored links/).click();
ok((await sheet.locator('.chips .chip').allTextContents()).join() === 'On,Off' && (await sheet.locator('textarea').inputValue()) === '(setq org-link-keep-stored-after-insertion nil)', 'an On/Off row shows t or nil and offers On and Off');
await btn('On').click();
ok((await sheet.locator('textarea').inputValue()) === '(setq org-link-keep-stored-after-insertion t)', 'the On chip rewrites the Lisp');
await btn('‹ Emacs').click();
await lisp(/When a task is done/, "(setq org-log-done 'bogus)");
ok((await btn(/When a task is done/).textContent()).includes('Time'), 'any org-log-done value but nil and note records the time, as Emacs does');
await btn(/When a task is done/).click(); await btn('Reset').click();
await btn(/Beep on errors/).click();
ok((await sheet.locator('textarea').inputValue()) === 'view.beep: true', 'a Serita-only row shows its settings-file key and value');
await btn('‹ Emacs').click();
await sheet.getByLabel('Dismiss').click();

// Tables in the Emacs view (Emacs: tb-* cases)
const at2 = async (text, line, col) => { await at(text, line); await page.evaluate((c) => { const e = document.getElementById('editor'); const p = e.selectionStart + c; e.setSelectionRange(p, p); }, col); };
await at2('| a | b |\n| cc | d |\n', 1, 2); await page.keyboard.press('Tab');
ok((await text()) === '| a  | b |\n| cc | d |\n' && (await sel()) === '7-7', 'TAB in a table aligns it and moves to the next field');
await at2('| a | b |\n| cc | d |\n', 1, 2); await page.keyboard.press('Enter');
ok((await text()) === '| a  | b |\n| cc | d |\n' && (await sel()) === '13-13', 'RET in a table moves to the next row');
await at2('abc\n', 1, 1); await page.keyboard.press('Enter');
ok((await text()) === 'a\nbc\n', 'RET outside a table is a newline');
await at2('| a | b |\n| cc | d |\n', 1, 2); await page.keyboard.press('Alt+ArrowDown');
ok((await text()) === '| cc | d |\n| a | b |\n', 'M-down in a table moves the row');

await at2('| a | b |\n', 1, 2); await page.keyboard.press('Control+#');
ok((await text()) === '| # | a | b |\n', 'C-# in a table adds a marks column and sets the mark to #');
await at2('| a | b |\n| c | d |\n', 2, 2); await page.keyboard.press('Control+#');
ok((await sel()).split('-')[0] > 10, 'C-# keeps the cursor on its row');
await page.fill('#editor', '| a | b |\n| c | d |\n|   |   |\n'); await page.evaluate(() => { const e = document.getElementById('editor'); e.setSelectionRange(2, 15); });
await ctrl('c'); await ctrl('x'); await page.keyboard.press('Alt+w');
await page.evaluate(() => { const e = document.getElementById('editor'); e.setSelectionRange(22, 22); });
await ctrl('c'); await ctrl('x'); await ctrl('y');
ok((await text()) === '| a | b |\n| c | d |\n| a | b |\n| c | d |\n', 'C-c C-x M-w copies cells and C-c C-x C-y pastes them');
await at2('| a | b |\n| 1 | 2 |\n', 1, 2); await page.click('#btn-menu'); await btn(/Commands/).click(); await page.keyboard.type('org-table-export'); await page.keyboard.press('Enter');
await btn('orgtbl-to-csv').click();
ok((await page.inputValue('.sheet textarea')) === 'a,b\n1,2', 'Export table shows the table as csv');
await btn('Save').waitFor();
await page.keyboard.press('Escape');

await at2('| a | b |\n| cc | d |\n', 2, 2); await page.click('#btn-menu'); await btn(/Commands/).click(); await page.keyboard.type('org-table-kill-row'); await page.keyboard.press('Enter');
ok((await text()) === '| a | b |\n', 'org-table-kill-row in the palette deletes the row');

const palette = async (name) => { await page.click('#btn-menu'); await btn(/Commands/).click(); await page.keyboard.type(name); await page.keyboard.press('Enter'); };
await at('* A\nx\n** A1\n* B\n', 1); await palette('org-cut-subtree');
ok((await text()) === '* B\n', 'org-cut-subtree removes the heading with its children');
await palette('org-paste-subtree');
ok((await text()) === '* A\nx\n** A1\n* B\n', 'org-paste-subtree puts it back before the heading at the cursor');
await at('* A\n* B\n', 1); await palette('org-copy-subtree'); await page.evaluate(() => { const e = document.getElementById('editor'); e.setSelectionRange(8, 8); });
await palette('org-paste-subtree');
ok((await text()) === '* A\n* B\n* A\n', 'org-paste-subtree at the end of the buffer adds the subtree after the last one');

// Table formulas (Emacs: tf-* cases)
const FT = '| 1 | 2 |   |\n| 3 | 4 |   |\n#+TBLFM: $3=$1+$2\n';
await at(FT, 3); await ctrl('c'); await ctrl('c');
ok((await text()) === '| 1 | 2 | 3 |\n| 3 | 4 | 7 |\n#+TBLFM: $3=$1+$2\n', 'C-c C-c on a #+TBLFM: line recalculates the table');
await at(FT, 1); await ctrl('c'); await ctrl('c');
ok((await text()) === '| 1 | 2 | 3 |\n| 3 | 4 | 7 |\n#+TBLFM: $3=$1+$2\n', 'C-c C-c at the start of a table recalculates it');
await at('| a | b |\n|-+-|\n| 1 | 2 |\n', 1); await ctrl('c'); await ctrl('c');
ok((await text()) === '| a | b |\n|-+-|\n| 1 | 2 |\n', 'C-c C-c at the start of a table with no formula does nothing');
await at('| a | b |\n|-+-|\n| 1 | 2 |\n', 2); await ctrl('c'); await ctrl('c');
ok((await text()) === '| a | b |\n|---+---|\n| 1 | 2 |\n', 'C-c C-c elsewhere in a table aligns it');
await at(FT, 1); await ctrl('c'); await plain('*');
ok((await text()) === '| 1 | 2 | 3 |\n| 3 | 4 |   |\n#+TBLFM: $3=$1+$2\n', 'C-c * recalculates only the current row');
await at2('| 1 | 2 |\n', 1, 2); await ctrl('c'); await plain('=');
ok((await prompt()) === 'Column formula $1=', 'C-c = asks for the column formula');
await page.keyboard.press('Escape');
await at2('| 1 | 2 | = $1+$2 |\n', 1, 12); await ctrl('c'); await ctrl('c');
ok((await text()) === '| 1 | 2 | 3 |\n#+TBLFM: $3=$1+$2\n', 'C-c C-c in a field that starts with = sets the column formula and calculates the row');
await at(FT, 1); await ctrl('c'); await plain("'");
await page.waitForSelector('[aria-label="Formulas"]');
ok((await page.inputValue('[aria-label="Formulas"]')) === '# Column Formulas\n$3 = $1+$2\n', "C-c ' lists the formulas");
await page.fill('[aria-label="Formulas"]', '$3 = $1+$2\n$4 = 1');
await page.click('.sheet button.primary');
ok((await text()).endsWith('#+TBLFM: $3=$1+$2::$4=1\n'), "C-c ' Save installs the edited formulas");
await at(FT, 1); await ctrl('c'); await plain('}');
ok((await page.locator('#message').textContent()) === 'Tables Row/Column numbers display turned on', 'C-c } says the numbers are on');
await ctrl('c'); await plain('}');
ok((await page.locator('#message').textContent()) === 'Tables Row/Column numbers display turned off', 'C-c } again turns them off');
await ctrl('c'); await plain('{');
ok((await page.locator('#message').textContent()) === 'Formula debugging has been turned on', 'C-c { turns formula debugging on');
await ctrl('c'); await plain('{');
ok((await page.locator('#message').textContent()) === 'Formula debugging has been turned off', 'C-c { again turns it off');
await at('#+PLOT: title:"Sales" ind:1 deps:(2)\n| x | a |\n|---+---|\n| 1 | 2 |\n| 2 | 4 |\n', 2); await ctrl('c'); await plain('"'); await page.keyboard.press(' '); await plain('g');
await page.waitForSelector('.sheet .plot svg');
ok((await page.locator('.sheet h2').textContent()) === 'Sales' && (await page.locator('.sheet .plot polyline').count()) === 1, 'C-c " g plots the table in a sheet');
await page.locator('.sheet button', { hasText: 'Close' }).click();
await at('#+PLOT: type:3d\n| 1 | 2 | 3 |\n| 2 | 4 | 6 |\n| 3 | 6 | 9 |\n', 2); await ctrl('c'); await plain('"'); await page.keyboard.press(' '); await plain('g');
await page.waitForSelector('.sheet .plot polygon');
const spun = await page.locator('.sheet .plot').innerHTML();
const plotBox = await page.locator('.sheet .plot').boundingBox();
await page.mouse.move(plotBox.x + 50, plotBox.y + 50); await page.mouse.down(); await page.mouse.move(plotBox.x + 120, plotBox.y + 70); await page.mouse.up();
ok((await page.locator('.sheet .plot').innerHTML()) !== spun, 'dragging a 3d plot turns it');
await page.locator('.sheet button', { hasText: 'Close' }).click();
await at('#+PLOT: type:grid\n| 1 | 2 |\n| 3 | 4 |\n', 2); await ctrl('c'); await plain('"'); await page.keyboard.press(' '); await plain('g');
await page.waitForSelector('.sheet .plot rect');
ok((await page.locator('.sheet .plot rect').count()) === 4 + 20, 'a grid plot draws one cell per number and a scale');
await page.locator('.sheet button', { hasText: 'Close' }).click();
await at(FT, 1); await ctrl('c'); await plain('{');
await at(FT, 1); await ctrl('c'); await plain('*');
await page.waitForSelector('.sheet pre.mono');
ok((await page.locator('.sheet pre.mono').textContent()).includes('Orig:   $1+$2') && (await page.locator('.sheet pre.mono').textContent()).includes('Final:  3'), 'the formula debugger shows the substitution history');
await page.locator('.sheet button', { hasText: 'Stop' }).click();
ok((await text()) === FT, 'Stop leaves the table as it was');
await at(FT, 1); await ctrl('c'); await plain('*');
await page.waitForSelector('.sheet pre.mono');
await page.locator('.sheet button', { hasText: 'Continue' }).click();
ok((await text()) === '| 1 | 2 | 3 |\n| 3 | 4 |   |\n#+TBLFM: $3=$1+$2\n', 'Continue calculates the field');
await ctrl('c'); await plain('{');
await at2('| a | b |\n| cc | d |\n', 1, 2); await ctrl('c'); await plain('-');
ok((await text()) === '| a | b |\n|---+---|\n| cc | d |\n', 'C-c - adds a horizontal line');
await at2('| b | 2 |\n| a | 1 |\n', 1, 2); await ctrl('c'); await plain('^');
await page.keyboard.type('a');
ok((await text()) === '| a | 1 |\n| b | 2 |\n', 'C-c ^ then a sorts the column at once, without RET');
await at2('| pear | 3 |\n| Apple | 12 |\n| fig | 1 |\n| apple | 2 |\n', 1, 2); await ctrl('c'); await plain('^');
ok((await page.locator('.choice').allInnerTexts()).join(' ').includes('With a function'), 'C-c ^ lists the sorting types as soon as it asks');
await page.keyboard.type('f');
ok((await page.locator('.choice').allInnerTexts()).join(' ').includes('ignore case'), 'sorting with a function lists the key functions and what each does');
await page.keyboard.type('upcase'); await page.keyboard.press('Enter');
ok((await page.locator('.choice').allInnerTexts()).join(' ').includes('numbers by <'), 'then it lists the compare functions, with the default first');
await page.keyboard.type('string<'); await page.keyboard.press('Enter');
ok((await text()) === '| Apple | 12 |\n| apple | 2 |\n| fig | 1 |\n| pear | 3 |\n', 'C-c ^ f upcase string< sorts without regard to case');
// a function of one's own: a lambda that makes the largest number first
await at2('| a | 2 |\n| b | 30 |\n| c | 1 |\n', 1, 6); await ctrl('c'); await plain('^'); await page.keyboard.type('f');
await page.keyboard.type('(lambda (s) (- (string-to-number s)))'); await page.keyboard.press('Enter');
await page.keyboard.type('<'); await page.keyboard.press('Enter');
ok((await text()) === '| b | 30 |\n| a | 2 |\n| c | 1 |\n', 'C-c ^ f takes a lambda as the key function');
await at('\n', 1); await ctrl('c'); await plain('|');
await page.keyboard.type('5x2');
const seen = await page.evaluate(() => { const i = document.querySelector('#findbar .field > :is(input, textarea)'); return [i.value, i.scrollHeight <= i.clientHeight + 1]; });
ok(JSON.stringify(seen) === '["5x2",true]', `the answer to the size question shows whole, on a second line when the first is full (${seen})`);
await page.keyboard.press('Control+a'); await page.keyboard.press('Control+k'); await page.keyboard.type('3x2'); await page.keyboard.press('Enter');
ok((await text()).startsWith('|   |   |   |\n|---+---+---|\n|   |   |   |'), 'C-c | takes a typed size');
// C-u C-u C-c C-w goes to where the last refile put its subtree, and C-u C-c C-w only visits a target
await at('* Alpha\n* Beta\nbody\n* Gamma\n', 2);
await ctrl('c'); await ctrl('w'); await sheet.locator('.item', { hasText: 'Gamma' }).click();
await ctrl('u'); await ctrl('u'); await ctrl('c'); await ctrl('w');
await page.waitForFunction(() => document.getElementById('message').textContent.includes('last refile'));
ok((await sel()) === '16-16', 'C-u C-u C-c C-w puts the cursor on the refiled heading');
await ctrl('u'); await ctrl('c'); await ctrl('w');
ok((await sheet.locator('h2').textContent()) === 'Goto', 'C-u C-c C-w asks for a target to visit');
await sheet.locator('.item', { hasText: 'Alpha' }).click();
ok((await sel()) === '0-0' && (await text()) === '* Alpha\n* Gamma\n** Beta\nbody\n', 'visiting a target moves the cursor and changes nothing');
// The init file: asks before it runs, then its settings win over the Settings screens
{
  const p2 = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
  await p2.goto(`${base}/`); await p2.waitForSelector('.tab.current');
  await p2.evaluate(async () => {
    await new Promise((res, rej) => { const r = indexedDB.open('serita-local', 1); r.onsuccess = () => { const t = r.result.transaction('files', 'readwrite'); t.objectStore('files').put({ text: '(setq org-tags-column -60)\n(no-such 1)\n', version: 'v1' }, 'init.el'); t.oncomplete = res; t.onerror = rej; }; });
    localStorage.setItem('serita.settings', JSON.stringify({ 'serita-init-file': 'local:init.el' }));
  });
  await p2.reload();
  await p2.getByRole('button', { name: 'Run', exact: true }).click();
  await p2.waitForFunction(() => document.getElementById('message').textContent.startsWith('Init file: 1 file'));
  ok((await p2.locator('#message').textContent()) === 'Init file: 1 file, 1 settings, 1 problem', 'the init file runs after you trust it and says how it went');
  await p2.click('#btn-menu'); await p2.getByRole('button', { name: 'Settings', exact: true }).click(); await p2.getByRole('button', { name: /\d+ settings/ }).click();
  ok((await p2.locator('.sheet .item', { hasText: /^Tag column/ }).textContent()).includes('init file'), 'a setting the init file sets shows that it comes from there');
  ok((await p2.locator('.sheet .item', { hasText: /^Tag column/ }).textContent()).includes('-60'), 'the row shows the value the init file set');
  await p2.locator('.sheet .item', { hasText: /^Tag column/ }).click();
  ok((await p2.locator('.sheet p').first().textContent()) === 'Set by the init file. Read-only.', 'such a setting opens a read-only screen that says where it is set');
  ok((await p2.locator('.sheet textarea').inputValue()) === '(setq org-tags-column -60)' && (await p2.locator('.sheet textarea').evaluate((e) => e.readOnly)), 'the read-only screen shows the full value as Lisp'); ok((await p2.getByRole('button', { name: 'Copy', exact: true }).count()) === 1, 'and offers Copy');
  await p2.getByRole('button', { name: '‹ Emacs' }).click();
  await p2.getByRole('button', { name: /^Init file local/ }).click();
  ok((await p2.locator('.sheet .report').first().textContent()) === 'init.el, line 2: Not supported: no-such', 'the Init file sheet lists the problem with its file and line');
  await p2.close();
}
{
  const p3 = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
  await p3.goto(`${base}/`); await p3.waitForSelector('.tab.current');
  const initText = `(setq org-capture-templates '(("w" "Work") ("wm" "Meeting" entry (file "m.org") "* %?") ("z" "Zed" entry (file "z.org") "* %?")))\n(easy-menu-define m nil "Menu" '("Menu" ["Journal" (org-capture nil "z")] "---" ("Sub" ["Cal" calendar])))\n`;
  await p3.evaluate(async (t) => {
    await new Promise((res, rej) => { const r = indexedDB.open('serita-local', 1); r.onsuccess = () => { const x = r.result.transaction('files', 'readwrite'); x.objectStore('files').put({ text: t, version: 'v1' }, 'init.el'); x.oncomplete = res; x.onerror = rej; }; });
    localStorage.setItem('serita.settings', JSON.stringify({ 'serita-init-file': 'local:init.el' }));
  }, initText);
  await p3.reload();
  await p3.getByRole('button', { name: 'Run', exact: true }).click();
  await p3.waitForFunction(() => document.getElementById('message').textContent.startsWith('Init file: 1 file'));
  ok(await p3.locator('#extra').isVisible(), 'the Extra button is shown at the right when the init file defines a menu');
  const ex = await p3.locator('#extra').boundingBox();
  ok(ex.x + ex.width > 393 - 20 && ex.y > 600, 'the Extra button is at the bottom right');
  await p3.click('#btn-menu');
  ok((await p3.locator('.sheet .item').allTextContents()).join('|') === 'Commands|Export|Import|Settings|InfoC-h i', 'the Menu button shows the built-in menu as before');
  await p3.keyboard.press('Escape');
  await p3.click('#extra');
  ok((await p3.locator('.sheet .item').allTextContents()).join('|') === 'Journal|Sub›', 'the extra menu shows its rows');
  await p3.locator('.sheet .item', { hasText: 'Sub' }).click();
  ok((await p3.locator('.sheet .item').allTextContents()).join('|') === 'Cal', 'a submenu opens its rows');
  await p3.keyboard.press('Escape');
  await p3.click('#extra'); await p3.locator('.sheet .item', { hasText: 'Journal' }).click();
  ok((await p3.locator('.sheet h2').first().textContent()).startsWith('Capture:'), 'a row with (org-capture nil "z") opens that template without the list');
  await p3.keyboard.press('Escape');
  await p3.click('#btn-menu'); await p3.locator('#layer').getByRole('button', { name: /Commands/ }).click(); await p3.keyboard.type('org-capture'); await p3.keyboard.press('Enter');
  ok((await p3.locator('.sheet .item').allTextContents()).join('|') === 'w  Work...›|z  Zedz.org ›', 'the capture list shows the group and the template');
  await p3.keyboard.press('w');
  ok((await p3.locator('.sheet h2').first().textContent()) === 'Capture w' && (await p3.locator('.sheet .item').count()) === 1, 'typing a group key opens the entries under it');
  await p3.close();
}
{
  // An extra-menu row that goes to a heading keeps the Document view and brings that heading into view
  const p4 = await (await browser.newContext({ viewport: { width: 393, height: 500 } })).newPage();
  await p4.goto(`${base}/`); await p4.waitForSelector('.tab.current');
  const initText = `(defun go (file path) (find-file file) (goto-char (org-find-olp (cons file path))))\n(easy-menu-define m nil "Menu" '("Menu" ["Current" (go "local:j.org" (list "Lists" "Track" (format-time-string "%Y-%m")))]))\n`;
  const filler = Array.from({ length: 40 }, (_, i) => `* Filler ${i}\ntext\n`).join('');
  const now = new Date(); const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const journal = `#+STARTUP: overview\n${filler}* Lists\n** Track\n*** ${ym}\ntarget body\n*** 1999-01\nold body\n** Side\nside body\n`;
  await p4.evaluate(async ([init, j]) => {
    await new Promise((res, rej) => { const r = indexedDB.open('serita-local', 1); r.onsuccess = () => { const x = r.result.transaction('files', 'readwrite'); x.objectStore('files').put({ text: init, version: 'v1' }, 'init.el'); x.objectStore('files').put({ text: j, version: 'v1' }, 'j.org'); x.oncomplete = res; x.onerror = rej; }; r.onerror = rej; });
    localStorage.setItem('serita.settings', JSON.stringify({ 'serita-init-file': 'local:init.el', 'view.mode': 'outline' }));
  }, [initText, journal]);
  await p4.reload();
  await p4.getByRole('button', { name: 'Run', exact: true }).click();
  await p4.waitForFunction(() => document.getElementById('message').textContent.startsWith('Init file: 1 file'));
  await p4.click('#extra'); await p4.locator('.sheet .item', { hasText: 'Current' }).click();
  await p4.waitForSelector(`.ol-head:has-text("${ym}")`);
  ok(await p4.locator('#outline').isVisible(), 'a row that goes to a heading keeps the Document view');
  const box = await p4.locator(`.ol-head:has-text("${ym}")`).boundingBox();
  ok(box && box.y > 0 && box.y < 500, 'the heading the row finds is in view');
  ok((await p4.getByText('target body').count()) === 1 && (await p4.getByText('old body').count()) === 0 && (await p4.getByText('side body').count()) === 0 && (await p4.getByText('Filler 3', { exact: true }).count()) === 1, 'only the heading it finds opens: its text shows, its siblings and the rest stay folded');
  await p4.close();
}
// Bars over the editor are opaque: the editor's text never shows through the completion list
await at('line one\nline two\nline three\nline four\nline five\nline six\n', 1);
await page.keyboard.press('Alt+x'); await page.keyboard.type('o');
const over = await page.evaluate(() => {
  const list = document.getElementById('completions');
  const ed = document.getElementById('editor');
  list.style.transform = `translateY(-${Math.round(list.getBoundingClientRect().top - ed.getBoundingClientRect().top - 20)}px)`;
  const r = list.querySelector('.on').getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  const out = { hit: list.contains(top), z: +getComputedStyle(list).zIndex, ez: +getComputedStyle(ed).zIndex, h: list.getBoundingClientRect().height, vh: innerHeight };
  list.style.transform = '';
  return out;
});
ok(over.hit && over.z > over.ez, 'the completion list paints above the editor text');
ok(over.h <= over.vh * 0.36 + 1, 'the completion list is at most 36% of the screen high');
await page.keyboard.press('Escape');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
