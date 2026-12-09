// The Outline view, folding in the Text view, the Emacs keys and the key row, in headless Chrome.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}views: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (name) => sheet.getByRole('button', { name, exact: true });
const msg = () => page.locator('#message').textContent();
const value = () => page.locator('#editor').inputValue();
const caretAt = (needle) => page.evaluate((n) => { const e = document.getElementById('editor'); const i = e.value.indexOf(n); e.setSelectionRange(i, i); }, needle);
const view = async (name) => { await page.click('#btn-view'); await btn(name).click(); };

await page.fill('#editor', '#+TITLE: t\n* TODO A\nbody\n** B\nb body\n* D\n- [ ] one\n- [ ] two\n');
await view('Outline');
ok((await page.locator('.ol-head').count()) === 3, 'the Outline view lists the three headings');
ok((await page.locator('.ol-head .stars').count()) === 0 && !(await page.locator('#outline').innerText()).includes('*'), 'the Outline view shows no stars');
ok((await page.evaluate(() => [...document.querySelectorAll('.ol-head')].map((r) => r.style.paddingLeft))).join() === 'calc(var(--ind) * 0),calc(var(--ind) * 1),calc(var(--ind) * 0)', 'the Outline view indents a heading by two characters for each level below the first');

ok((await page.locator('.ol-line').allTextContents()).some((t) => t.includes('b body')), 'the text under an open heading is shown');
ok((await page.locator('#modeline').textContent()).includes('Outline'), 'the mode line names the view');

await page.locator('.ol-head').first().locator('.chev').click();
ok((await msg()) === 'FOLDED' && (await page.locator('.ol-head').count()) === 2, 'tapping the chevron folds the subtree and says FOLDED');
ok((await page.locator('.ol-head .dots').count()) === 1, 'a folded heading shows an ellipsis');

await view('Text');
ok((await value()).includes('* TODO A...') && !(await value()).includes('body'), 'the Text view shows the same fold, with "..." after the heading');
await caretAt('* D'); await page.evaluate(() => { const e = document.getElementById('editor'); e.setSelectionRange(e.value.indexOf('* D') + 3, e.value.indexOf('* D') + 3); });
await page.locator('#editor').press('x');
ok((await value()).includes('* Dx') && (await value()).includes('* TODO A...'), 'typing in the Text view keeps the fold');
await view('Outline');
ok((await page.locator('.ol-head .title').allTextContents()).includes('Dx'), 'the edit is in the document the Outline view shows');

await page.locator('.ol-head .title').first().click();
ok((await sheet.textContent()).includes('Cut') && (await sheet.locator('.chip').first().textContent()) === 'StateTODO', 'tapping a heading opens its actions, with the state as a chip');
await sheet.locator('.chip', { hasText: 'State' }).click();
ok((await page.locator('.ol-head .st').first().textContent()) === 'DONE', 'the State chip moves TODO to DONE');

{
  const g = await page.locator('.ol-head').nth(1).locator('.grip').boundingBox();
  const top = await page.locator('.ol-head').first().boundingBox();
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2, top.y + 2, { steps: 6 }); await page.mouse.up();
}
ok((await page.locator('.ol-head .title').allTextContents())[0] === 'Dx', 'dragging a heading by its grip above its sibling moves the subtree');

await page.locator('.ol-head .title').first().click();
await btn('Edit title').click();
ok(await page.locator('.sheet textarea').inputValue() === 'Dx', 'Edit title opens a popup holding only the title');
await page.locator('.sheet textarea').fill('Done list');
await page.locator('.sheet textarea').press('Enter');
ok((await page.locator('.ol-head .title').first().textContent()) === 'Done list' && (await page.locator('#editor').isHidden()), 'Enter accepts it, and the Outline view stays');

await page.locator('.ol-head .title').first().click();
await btn('Heading below').click();
await page.locator('.sheet textarea').fill('Fresh');
await sheet.getByRole('button', { name: 'OK', exact: true }).click();
ok((await page.locator('.ol-head .title').allTextContents()).includes('Fresh') && (await page.locator('#editor').isHidden()), 'Insert heading below adds a heading from the popup, without leaving the Outline view');

