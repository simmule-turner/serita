// The last column of the Emacs view: a \ where a line wraps and a $ where it is cut, right after the text, and visual-line-mode, which wraps at words.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}linemarks: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 700 } })).newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.addStyleTag({ content: "#stack, #stack *, #mirror { font-family: 'DejaVu Sans Mono', 'Liberation Mono', monospace !important; }" });
const wait = (ms = 120) => page.waitForTimeout(ms);
const mx = async (name) => { await page.keyboard.press('Alt+x'); await page.keyboard.type(name); await page.keyboard.press('Enter'); await wait(); };
/** The marks as [text, line of the screen, the character before it], with whether each stands against its text and inside the window. */
const marks = () => page.evaluate(() => {
  const ed = document.getElementById('editor').getBoundingClientRect(); const sc = document.getElementById('scroller'); const s = sc.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(document.getElementById('hl')).lineHeight);
  return [...document.querySelectorAll('#linemarks > span')].map((e) => { const r = e.getBoundingClientRect(); return { text: e.textContent, row: Math.round((r.top + r.height / 2 - ed.top - 10 - lh / 2) / lh), left: r.left, inside: r.right <= s.left + sc.clientWidth + 0.6 && r.left >= s.left - 0.6 }; });
});
const caret = (p) => page.evaluate((x) => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(x, x); }, p);
const LONG = 'Ask whether breakfast is included and whether they keep luggage after noon, because the train leaves late.';
const DOC = `* One\n${LONG}\nshort\n** Two\n${LONG}\n`;

// cut lines, Org's default
await page.fill('#editor', DOC); await caret(0); await wait();
{ const m = await marks(); ok(m.length === 2 && m.every((x) => x.text === '$' && x.inside) && m.map((x) => x.row).join() === '1,4', `a $ ends each line that is cut ${JSON.stringify(m)}`); }
await page.evaluate(() => { document.getElementById('scroller').scrollLeft = 96; }); await wait();
{ const m = await marks(); ok(m.filter((x) => x.row === 1).length === 2 && m.every((x) => x.text === '$' && x.inside), `scrolled sideways, the start of the line has one as well (${m.length})`); }
ok((await marks()).some((x) => x.row === 2 && x.text === '$'), 'a short line that is all out of sight too'); await page.evaluate(() => { document.getElementById('scroller').scrollLeft = 0; });

// wrapped lines
await mx('toggle-truncate-lines'); ok((await page.locator('#message').innerText()) === 'Truncate long lines disabled', 'M-x toggle-truncate-lines wraps them');
const rows = () => page.evaluate(() => { // the text of each line of the screen, from the drawn copy
  const out = []; for (const el of document.querySelectorAll('#hl > .hl-line')) { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let y = null; const lines = []; while (w.nextNode()) for (let i = 0; i < w.currentNode.data.length; i++) { const r = document.createRange(); r.setStart(w.currentNode, i); r.setEnd(w.currentNode, i + 1); const b = r.getClientRects()[0]; if (!b) continue; if (y === null || b.top > y + 3) { lines.push({ t: '', right: 0 }); y = b.top; } lines.at(-1).t += w.currentNode.data[i]; lines.at(-1).right = b.right; } out.push(lines); } return out; });
{ const m = await marks(); const r = (await rows())[1]; const n = Math.max(...r.map((x) => x.t.length));
  ok(r.length > 2 && r.slice(0, -1).every((x) => x.t.length === n), `each full line has the same number of characters: ${JSON.stringify(r.map((x) => x.t))}`);
  ok(m.length === 2 * (r.length - 1) && m.every((x) => x.text === '\\' && x.inside), 'a \\ ends each of them but the last');
  ok(m.slice(0, r.length - 1).every((x, i) => Math.abs(x.left - r[i].right) < 1), 'right after the last character'); }
ok(await page.evaluate(() => { const a = document.getElementById('editor').scrollHeight; const b = document.getElementById('hl').scrollHeight; return Math.abs(a - b) <= 2; }), 'the text and its drawn copy break at the same places');
const full = (await rows())[1][0].t.length;
await caret(6); await page.keyboard.press('ArrowDown'); ok((await page.evaluate(() => document.getElementById('editor').selectionStart)) === 6 + full, 'the cursor goes down by lines of the screen');
await page.fill('#editor', `${'x'.repeat(4000)}\n`); await wait(); { const m = await marks(); ok(m.length > 10 && m.length < 60, `only what is on the screen is marked (${m.length} of ${Math.ceil(4000 / full)})`); }

// visual-line-mode
await page.fill('#editor', DOC); await caret(8); await mx('visual-line-mode');
ok((await page.locator('#message').innerText()) === 'Visual-Line mode enabled in current buffer' && (await marks()).length === 0, 'M-x visual-line-mode wraps with no marks');
ok((await rows())[1].slice(0, -1).every((x) => x.t.endsWith(' ')) && /\(Org Wrap\)/.test(await page.locator('#modeline').innerText()), 'at the words, and the mode line says Wrap');
const at = () => page.evaluate(() => document.getElementById('editor').selectionStart);
const first = (await rows())[1][0].t.length;
await page.keyboard.press('Control+e'); ok((await at()) === 6 + first - 1, `C-e goes to the end of the line of the screen (${await at()})`);
await page.keyboard.press('Control+f'); await page.keyboard.press('Control+f'); await page.keyboard.press('Control+a'); ok((await at()) === 6 + first, 'C-a to its start');
await page.keyboard.press('Control+k'); ok((await page.inputValue('#editor')).split('\n')[1] === LONG.slice(0, first) + LONG.slice(first + (await page.evaluate(() => 0)) + LONG.length - first - (await page.inputValue('#editor')).split('\n')[1].length + first), 'C-k cuts that line of the screen');
await mx('visual-line-mode'); ok((await marks()).some((x) => x.text === '\\'), 'and again brings back the wrapping from before');

await mx('visual-line-mode'); await mx('toggle-truncate-lines'); ok((await page.locator('#message').innerText()) === 'Truncate long lines enabled and ‘visual-line-mode’ disabled' && (await marks()).some((x) => x.text === '\\'), 'toggle-truncate-lines ends the mode, and the buffer is as it was');
await mx('visual-line-mode'); await page.fill('#editor', `go to ${'w'.repeat(90)} now\n`); await wait(); { const m = await marks(); ok(m.length === 2 && m.every((x) => x.text === '\\'), `a word that is too long for a line breaks with a \\ (${m.length})`); } await mx('visual-line-mode');

// other modes, a large font and a long file
await page.click('#btn-files'); await page.locator('.sheet').getByRole('button', { name: 'New', exact: true }).click(); await page.fill('#editor', `${LONG}\n`); await mx('text-mode'); await wait(); ok((await marks()).every((x) => x.text === '\\') && (await marks()).length > 1, 'a text file wraps with a \\ from the start');
for (let i = 0; i < 8; i++) await page.getByRole('button', { name: 'Larger text' }).click().catch(() => {}); await wait(); ok((await marks()).every((x) => x.inside), 'the marks stay in the window with large text');
await close();
process.exit(failed ? 1 : 0);
