// C-f, C-b, C-n, C-p and the arrows with a count (C-u), as the Emacs manual describes numeric arguments: that many times, the other way when negative, up to the end of the buffer.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}motioncount: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 1000, height: 800 } })).newPage();
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.addInitScript(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true' })));
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.fill('#editor', Array.from({ length: 12 }, (_, i) => `line ${String.fromCharCode(97 + i)} abcdef`).join('\n').replace('line d abcdef', 'x'));
const C = { u: 'Control+u', f: 'Control+f', b: 'Control+b', n: 'Control+n', p: 'Control+p' };
const run = async (line, col, ...keys) => {
  await page.evaluate(([l, k]) => { const e = document.getElementById('editor'); e.focus(); const o = e.value.split('\n').slice(0, l - 1).join('\n').length + (l > 1 ? 1 : 0) + k; e.setSelectionRange(o, o); }, [line, col]);
  for (const k of keys) await page.keyboard.press(C[k] ?? k);
  return page.evaluate(() => { const e = document.getElementById('editor'); const b = e.value.slice(0, e.selectionStart).split('\n'); return `${b.length}:${b.at(-1).length} ${/of buffer/.exec(document.getElementById('message').textContent)?.input ?? ''}`.trim(); });
};
for (const [line, col, keys, want] of [
  [1, 2, ['f'], '1:3'], [1, 2, ['u', 'f'], '1:6'], [1, 2, ['u', 'u', 'f'], '2:4'], [1, 2, ['u', '3', 'f'], '1:5'], [1, 6, ['u', '-', 'f'], '1:5'], [1, 6, ['u', 'b'], '1:2'], [1, 6, ['u', '-', '2', 'b'], '1:8'], [1, 6, ['u', '0', 'f'], '1:6'],
  [1, 2, ['u', 'b'], '1:0 Beginning of buffer'], [12, 11, ['u', 'f'], '12:13 End of buffer'],
  [1, 6, ['u', 'n'], '5:6'], [1, 6, ['u', '2', 'n', 'n', 'n'], '5:6'], [6, 3, ['u', 'p'], '2:3'], [6, 3, ['u', '-', '2', 'n'], '4:1'], [6, 3, ['u', '-', 'p'], '7:3'], [11, 3, ['u', 'n'], '12:13 End of buffer'], [1, 6, ['f', 'u', 'n', 'n'], '6:7'],
  [1, 6, ['u', 'ArrowDown'], '5:6'], [1, 2, ['u', 'ArrowRight'], '1:6'], [6, 3, ['u', 'ArrowUp', 'ArrowUp'], '1:3'], [1, 2, ['u', 'ArrowRight', 'f'], '1:7'],
]) { const got = await run(line, col, ...keys); ok(got === want, `${keys.join(' ')} from ${line}:${col} gives ${want}${got === want ? '' : `, not ${got}`}`); }
// C-a and C-e: the line n - 1 further on
for (const [line, col, keys, want] of [[3, 4, ['u', 'Control+a'], '6:0'], [3, 4, ['u', '2', 'Control+e'], '4:1'], [3, 4, ['u', '1', 'Control+a'], '3:0'], [3, 4, ['u', '0', 'Control+a'], '2:0'], [3, 4, ['u', '-', 'Control+e'], '1:13'], [11, 4, ['u', 'Control+a'], '12:0'], [2, 4, ['u', '-', '9', 'Control+a'], '1:0']]) { const got = await run(line, col, ...keys); ok(got === want, `${keys.join(' ')} from ${line}:${col} gives ${want}${got === want ? '' : `, not ${got}`}`); }
// C-v and M-v, as in a terminal Emacs (conformance 0.1.251 sc-*). A keyboard's own C-v pastes, so god-mode types them.
await page.fill('#editor', Array.from({ length: 100 }, (_, i) => `line ${i + 1} abc\n`).join(''));
const lh = await page.evaluate(() => parseFloat(getComputedStyle(document.getElementById('editor')).lineHeight));
const screen = async (line, ...keys) => {
  await run(line, 3); await page.evaluate(() => { document.getElementById('scroller').scrollTop = 0; });
  await page.keyboard.press('Escape'); for (const k of keys) { await page.keyboard.press(k); await page.waitForTimeout(30); }
  const r = await page.evaluate((h) => { const e = document.getElementById('editor'); const b = e.value.slice(0, e.selectionStart).split('\n'); const s = document.getElementById('scroller'); return { line: b.length, col: b.at(-1).length, top: 1 + Math.round(s.scrollTop / h), rows: Math.floor(s.clientHeight / h), end: s.scrollTop + s.clientHeight >= s.scrollHeight - 1, message: document.getElementById('message').textContent }; }, lh);
  await page.keyboard.press('Escape'); return r;
};
let v = await screen(1, 'v'); const full = v.rows - 2;
ok(v.top === 1 + full && v.line === v.top && v.col === 0, `C-v goes a screen less two lines, the cursor at the top (${JSON.stringify(v)})`);
v = await screen(1, 'u', '3', 'v'); ok(v.top === 4 && v.line === 4 && v.col === 0, `C-u 3 C-v goes three lines (${JSON.stringify(v)})`);
v = await screen(20, 'u', '3', 'v'); ok(v.top === 4 && v.line === 20 && v.col === 3, `the cursor stays on its text while it shows (${JSON.stringify(v)})`);
v = await screen(1, 'v', 'u', '-', 'v'); ok(v.top === 1, `C-u - C-v goes a screen back (${JSON.stringify(v)})`);
v = await screen(1, 'v', 'g', 'v'); ok(v.top === 1 && v.line === 1 + full && v.col === 0, `M-v goes back, and the cursor stays while it shows (${JSON.stringify(v)})`);
v = await screen(1, 'v', 'u', '3', 'g', 'v'); ok(v.top === 1 + full - 3 && v.line === 1 + full, `C-u 3 M-v goes back three lines (${JSON.stringify(v)})`);
v = await screen(5, 'g', 'v'); ok(v.top === 1 && v.line === 5 && v.col === 3 && v.message === 'Beginning of buffer', `M-v at the top says so and leaves the cursor (${JSON.stringify(v)})`);
v = await screen(1, 'v', 'v', 'v', 'v', 'v', 'v'); ok(v.end && v.message === 'End of buffer', `C-v at the end says so (${JSON.stringify(v)})`);
// digits typed after C-u belong to the count, and a character after it goes in that often
const typed = async (...keys) => { await page.fill('#editor', 'ab\n'); await run(1, 1, ...keys); return page.evaluate(() => document.getElementById('editor').value); };
for (const [keys, want] of [[['u', 'x'], 'axxxxb\n'], [['u', '3', 'x'], 'axxxb\n'], [['u', '1', '2', 'x', 'y'], `a${'x'.repeat(12)}yb\n`], [['u', '0', 'x'], 'ab\n'], [['3', '-'], 'a3-b\n'], [['u', '2', 'x', 'y'], 'axxyb\n']]) { const got = await typed(...keys); ok(got === want, `${keys.join(' ')} gives ${JSON.stringify(got)}`); }
await page.fill('#editor', 'abcdefghijkl\n');
// once each in god-mode
await run(1, 2); await page.keyboard.press('Escape'); for (const k of ['u', 'f']) await page.keyboard.press(k);
ok(await page.evaluate(() => document.getElementById('editor').selectionStart) === 6, 'u f in god-mode');
await close();
process.exitCode = failed ? 1 : 0;