await page.locator('.ol-head .title', { hasText: 'Fresh' }).click();
await btn(/^Cut$/).click();
ok(!(await page.locator('.ol-head .title').allTextContents()).includes('Fresh'), 'Cut subtree in the heading sheet removes the heading');
await page.locator('.ol-head .title').first().click();
ok(await btn(/^Paste after/).isVisible(), 'Paste subtree after shows once something is cut');
await btn(/^Paste after/).click();
ok((await page.locator('.ol-head .title').allTextContents())[1] === 'Fresh', 'Paste subtree after puts it after the heading');

// The heading actions are chips for what is set, then Text and Structure; Edit body edits the text under the heading
await page.locator('.ol-head .title', { hasText: 'Fresh' }).click();
ok(JSON.stringify(await page.locator('.sheet .group').allTextContents()) === '["Text","Attach","Insert","Clock","Subtree · 1 heading"]', 'the heading actions are grouped Text, Attach, Insert, Clock, Subtree, with the values that are set as chips above');
await btn('Edit body').click();
await page.locator('.sheet textarea').fill('first\nsecond');
await sheet.getByRole('button', { name: 'Save', exact: true }).click();
await view('Text');
ok((await value()).includes('Fresh\nfirst\nsecond\n'), 'Edit body writes the text under the heading');
// The Outline view's date prompt: a month to tap, steppers for the time
await view('Outline');
await page.locator('.ol-head .title', { hasText: 'Fresh' }).click();
await btn('+ Add').click();
await btn('Scheduled').click();
const dateField = sheet.getByLabel('Date');
ok(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') !== 'Date'), 'the date field is not focused when the sheet opens, so the keyboard stays down');
await dateField.fill('2026-12-15 09:30');
ok((await sheet.getByRole('button', { name: '2026-12-15', exact: true }).getAttribute('aria-pressed')) === 'true', 'the typed date is the day marked in the month');
await dateField.focus();
await sheet.getByRole('button', { name: 'Hour later' }).click();
ok(await page.evaluate(() => document.activeElement?.getAttribute('aria-label') !== 'Date'), 'tapping a control takes the focus out of the field, so the keyboard goes away');
await sheet.getByRole('button', { name: 'Minutes later' }).click();
ok((await dateField.inputValue()) === '2026-12-15 10:35', 'the steppers change the hour by one and the minutes by five');
await sheet.getByRole('button', { name: '2026-12-16', exact: true }).click();
ok((await dateField.inputValue()) === '2026-12-16 10:35', 'tapping a day keeps the time');
await sheet.getByRole('button', { name: 'Off', exact: true }).click();
ok((await dateField.inputValue()) === '2026-12-16', 'No time removes the time');
await sheet.getByRole('button', { name: 'Next month' }).click();
ok((await sheet.textContent()).includes('January 2027'), 'the arrows change the month');
await sheet.getByRole('button', { name: 'Set', exact: true }).click();
await view('Text');
ok((await value()).includes('SCHEDULED: <2026-12-16 Wed>'), 'Set puts the chosen date on the heading');
await view('Outline');
await page.locator('.ol-line .box').first().click();
ok((await page.locator('.ol-line .box').first().textContent()) === '[X]', 'tapping a checkbox in the Outline view toggles it');
await view('Text');
ok((await value()).includes('- [X] one') && (await value()).includes('- [ ] two'), 'the Text view shows the same checkbox');

// Emacs keys and the key row
ok(!(await page.locator('#keyrow').isVisible()), 'the key row is hidden while Emacs keys are off');
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click();
await btn('Dismiss').click();
ok(await page.locator('#keyrow').isVisible(), 'Emacs keys on shows the key row');
ok((await page.locator('#keyrow button').allTextContents()).join(',') === 'Meta,Ctrl,Shift,Tab,←,↑,↓,→,⌨,Float', 'the key row has the keys in order, with the keyboard and Float buttons last');

await page.evaluate(() => document.getElementById('editor').blur());
await caretAt('* DONE A');
await page.locator('#keyrow button', { hasText: 'Tab' }).click();
ok(await page.evaluate(() => document.getElementById('editor').inputMode === 'none'), 'pressing a key-row button does not bring up the keyboard (the text keeps focus with the keyboard disallowed)');
const afterTab = await msg();
ok(['FOLDED', 'CHILDREN', 'SUBTREE'].includes(afterTab) || afterTab === 'Not at a heading', `Tab on the key row runs the command (${afterTab})`);

await page.locator('#keyrow button', { hasText: 'Meta' }).click();
ok((await page.locator('#keyrow button.on').count()) === 1, 'Meta stays down until the next key');
await page.locator('#keyrow button', { hasText: '↓' }).click();
ok((await page.locator('#keyrow button.on').count()) === 0, 'the next key releases it');

await page.locator('#editor').focus();
await page.keyboard.press('Shift+Tab');
ok((await msg()) === 'OVERVIEW', 'S-TAB cycles the whole buffer and says OVERVIEW');
await page.keyboard.press('Shift+Tab');
ok((await msg()) === 'CONTENTS', 'S-TAB again says CONTENTS');
await page.keyboard.press('Shift+Tab');
ok((await msg()) === 'SHOW ALL' && (await value()).includes('b body'), 'S-TAB a third time shows everything');

await page.keyboard.press('Control+c');
ok((await msg()) !== 'C-c-', 'a keyboard\'s own C-c is left alone, so it still copies');
await page.locator('#keyrow button', { hasText: 'Ctrl' }).click();
await page.keyboard.press('c');
ok((await msg()) === 'C-c-', 'Ctrl on the key row, then c, starts the C-c prefix');
await page.keyboard.press('Control+g');
ok((await msg()) === 'Quit', 'C-g quits the prefix');

await caretAt('- [ ] two');
await page.locator('#keyrow button', { hasText: 'Ctrl' }).click(); await page.keyboard.press('c');
await page.locator('#keyrow button', { hasText: 'Ctrl' }).click(); await page.keyboard.press('c');
ok((await value()).includes('- [X] two'), 'C-c C-c from the key row toggles the checkbox at the cursor');

await caretAt('- [X] two');
await page.keyboard.press('Alt+ArrowUp');
ok((await value()).includes('- [X] two\n- [X] one'), 'M-up moves a list item above its neighbor');

await page.keyboard.press('Shift+Tab');
ok((await msg()) === 'OVERVIEW' && !(await value()).includes('b body'), 'S-TAB shows only the top-level headings');
await page.click('#btn-find');
await page.getByLabel('Search', { exact: true }).fill('b body');
ok((await value()).includes('b body'), 'Find opens the fold that hides a match');
await page.getByLabel('Cancel search').click();
ok(!(await value()).includes('b body'), 'cancelling the search closes it again');
await page.locator('#editor').focus();
await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab');
ok((await msg()) === 'SHOW ALL', 'S-TAB twice more shows everything');

await page.locator('#keyrow button', { hasText: 'Float' }).click();
ok((await page.locator('#keyrow.float').count()) === 1 && (await page.locator('#keyrow button', { hasText: 'Dock' }).count()) === 1, 'Float makes the keys a floating panel');
const box = await page.locator('#keyrow').boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + 4); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 - 60, box.y - 80, { steps: 4 }); await page.mouse.up();
const moved = await page.locator('#keyrow').boundingBox();
ok(Math.abs(moved.x - box.x) > 30 && moved.y < box.y - 40, 'the floating panel can be dragged');
await page.locator('#keyrow button', { hasText: 'Dock' }).click();
ok((await page.locator('#keyrow.float').count()) === 0, 'Dock puts the row back above the mode line');

