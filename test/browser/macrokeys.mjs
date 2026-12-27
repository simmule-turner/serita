// Keyboard macros key by key against Emacs 30.1 (conformance 0.1.266): each case of test/fixtures/macro-keys.json is typed into the Text view of headless Chrome, and the text, the cursor, whether
// a macro is still being defined, the last macro, the counter and the ring are compared with what the same keys left in a terminal Emacs.
// node test/browser/macrokeys.mjs [case or group ...]; --share 2/4 runs the second of four shares.
import { readFileSync } from 'node:fs';
import { start } from './harness.mjs';

const args = process.argv.slice(2);
const [share, shares] = args.includes('--share') ? args.splice(args.indexOf('--share'), 2)[1].split('/').map(Number) : [1, 1];
const CASES = JSON.parse(readFileSync(new URL('../fixtures/macro-keys.json', import.meta.url), 'utf8')).filter((c) => !args.length || args.includes(c.id) || args.includes(c.group)).filter((_, i) => i % shares === share - 1);
const { base, browser, close } = await start();
const NAMES = { RET: 'Enter', TAB: 'Tab', SPC: 'Space', DEL: 'Backspace', ESC: 'Escape' };
// What the test needs from inside the app: C-x and C-c, which a keyboard without god-mode leaves to the browser, and the state of the macros.
const INSIDE = `
;window.__s = {
  chord(k) { const mb = mini.active(); const was = godControl.on; godControl.on = () => true; try { if (mb) createFieldTarget({ mb, fieldKeys, sending: godControl.sending, message: (...a) => message(...a), beep: () => beep() }).chord(k); else runChord(k, { preventDefault() {} }, true); } finally { godControl.on = was; } },
  busy: () => kmacro.replaying > 0 && !(mini.active() && (!kmacro.more || !kmacro.given)), reading: () => !!keys.reading(), pending: () => keymap.pending() !== '',
  state() { const b = currentBuffer(); const before = b.text.slice(0, cursorOffset()).split('\\n'); return { text: b.text, line: before.length, col: before.at(-1).length, defining: kmacro.defining !== null, last: kmacro.last ? unitsOf(kmacro.last).map((u) => u.key).join(' ') : '', counter: kmacro.counter, ring: kmacro.ring.length }; },
};`;
let failed = 0; let passed = 0;
async function run(c) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, godStays: true });
  try {
    await ctx.route('**/app/main.js*', async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, body: await r.text() + INSIDE }); });
    const page = await ctx.newPage(); page.setDefaultTimeout(6000);
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await ctx.addInitScript(() => { localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true' })); });
    await page.goto(`${base}/`); await page.waitForSelector('.tab.current'); await page.waitForFunction(() => window.__s);
    await page.evaluate(([t, l, k]) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.focus(); const o = t.split('\n').slice(0, l - 1).join('\n').length + (l > 1 ? 1 : 0) + k; e.setSelectionRange(o, o); }, [c.input, c.line, c.col]);
    for (const k of c.keys.split(' ')) {
      const how = await page.evaluate(() => (window.__s.reading() ? 'read' : window.__s.pending() ? 'pending' : ''));
      if (how !== 'read' && (/^(?:C-|M-)./.test(k) || how === 'pending')) await page.evaluate((x) => { window.__s.chord(x); }, k);
      else await page.keyboard.press((NAMES[k] ?? k).replace(/^C-(?=.)/, 'Control+').replace(/^M-(?=.)/, 'Alt+'));
      await page.waitForTimeout(k === 'e' || k === 'RET' || /^[CM]-/.test(k) ? 25 : 10);
      await page.waitForFunction(() => !window.__s.busy(), null, { timeout: 5000 }).catch(() => {});
    }
    await page.waitForTimeout(100);
    const got = await page.evaluate(() => window.__s.state());
    const bad = Object.keys(c.emacs).filter((k) => (k === 'text' ? got.text.replace(/ +$/gm, '') : got[k]) !== c.emacs[k]);
    if (!bad.length && !errors.length) { passed++; return; }
    failed++; console.log(`FAIL  macrokeys: ${c.id} ${c.keys}${bad.map((k) => `\n        ${k}: Emacs ${JSON.stringify(c.emacs[k])}, Serita ${JSON.stringify(got[k])}`).join('')}${errors.join('; ')}`);
  } catch (e) { failed++; console.log(`FAIL  macrokeys: ${c.id} ${e.message.slice(0, 200)}`); } finally { await ctx.close(); }
}
const queue = [...CASES];
await Promise.all([1, 2, 3].map(async () => { for (let c = queue.shift(); c; c = queue.shift()) await run(c); }));
console.log(`${failed ? 'FAIL  ' : 'ok    '}macrokeys: ${passed} macros do what Emacs does, ${failed} differ`);
await close(); process.exit(failed ? 1 : 0);
