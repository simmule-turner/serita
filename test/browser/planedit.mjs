// Document: tapping lines opens the entry or file header editor; the Scheduled picker has Repeat, Warning and Remove.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}planedit: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (name) => sheet.getByRole('button', { name, exact: true });
const value = () => page.inputValue('#editor');
const TEXT = '#+TITLE: Home\npreamble\n* TODO A\nSCHEDULED: <2026-12-14 Mon +1w>\n:PROPERTIES:\n:X: 1\n:END:\nplain body\n';
await page.fill('#editor', TEXT);
await page.click('#btn-view'); await page.getByRole('button', { name: 'Document', exact: true }).click();
const reset = async (text) => { await page.click('#btn-view'); await page.getByRole('button', { name: 'Emacs', exact: true }).click(); await page.fill('#editor', text); await page.click('#btn-view'); await page.getByRole('button', { name: 'Document', exact: true }).click(); };
const rrow = () => sheet.locator('.timerow', { has: page.locator('span', { hasText: /^Repeat$/ }) });
const line = (t) => page.locator('#outline .ol-line', { hasText: t }).first();

await line('preamble').click();
ok(/File header/.test(await sheet.locator('h2').textContent()), 'a line before the first heading opens the file header');
await sheet.locator('textarea').fill('#+TITLE: Other\nnew preamble');
await btn('Save').click();
ok((await value()).startsWith('#+TITLE: Other\nnew preamble\n* TODO A'), 'saving the file header changes only the lines above the first heading');

await line('plain body').click();
const ta = sheet.locator('textarea');
ok(/Edit entry/.test(await sheet.locator('h2').textContent()) && (await ta.inputValue()).startsWith('SCHEDULED: <2026-12-14 Mon +1w>\n:PROPERTIES:\n:X: 1\n:END:\nplain body'), 'a body line opens the whole entry, planning line and properties included');
ok(await ta.evaluate((e) => e.value.slice(0, e.selectionStart).endsWith(':END:\n')), 'with the cursor on the line that was tapped');
await ta.fill('DEADLINE: <2026-12-20 Sun -2d>\n:PROPERTIES:\n:Y: 2\n:END:\nplain body');
await btn('Save').click();
ok((await value()).includes('* TODO A\nDEADLINE: <2026-12-20 Sun -2d>\n:PROPERTIES:\n:Y: 2\n:END:\nplain body'), 'saving writes the planning line and the drawer');

// Picker
await reset('* TODO A\nSCHEDULED: <2026-12-14 Mon +1w>\n');
await page.locator('#outline .ol-head .title').first().click();
await sheet.locator('.chip', { hasText: 'Scheduled' }).click();
ok((await rrow().locator('button.on', { hasText: 'On' }).count()) === 1 && (await btn('Remove').count()) === 1, 'the Scheduled picker has Repeat on for +1w and a Remove button');
ok((await sheet.locator('.seg button.on', { hasText: 'w' }).count()) >= 1, 'it shows the unit w');
await btn('Set').click();
ok((await value()) === '* TODO A\nSCHEDULED: <2026-12-14 Mon +1w>\n', `setting without changes keeps the repeater (${JSON.stringify(await value())})`);

await page.locator('#outline .ol-head .title').first().click();
await sheet.locator('.chip', { hasText: 'Scheduled' }).click();
await btn('d').click(); await btn('Repeat more').click(); await btn('++').click();
await btn('Set').click();
ok((await value()) === '* TODO A\nSCHEDULED: <2026-12-14 Mon ++2d>\n', `type, number and unit change the repeater (${JSON.stringify(await value())})`);

await page.locator('#outline .ol-head .title').first().click();
await sheet.locator('.chip', { hasText: 'Scheduled' }).click();
await rrow().getByRole('button', { name: 'Off', exact: true }).click(); await btn('Set').click();
ok((await value()) === '* TODO A\nSCHEDULED: <2026-12-14 Mon>\n', 'Repeat off takes it away');

await page.locator('#outline .ol-head .title').first().click();
await sheet.locator('.chip', { hasText: 'Scheduled' }).click();
await btn('Remove').click();
ok(!(await value()).includes('SCHEDULED'), `Remove takes the schedule away (${JSON.stringify(await value())})`);