// The keyboard button and the arrows: focus stays in the text, and only the keyboard button raises the keyboard
const mode = () => page.evaluate(() => document.getElementById('editor').inputMode);
const focused = () => page.evaluate(() => document.activeElement.id);
ok((await mode()) === 'none', 'with the key row shown, tapping the text does not raise the keyboard');
await page.evaluate(() => document.activeElement.blur());
await page.locator('#keyrow button[aria-label="Left"]').click();
ok((await focused()) === 'editor' && (await mode()) === 'none', 'an arrow on the key row focuses the text without allowing the keyboard');
await page.locator('#keyrow .kbd').click();
ok((await focused()) === 'editor' && (await mode()) === 'text', 'the keyboard button allows the keyboard and keeps the focus in the text');
await page.locator('#keyrow .kbd').click();
ok((await focused()) === 'editor' && (await mode()) === 'none', 'pressed again, it stops the keyboard and the focus stays, so the arrows still work');

// Hide leading stars
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Hide leading stars/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click(); await btn('Dismiss').click();
ok((await value()).includes('\n * B') && !(await value()).includes('** B'), 'Hide leading stars shows only the last star of a deeper heading');

// Indent mode: the palette command indents by level and a second use turns it off; #+STARTUP: noindent wins over the setting
await page.fill('#editor', '* A\nbody\n** B\n');
await page.evaluate(() => document.getElementById('editor').focus());
await page.evaluate(() => document.getElementById('editor').dispatchEvent(new Event('input', { bubbles: true })));
await page.click('#btn-menu'); await btn(/Commands/).click(); await page.keyboard.type('org-indent-mode'); await page.keyboard.press('Enter');
ok((await value()).includes('\n  body\n'), 'Indent mode indents the text under a heading');
await page.click('#btn-menu'); await btn(/Commands/).click(); await page.keyboard.type('org-indent-mode'); await page.keyboard.press('Enter');
ok(!(await value()).includes('\n  body\n'), 'Indent mode toggles off');

