// Outline: tapping lines opens the entry or file header editor; the Scheduled picker has Repeat, Warning and Remove.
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
await page.click('#btn-view'); await page.getByRole('button', { name: 'Outline', exact: true }).click();
const reset = async (text) => { await page.click('#btn-view'); await page.getByRole('button', { name: 'Text', exact: true }).click(); await page.fill('#editor', text); await page.click('#btn-view'); await page.getByRole('button', { name: 'Outline', exact: true }).click(); };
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
ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join('; ') : ''}`);
await close();
process.exit(failed ? 1 : 0);
