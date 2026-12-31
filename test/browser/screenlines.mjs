// The keys that work on the line of the screen, in a window of 40 columns: with visual-line-mode and with plain wrapping, as Emacs 30.1 answered them (conformance
// 0.1.274). Line 4 of the text, which has a long address, is left out: a browser may break it after a hyphen, and Emacs only at a space.
import { readFileSync } from 'node:fs';
import { start } from './harness.mjs';

const { doc, cases } = JSON.parse(readFileSync(new URL('../fixtures/emacs-screen-lines-274.json', import.meta.url), 'utf8'));
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}screenlines: ${m}`); if (!c) failed++; };
const key = (k) => { const m = /^((?:[CMS]-)*)(.+)$/s.exec(k); const mods = [m[1].includes('C-') && 'Control', m[1].includes('M-') && 'Alt', m[1].includes('S-') && 'Shift'].filter(Boolean); return [...mods, { '<home>': 'Home', '<end>': 'End', '<backspace>': 'Backspace', SPC: 'Space' }[m[2]] ?? m[2]].join('+'); };
for (const mode of ['wrap', 'words']) {
  const page = await (await browser.newContext({ viewport: { width: 700, height: 900 } })).newPage();
  page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
  await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
  await page.addStyleTag({ content: "#stack, #stack *, #mirror { font-family: 'DejaVu Sans Mono', 'Liberation Mono', monospace !important; font-size: 14px !important }" });
  const mx = async (c) => { await page.keyboard.press('Alt+x'); await page.keyboard.type(c); await page.keyboard.press('Enter'); await page.waitForTimeout(60); };
  await page.fill('#editor', doc); await mx('text-mode'); if (mode === 'words') await mx('visual-line-mode');
  const cell = await page.evaluate(() => { const p = document.createElement('span'); p.textContent = '0'.repeat(100); p.style.cssText = 'position:absolute;visibility:hidden'; document.getElementById('stack').append(p); const w = p.getBoundingClientRect().width / 100; p.remove(); return w; });
  await page.setViewportSize({ width: Math.round(24 + cell * 39.5), height: 900 }); await page.waitForTimeout(100);
  const wrong = []; let n = 0;
  for (const [, line, col, keys, text, l, c] of cases.filter((x) => x[0] === mode)) {
    if ((await page.inputValue('#editor')) !== doc) await page.fill('#editor', doc);
    await page.evaluate(([a, b]) => { const e = document.getElementById('editor'); const at = e.value.split('\n').slice(0, a - 1).join('\n').length + (a > 1 ? 1 : 0); e.focus(); e.setSelectionRange(at + b, at + b); }, [line, col]);
    await page.keyboard.press('Control+g');
    for (const k of keys.split(' ').flatMap((x) => (x === '-1' ? ['-', '1'] : [x]))) await page.keyboard.press(key(k));
    const r = await page.evaluate(() => { const e = document.getElementById('editor'); const p = e.selectionDirection === 'backward' ? e.selectionStart : e.selectionEnd; const b = e.value.slice(0, p).split('\n'); return { text: e.value, l: b.length, c: b.at(-1).length }; });
    n++;
    if (r.text !== (text ?? doc) || r.l !== l || r.c !== c) wrong.push(`${line}.${col} ${keys}: ${r.l}.${r.c}, Emacs ${l}.${c}`);
  }
  ok(wrong.length === 0, `${mode}: ${n} cases ${wrong.slice(0, 6).join('; ')}`);
  await page.close();
}
await close();
process.exit(failed ? 1 : 0);