// C-RET in a heading's body starts a sibling heading after the subtree (checked against Emacs)
await page.fill('#editor', '* A\nbody\n* Z\n');
await page.evaluate(() => document.getElementById('editor').focus());
await caretAt('body');
await page.keyboard.press('Control+Enter');
ok((await value()) === '* A\nbody\n* \n* Z\n', 'C-RET on a body line adds a heading after the subtree');

// C-u from a keyboard: C-u TAB cycles the whole buffer, C-2 S-TAB shows two levels
await page.fill('#editor', '* A\n** B\n*** C\ntext\n* D\n');
await page.evaluate(() => document.getElementById('editor').focus());
await page.keyboard.press('Control+u'); await page.keyboard.press('Tab');
ok((await page.locator('#message').textContent()).includes('OVERVIEW'), 'C-u TAB cycles the whole buffer');
await page.keyboard.press('Control+2'); await page.keyboard.press('Shift+Tab');
ok((await page.locator('#message').textContent()).includes('Content view to level: 2'), 'C-2 S-TAB shows the headings down to level 2');

// Commands in the Outline view: a C-u key that counts up and digits beside it give the next command a universal argument
await view('Outline');
await page.click('#btn-menu'); await btn(/Commands/).click();
ok((await sheet.getByRole('button', { name: 'Show all' }).count()) === 0, 'the palette has no Show all');
ok((await sheet.locator('.argsaid').textContent()) === 'No prefix.', 'the palette says there is no prefix');
ok(await page.evaluate(() => { const a = document.querySelector('.sheet .argsaid').getBoundingClientRect(); const i = document.querySelector('.sheet.palette input').getBoundingClientRect(); return a.bottom <= i.top; }), 'the prefix line is above the command entry box, where it is always seen');
await sheet.locator('.row.prefix button.cu').click(); await sheet.locator('.row.prefix button.cu').click();
ok((await sheet.locator('.argsaid').textContent()) === 'Next command runs with C-u C-u.' && (await sheet.locator('.row.prefix button.cu').textContent()) === 'C-u ×2', 'C-u counts up and the palette says which prefix is armed');
await sheet.locator('.row.prefix button.cu').click(); await sheet.locator('.row.prefix button.cu').click();
ok((await sheet.locator('.argsaid').textContent()) === 'No prefix.', 'a fourth tap clears the C-u count');
await sheet.locator('.row.prefix .digits button', { hasText: /^0$/ }).click();
ok((await sheet.locator('.argsaid').textContent()) === 'Next command runs with C-0.', 'a digit arms a numeric prefix');
await sheet.locator('.item', { hasText: 'org-refile ' }).first().click();
ok((await page.locator('#message').textContent()).includes('Refile cache has been cleared'), 'C-0 with Refile clears the refile cache');