await reset('* TODO A\n');
await page.locator('#outline .ol-head .title').first().click();
await btn('+ Add').click();
await sheet.getByRole('button', { name: /Deadline/ }).first().click();
ok((await btn('Warning').count()) === 0 && (await sheet.getByText('Warning', { exact: true }).count()) === 1 && (await btn('Remove').count()) === 0, 'a new deadline has Repeat and Warning but no Remove');
await sheet.locator('.timerow', { has: page.locator('span', { hasText: /^Warning$/ }) }).getByRole('button', { name: 'On', exact: true }).click();
await btn('Set').click();
ok(/DEADLINE: <\d{4}-\d\d-\d\d \w{3} -2d>/.test(await value()), `a deadline can take a warning (${JSON.stringify(await value())})`);
// Lines that do something: source blocks, formulas and dynamic blocks
await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); st['org-confirm-babel-evaluate'] = 'nil'; localStorage.setItem('serita.settings', JSON.stringify(st)); });
await page.reload(); await page.waitForSelector('.tab.current');
await reset('* A\n#+begin_src emacs-lisp\n(+ 1 2)\n#+end_src\n\n| 1 | 2 | |\n#+TBLFM: $3=$1+$2\n');
await page.locator('#outline .ol-line', { hasText: '(+ 1 2)' }).first().click();
ok(/Source block/.test(await sheet.locator('h2').textContent()) && (await btn('Run block').count()) === 1 && (await btn('Edit entry').count()) === 1, 'a line of a source block offers Run block, Edit code, Remove result and Edit entry');
await btn('Run block').click();
await page.waitForTimeout(500);
ok(/#\+RESULTS:\n: 3/.test(await value()), `Run block runs the block that was tapped (${JSON.stringify(await value())})`);
await page.locator('#outline .ol-line', { hasText: '(+ 1 2)' }).first().click();
await btn('Remove result').click();
ok(!/RESULTS/.test(await value()), 'Remove result takes the result away');
await page.locator('#outline .ol-line', { hasText: '#+TBLFM' }).first().click();
ok((await btn('Recalculate table').count()) === 1, 'a #+TBLFM line offers Recalculate table');
await btn('Recalculate table').click();
await page.waitForTimeout(300);
ok(/\| 1 \| 2 \| 3 \|/.test(await value()), `and it recalculates (${JSON.stringify(await value())})`);
await page.locator('#outline .ol-line', { hasText: '#+TBLFM' }).first().click();
await btn('Edit entry').click();
ok(/Edit entry/.test(await sheet.locator('h2').textContent()), 'every such line still has Edit entry');
await page.locator('.sheet').last().locator('button.dismiss').click();
await reset('* A\n#+BEGIN: clocktable :scope file\n#+END:\n');
await page.locator('#outline .ol-line', { hasText: '#+BEGIN: clocktable' }).first().click();
ok(/Dynamic block/.test(await sheet.locator('h2').textContent()) && (await btn('Update block').count()) === 1, 'a dynamic block line offers Update block');
await btn('Update block').click();
await page.waitForTimeout(400);
ok(/Clock summary at/.test(await value()), `and it fills the block (${JSON.stringify((await value()).slice(0, 80))})`);
await reset('* A\nSee note[fn:1] on <2026-12-14 Mon +1w> done\n* B\n[fn:1] The note.\n');
await page.locator('#outline .ol-line', { hasText: 'See note' }).first().click();
ok(/Timestamp/.test(await sheet.locator('h2').textContent()) && (await btn('Change <2026-12-14 Mon +1w>').count()) === 1 && (await sheet.getByRole('button', { name: /Go to .*\[fn:1\]/ }).count()) === 1, 'a line with a timestamp and a footnote offers to change the date, go to the footnote, or edit the entry');
await btn('Change <2026-12-14 Mon +1w>').click();
await sheet.locator('input').first().fill('2026-12-20');
await btn('Set').click();
ok((await value()).includes('<2026-12-20 Sun +1w>'), `Change keeps the repeater and moves the date (${JSON.stringify(await value())})`);
// List items: Toggle checkbox, Update cookie and Move
await reset('* H\n- one\n- two [0/0]\n  - [X] sub\n- three\n');
const itemRow = (t) => page.locator('#outline .ol-line', { hasText: t }).first();
await itemRow('one').click();
ok((await btn('Move down').count()) === 1 && (await btn('Toggle checkbox').count()) === 1 && (await btn('Update cookie').count()) === 0, 'the item sheet has Move, Toggle checkbox, and Update cookie only on an item with a cookie');
await btn('Toggle checkbox').click();
ok((await value()).includes('- [ ] one\n- two'), `Toggle checkbox adds a box (${JSON.stringify(await value())})`);
await itemRow('one').click(); await btn('Move down').click();
ok((await value()).startsWith('* H\n- two [1/1]\n  - [X] sub\n- [ ] one\n- three'), `Move down moves the item with its sublist (${JSON.stringify(await value())})`);
await reset('* H\n- two [0/0]\n  - [X] sub\n- three\n');
await itemRow('two').click();
ok((await btn('Update cookie').count()) === 1, 'an item with a cookie offers Update cookie');
await btn('Update cookie').click();
ok((await value()).includes('- two [1/1]'), `and it counts again (${JSON.stringify(await value())})`);
await itemRow('three').click(); await btn('Indent').click();
ok((await value()).includes('- two [1/1]\n  - [X] sub\n  - three'), `Indent puts the item under the one above (${JSON.stringify(await value())})`);
await reset('* H\nCLOCK: [2026-11-26 Thu 08:00]--[2026-11-26 Thu 09:15] =>  0:00\n');
await page.locator('#outline .ol-line', { hasText: 'CLOCK' }).first().click();
ok(/Clock line/.test(await sheet.locator('h2').textContent()), 'a finished CLOCK line offers Update time');
await btn('Update time').click();
ok((await value()).includes('=>  1:15'), `and it rewrites the total (${JSON.stringify(await value())})`);
ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join('; ') : ''}`);
await close();
process.exit(failed ? 1 : 0);
