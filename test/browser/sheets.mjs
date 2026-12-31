// The Document view's heading, table-cell and list sheets: the same commands as the Emacs view, on buttons in rows of four.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}sheets: ${m}`); if (!c) failed++; };
const context = await browser.newContext({ viewport: { width: 393, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const view = async (name) => { await page.click('#btn-view'); await page.getByRole('button', { name, exact: true }).click(); };
const text = async () => { await view('Emacs'); const v = await page.inputValue('#editor'); await view('Document'); return v; };
const sheet = page.locator('#layer .sheet').last();
const item = (name) => sheet.getByRole('button', { name: new RegExp('^' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '( .*)?$') });
await page.fill('#editor', '* TODO One\n- first\n- second\n\n| a | b |\n|---+---|\n| 1 | 2 |\n* Two\n');
await view('Document');

await page.locator('.ol-head .title').first().click();
ok(await sheet.locator('.keypad .keys').count() === 3, 'the heading sheet has three rows of buttons');
const touch = await page.evaluate(() => [document.querySelector('#layer .scrim'), document.querySelector('#layer .sheet'), document.querySelector('#layer .sheet button'), document.querySelector('#layer .sheet .body') ?? document.querySelector('#layer .sheet')].map((e) => getComputedStyle(e).touchAction));
ok(touch.every((t) => t === 'pan-x pan-y'), `a panel and its scrim do not pinch-zoom (${touch.join(', ')})`);
for (const n of ['Add note', 'TODO heading', 'Heading ↔ text', 'Clock in', 'Clock out', 'Cancel clock']) ok(await item(n).count() === 1, `heading sheet has ${n}`);
await sheet.locator('.dots').click();
for (const n of ['Cut', 'Copy', 'Refile copy', 'Archive', 'Promote', 'Demote', 'Move up', 'Move down']) ok(await item(n).count() === 1, `heading sheet has ${n}`);
await item('ARCHIVE tag').click();
ok(/^\* TODO One\s+:ARCHIVE:/m.test(await text()), 'ARCHIVE tag tags the heading');
ok(await page.locator('.cell').count() === 0, 'and hides the subtree, as Emacs does');

await page.locator('.ol-head .title').first().click();
await item('+ Add').click().catch(() => {});
await page.locator('#layer .chip.add').click().catch(() => {});
for (const n of ['Property', 'Delete property', 'Timestamp', 'Note']) ok(await item(n).count() === 1, `Add has ${n}`);
await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
await view('Emacs');
await page.fill('#editor', (await page.inputValue('#editor')).replace(/ *:ARCHIVE:/, ''));
await view('Document');
if (await page.locator('.cell').count() === 0) await page.locator('.ol-head .chev').first().click();

await page.locator('.cell', { hasText: '1' }).first().click();
for (const n of ['Blank field', 'Copy down', 'Field info']) ok(await item(n).count() === 1, `cell sheet has ${n}`);
await sheet.locator('.dots').click();
for (const n of ['Copy cells', 'Import text', 'Transpose', 'Sum column', 'Debug formulas', 'Recalc mark']) ok(await item(n).count() === 1, `cell sheet has ${n}`);
await sheet.locator('.dots').click();
await item('Blank field').click();
ok(/\|\s*\|\s*2\s*\|/.test(await text()), 'Blank field clears the cell');

await page.locator('.ol-line', { hasText: 'second' }).click({ position: { x: 150, y: 8 } });
for (const n of ['Edit item', 'New item below', 'Change bullet', 'Repair numbers']) ok(await item(n).count() === 1, `list sheet has ${n}`);
await item('Change bullet').click();
ok(!/^- second$/m.test(await text()) && /second/.test(await text()), 'Change bullet changes the list bullet');

await page.click('#btn-menu'); await page.locator('.sheet').getByRole('button', { name: 'Commands', exact: true }).click();
await page.keyboard.type('add-note');
ok(await page.locator('.sheet .item', { hasText: 'add-note' }).count() > 0, 'Commands lists org-add-note in the Document view');
await page.locator('.sheet .item', { hasText: 'add-note' }).first().click();
ok(await page.locator('.sheet h2', { hasText: 'Which heading?' }).count() === 1, 'and asks which heading');

// every heading and list command of the Commands list works from the Document view, after asking which heading or item
for (let i = 0; i < 5; i++) { if (await page.locator('#layer .sheet').count()) await page.keyboard.press('Escape'); }
await view('Emacs');
await page.fill('#editor', '* TODO One\n- [ ] first\n- second\n* Two\n');
await view('Document');
const runCommand = async (name) => {
  await page.click('#btn-menu'); await page.locator('#layer .sheet').getByRole('button', { name: 'Commands', exact: true }).click();
  await page.keyboard.type(name);
  await page.locator('#layer .sheet .item', { hasText: new RegExp(`${name}(\\s|$)`) }).first().click({ timeout: 4000 });
  await page.waitForTimeout(120);
  const heading = await page.locator('#layer .sheet h2', { hasText: 'Which heading?' }).count();
  const itemAsk = await page.locator('#layer .sheet h2', { hasText: 'Which item?' }).count();
  if (heading || itemAsk) await page.locator('#layer .sheet .item').first().click();
  await page.waitForTimeout(250);
  const said = await page.locator('#message').innerText();
  for (let i = 0; i < 4; i++) if (await page.locator('#layer .sheet').count()) await page.keyboard.press('Escape');
  return { asked: heading + itemAsk, said };
};
for (const n of ['org-cycle', 'org-todo', 'org-shiftright', 'org-priority-up', 'org-metaright', 'org-metadown', 'org-copy-subtree', 'org-set-effort', 'org-schedule', 'org-set-tags-command', 'org-set-property', 'org-clock-in', 'org-archive-subtree', 'org-add-note', 'org-delete-property']) {
  const r = await runCommand(n);
  ok(r.asked === 1 && !/^Not (at|in)/.test(r.said), `${n} runs from the Document view after asking which heading (${r.said.slice(0, 30)})`);
}
for (const n of ['org-toggle-checkbox', 'org-ctrl-c-minus', 'org-list-repair', 'org-sort']) {
  const r = await runCommand(n);
  ok(r.asked === 1 && !/^Not (at|in)/.test(r.said), `${n} runs from the Document view after asking which item (${r.said.slice(0, 30)})`);
}

console.log(errors.length ? errors.join('\n') : '');
ok(errors.length === 0, 'no page errors');
await close();
process.exit(failed ? 1 : 0);