// Refile with C-u C-u from the Outline view: refile a heading from its menu, then Commands with C-u twice and Refile goes to where it landed
await view('Text');
await page.fill('#editor', '* Alpha\n* Beta\nbody\n* Gamma\n');
await view('Outline');
await page.locator('.sheet').count();
await page.click('#btn-menu'); await btn(/Commands/).click();
await sheet.locator('.item', { hasText: 'org-refile  ' }).first().click();
ok((await page.locator('#message').textContent()).includes('Tap a heading, then Refile'), 'Refile from the Commands list without a prefix says to tap a heading');
await page.getByText('Beta', { exact: true }).first().click();
await sheet.locator('.item', { hasText: /^Refile/ }).first().click();
await sheet.locator('.item', { hasText: /^Refile$/ }).first().click();
await sheet.locator('.item', { hasText: 'Gamma' }).first().click();
await page.click('#btn-menu'); await btn(/Commands/).click();
await sheet.locator('.row.prefix button.cu').click(); await sheet.locator('.row.prefix button.cu').click();
await sheet.locator('.item', { hasText: 'org-refile  ' }).first().click();
await page.waitForFunction(() => document.getElementById('message').textContent.includes('last refile'));
ok((await page.locator('#outline').isVisible()) && (await page.locator('.ol-head', { hasText: 'Beta' }).first().isVisible()), 'C-u C-u Refile from the Outline view stays in the Outline view with the refiled heading shown');
await page.click('#btn-menu'); await btn(/Commands/).click();
await sheet.locator('.row.prefix button.cu').click();
await page.keyboard.press('Escape');
await page.click('#btn-menu'); await btn(/Commands/).click();
ok((await sheet.locator('.argsaid').textContent()) === 'No prefix.', 'a prefix armed in the palette is dropped when the palette is closed');
await page.keyboard.press('Escape');

// Keep files offline opens from the palette
await page.keyboard.press('Escape');
await page.click('#btn-menu'); await btn(/Commands/).click();
await sheet.locator('input').fill('offline'); await sheet.locator('.item', { hasText: 'serita-keep-files-offline' }).first().click();
ok((await sheet.locator('h2').textContent()) === 'Keep files offline' && (await sheet.textContent()).includes('No Org files found'), 'Keep files offline opens and says when there are no files');
await page.keyboard.press('Escape');

// Tables in the Outline view
await page.keyboard.press('Escape');
await view('Text');
await page.fill('#editor', '* T\n| Item | Qty |\n|---+---|\n| Tea | 10 |\n| Cake | 2 |\n');
await view('Outline');
ok((await page.locator('.ol-table td button.cell').count()) === 6, 'a table is drawn as a grid of cells');
await page.locator('.ol-table td button.cell', { hasText: 'Tea' }).click();
ok((await sheet.locator('h2').textContent()).startsWith('A2'), 'tapping a cell opens its sheet');
await sheet.locator('.item', { hasText: 'Row' }).click();
await sheet.locator('.item', { hasText: 'Delete' }).click();
await view('Text');
ok((await value()) === '* T\n| Item | Qty |\n|---+---|\n| Cake | 2 |\n', 'Row, Delete removes the row');

// Sort with a function from the grid: two lists that say what each choice does
await page.fill('#editor', '* T\n| Item | Qty |\n|---+---|\n| pear | 3 |\n| Apple | 12 |\n| fig | 1 |\n| apple | 2 |\n');
await view('Outline');
await page.locator('.ol-table td button.cell', { hasText: 'pear' }).click();
await sheet.locator('.item', { hasText: 'Sort' }).click();
await sheet.locator('.item', { hasText: /^With a function$/ }).click();
ok((await sheet.textContent()).includes('ignore case'), 'Sort, With a function lists the key functions and what each does');
await sheet.locator('.item', { hasText: /^upcase/ }).click();
ok((await sheet.textContent()).includes('Default'), 'then the compare functions, with the default first');
await sheet.locator('.item', { hasText: /^string</ }).first().click();
await view('Text');
ok((await value()) === '* T\n| Item | Qty |\n|---+---|\n| Apple | 12 |\n| apple | 2 |\n| fig | 1 |\n| pear | 3 |\n', 'upcase with string< sorts the rows from the grid');

