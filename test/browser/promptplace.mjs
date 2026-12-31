// Where the question bar stands when sheets are open: a search ends when a command of the toolbar starts, a question from before a sheet waits behind it,
// and one asked from a sheet stands in front with the whole sheet above it.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}promptplace: ${m}`); if (!c) failed++; };
const ctx = await browser.newContext({ viewport: { width: 390, height: 760 }, godStays: true });
const errors = [];
const open = async (view = 'text') => {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/`);
  await page.waitForSelector('.tab.current');
  await page.evaluate((v) => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': v })), view);
  await page.reload();
  await page.waitForSelector('.tab.current');
  if (view === 'text') {
    await page.fill('#editor', '* TODO One two :work:\nSCHEDULED: <2026-01-05 Mon>\ntwo text\n* Two :home:\ntwo\n#+begin_src js\nlet a;\n#+end_src\n');
    await page.evaluate(() => editor.setSelectionRange(0, 0));
  }
  return page;
};
const command = async (page, name) => { await page.click('#btn-commands'); await page.waitForSelector('#findbar .field > :is(input, textarea)'); await page.keyboard.type(name); await page.keyboard.press('Enter'); await page.waitForTimeout(250); };
/** What stands where: the question, the top sheet and what is at the middle of the sheet's last line. */
const look = (page) => page.evaluate(() => {
  const s = [...document.querySelectorAll('#layer .sheet')].at(-1);
  const bar = document.getElementById('findbar');
  const box = s?.getBoundingClientRect();
  const q = bar.getBoundingClientRect();
  const at = (x, y) => document.elementFromPoint(x, y);
  return {
    sheet: s?.getAttribute('aria-label') ?? null, asked: !bar.hidden, prompt: bar.querySelector('.prompt')?.textContent ?? '',
    whole: !!s && [8, box.width / 2, box.width - 8].every((x) => s.contains(at(box.left + x, box.bottom - 3))), // nothing lies over the last line of the sheet
    front: !bar.hidden && bar.contains(at(q.left + q.width / 2, q.top + q.height / 2)),
    list: (() => { const l = document.getElementById('completions'); if (l.hidden || !l.getClientRects().length) return null; const r = l.getBoundingClientRect(); return l.contains(at(r.left + r.width / 2, r.bottom - 6)) && l.contains(at(r.left + r.width / 2, r.top + 6)); })(),
    bottom: box ? Math.round(innerHeight - box.bottom) : null, focus: s?.contains(document.activeElement) ?? false, value: bar.querySelector('.field > :is(input, textarea)')?.value ?? '',
  };
});

// ---- A search ----
const BUTTONS = ['btn-files', 'btn-agenda', 'btn-view', 'btn-menu'];
let page = await open();
for (const b of BUTTONS) {
  await page.evaluate(() => { editor.focus(); editor.setSelectionRange(0, 0); });
  await page.click('#btn-find');
  await page.keyboard.type('two');
  await page.click(`#${b}`);
  await page.waitForSelector('.sheet');
  const r = await look(page);
  ok(!r.asked && r.whole, `${b} ends the search and the whole sheet shows (${JSON.stringify(r)})`);
  ok(await page.evaluate(() => editor.selectionStart === '* TODO One two'.length), `${b}: the cursor stays after the match`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(80);
}
await page.click('#btn-find');
await page.keyboard.type('two');
await page.click('#btn-files');
await page.locator('.sheet').getByRole('button', { name: 'Save as', exact: true }).click();
await page.waitForTimeout(300);
{ const r = await look(page); ok(!/search/i.test(r.prompt) && (r.sheet === null || r.whole), `Save as after a search: nothing covers it (${JSON.stringify(r)})`); }
await page.close();

page = await open('outline');
await page.click('#btn-find');
await page.keyboard.type('e');
await page.click('#btn-menu');
await page.waitForSelector('.sheet');
{ const r = await look(page); ok(!r.asked && r.whole, 'the same in the Document view'); }
await page.close();

// ---- Query replace ends too ----
page = await open();
await command(page, 'query-replace');
await page.keyboard.type('two'); await page.keyboard.press('Enter'); await page.waitForTimeout(100);
await page.keyboard.type('2'); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
ok(/Query replacing/.test((await look(page)).prompt), 'query replace asks');
await page.click('#btn-files');
await page.waitForSelector('.sheet');
{ const r = await look(page); ok(!r.asked && r.whole && !(await page.inputValue('#editor')).includes('One 2'), `Files ends query replace, and nothing was replaced (${JSON.stringify(r)})`); }
await page.close();

// ---- Any other question waits ----
page = await open();
await command(page, 'goto-line');
await page.keyboard.type('3');
await page.click('#btn-files');
await page.waitForSelector('.sheet');
{ const r = await look(page); ok(r.asked && !r.front && r.whole && r.focus, `a question from before waits behind the sheet, which has the keys (${JSON.stringify(r)})`); }
ok(await page.evaluate(() => { const m = document.getElementById('message').getBoundingClientRect(); return m.height > 0; }), 'the message line has its place, as with any sheet');
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
{ const r = await look(page); ok(r.asked && r.front && r.value === '3' && await page.evaluate(() => document.querySelector('#findbar .field > :is(input, textarea)') === document.activeElement), 'it is back with what was typed when the sheet closes'); }
await page.keyboard.press('Enter');
await page.waitForTimeout(100);
ok(await page.evaluate(() => editor.value.slice(0, editor.selectionStart).split('\n').length === 3), 'and it can be answered');

// ---- A question asked from a sheet ----
await command(page, 'org-agenda-list');
await page.waitForSelector('.sheet.agenda');
for (const [key, what] of [['j', 'a date'], ['/', 'a filter'], [':', 'tags']]) {
  await page.keyboard.press(key);
  await page.waitForTimeout(200);
  const r = await look(page);
  if (!r.asked) { console.log(`       ${key} asks nothing in the bar`); continue; }
  ok(r.front && r.whole && r.bottom > 40 && r.list !== false, `the agenda stands above the question for ${what} (${JSON.stringify(r)})`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/pp-${key.charCodeAt(0)}.png` });
  await page.keyboard.press('Control+g');
  await page.waitForTimeout(100);
  const after = await look(page);
  ok(!after.asked && after.whole && after.bottom < 40, 'and takes its place again after the answer');
}
await page.close();

// ---- The bar of an edit in progress ----
page = await open();
await page.evaluate(() => { const p = editor.value.indexOf('let a'); editor.focus(); editor.setSelectionRange(p, p); });
await command(page, 'org-edit-special');
await page.click('#btn-menu');
await page.waitForSelector('.sheet');
{ const r = await look(page); ok(r.whole, `the sheet is whole while a block is edited (${JSON.stringify(r)})`); }
if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/pp-edit.png` });
await page.close();

ok(errors.length === 0, `no errors on the page ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