// Formulas from the grid: Formulas adds a column formula, Recalculate fills it
await page.fill('#editor', '* T\n| a | b | c |\n|---+---+---|\n| 1 | 2 | x |\n| 3 | 4 | y |\n');
await view('Outline');
await page.locator('.ol-table td button.cell', { hasText: 'y' }).first().click();
ok(!(await sheet.locator('.item', { hasText: 'Recalculate' }).getAttribute('class')).includes('dim'), 'Recalculate in the cell sheet is live');
await sheet.locator('.item', { hasText: /^Formulas/ }).click();
ok((await sheet.locator('h2').textContent()) === 'Formulas' && (await sheet.textContent()).includes('Column formula for C'), 'Formulas lists the ways to add one');
await sheet.locator('.item', { hasText: 'Column formula for C' }).click();
await sheet.locator('input').fill('$1+$2');
await sheet.getByRole('button', { name: 'Save', exact: true }).click();
await sheet.getByRole('button', { name: 'Close', exact: true }).click();
await view('Text');
ok((await value()) === '* T\n| a | b | c |\n|---+---+---|\n| 1 | 2 | 3 |\n| 3 | 4 | 7 |\n#+TBLFM: $3=$1+$2\n', 'Save writes the #+TBLFM: line and fills the column');

// A blank row inserted from the grid is a row, and the menu closes
await page.fill('#editor', '* T\n| Item | Qty |\n|---+---|\n| Tea | 10 |\n');
await view('Outline');
await page.locator('.ol-table td button.cell', { hasText: 'Tea' }).click();
await sheet.locator('.item', { hasText: 'Row' }).click();
await sheet.locator('.item', { hasText: 'Insert below' }).click();
ok((await page.locator('.sheet').count()) === 0 && (await page.locator('.ol-table tr:not(.cookies):not(.rule)').count()) === 3, 'Row, Insert below shows a blank row and closes the menu');
await view('Text');

// Wrapping long cells in the grid
await page.fill('#editor', '* T\n| Item | Notes |\n|---+---|\n| Tea | Loose leaf from the market on Saturday morning before it opens |\n');
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/^Appearance/).click(); await btn(/Wrap table cells/).click(); await btn('‹ Settings').click(); await btn('Dismiss').click();
await view('Outline');
const hgt = await page.locator('.ol-table td button.cell', { hasText: 'Loose' }).evaluate((e) => e.getBoundingClientRect().height);
ok(hgt > 40 && (await page.locator('.ol-table.wrap').count()) === 1, 'with Wrap table cells on, a long cell grows taller');
// The date sheet of a task that already has a date: Today is today, and Set keeps the date that was typed
await view('Text');
await page.fill('#editor', '* TODO a\nSCHEDULED: <2026-11-23 Mon 10:30>\n');
await view('Outline');
await page.locator('.ol-head .title', { hasText: 'a' }).first().click();
await page.locator('.sheet button', { hasText: /Scheduled/ }).first().click();
const field = sheet.getByLabel('Date');
ok((await field.inputValue()) === '10:30', 'the field starts with the time that was set');
const real = await page.evaluate(() => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`; });
ok((await sheet.locator('.day.today').getAttribute('aria-label')) !== '2026-11-23' || real === '2026-11-23', 'the day marked as today is not the date of the task');
await sheet.getByRole('button', { name: 'Today', exact: true }).click();
ok((await field.inputValue()) === `${real} 10:30`, 'Today puts today, keeping the time');
await field.fill('2026-11-24 10:30');
await field.focus();
await sheet.getByRole('button', { name: 'Set', exact: true }).click();
await view('Text');
ok((await value()).includes('SCHEDULED: <2026-11-24 Tue 10:30>'), 'Set with the field focused keeps the date that was typed');
await view('Outline');
await page.keyboard.press('Escape');
ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join('; ') : ''}`);
await close();
process.exit(failed ? 1 : 0);
