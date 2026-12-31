// The cases of conformance 0.1.251, 0.1.252, 0.1.253, 0.1.254 and 0.1.256 typed key by key into the Emacs view of headless Chrome, and compared with what the same keys did in a terminal Emacs:
// the text, the lines that show and the cursor. Keys that start with C-x and C-c are typed in god-mode, as a person does on a keyboard.
// node test/browser/typed.mjs [group or case ...]   runs only those (kc, kr, kq, ks, rg, sp, cx, sf, td, pr); --list prints every difference in full, and --share 2/6 runs the second of six shares.
import { readFileSync } from 'node:fs';
import { start, godKeys } from './harness.mjs';

const CASES = ['251', '252', '253', '254', '256'].flatMap((n) => JSON.parse(readFileSync(new URL(`../fixtures/typed-${n}.json`, import.meta.url), 'utf8')));
// Differences that are meant, or that wait: id, and why.
const KNOWN = {
  'sk-31': 'M-s o shows its list in the one window there is, as M-s o does outside a search',
  'cx-14': 'the cursor starts in hidden text; core/outline.js is tested on it', 'cx-15': 'as cx-14', 'cx-16': 'as cx-14', 'rg-07': 'Serita has no sort-lines', 'rg-10': 'switch-to-buffer makes no new buffer', 'rg-11': 'the case closes a tab under the name f.org', 'rg-12': 'the case closes a tab under the name f.org',
  'rg-13': 'set up by a Lisp form', 'rg-14': 'the lines outside the narrowed part are not in the editor', 'rg-16': 'one window', 'rg-48': 'the driver has no é key', 'rg-61': 'list-registers opens a tab',
  'sf-09': 'the terminal has no S-TAB', 'pr-10': 'set up by a Lisp form',
  ...Object.fromEntries(['00', '01', '02', '04', '05'].map((n) => [`ks-b${n}`, 'Emacs runs the wrong key while it edits, and saves the macro that Serita saves'])), 'ks-b03': 'Emacs asks for the keys at once',
  ...Object.fromEntries(['164', '167'].map((n) => [`sc-${n}`, 'the cursor stays in hidden text in Emacs, and goes to the heading above here'])), ...Object.fromEntries(['174', '176', '178'].map((n) => [`sc-${n}`, 'the lines outside the narrowed part are not in the editor; the case after each widens and matches'])),
  'mc-80': 'the end of a folded line is after its dots', ...Object.fromEntries(['03', '04', '05', '06', '07', '19', '21'].map((n) => [`se-${n}`, 'as ks-b00'])), ...Object.fromEntries(['16', '17'].map((n) => [`sk-${n}`, 'M-DEL stays in the search field'])),
  ...Object.fromEntries(['38', '99', '100', '101'].map((n) => [`sk-${n}`, 'the search goes on, and the match is selected here'])), 'sk-72': 'M-c with a capital: Emacs keeps the match of the first letter', 'sk-81': 'the terminal has no S-TAB', 'sk-88': 'the driver puts the text in, which can be undone',
  ...Object.fromEntries(['84', '85', '94', '95'].map((n) => [`sk-${n}`, 'C-x and C-c in the search field are cut and copy'])), 'sk-102': 'the driver types ESC, which leaves the search; searchkeys.mjs has M-TAB',
  'mc-203': 'a character typed no times changes nothing here', ...Object.fromEntries(['198', '204', '219', '234'].map((n) => [`mc-${n}`, 'Emacs moves or loses text with RET 0 or less; Serita does nothing, or says that the number is wrong'])),
  ...Object.fromEntries(['11', '20', '26'].map((n) => [`sp-b${n}`, 'the cursor stays in hidden text in Emacs, and goes to the heading above here'])),
};
const args = process.argv.slice(2);
const [share, shares] = args.includes('--share') ? args.splice(args.indexOf('--share'), 2)[1].split('/').map(Number) : [1, 1];
const only = args.filter((a) => !a.startsWith('-'));
const full = process.argv.includes('--list');
const NAMES = { RET: 'Enter', TAB: 'Tab', SPC: 'Space', DEL: 'Backspace', ESC: 'Escape', 'S-TAB': 'Shift+Tab' };
const { base, browser, close } = await start();
let failed = 0; let passed = 0;

async function run(c) {
  if (KNOWN[c.id] && only.length === 0) return;
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(6000);
  const set = { 'view.mode': 'text' };
  const detail = /org-show-context-detail '(\(\(default \. [a-z-]+\)\))/.exec(c.before ?? '');
  if (/org-special-ctrl-a\/e t/.test(c.before ?? '')) set['org-special-ctrl-a/e'] = 't';
  if (detail) set['org-show-context-detail'] = detail[1];
  await ctx.addInitScript((s) => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify(s)); }, set);
  await page.goto(`${base}/`);
  await page.waitForSelector('.tab.current');
  await page.evaluate(([t, l, k]) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.focus(); const o = t.split('\n').slice(0, l - 1).join('\n').length + (l > 1 ? 1 : 0) + k; e.setSelectionRange(o, o); }, [c.input, c.line, c.col]);
  const g = godKeys(page);
  const god = () => page.locator('#godpad').isVisible();
  if (/org-overview/.test(c.before ?? '')) {
    await page.keyboard.press('Shift+Tab');
    await page.evaluate(() => document.getElementById('editor').setSelectionRange(0, 0));
  }
  let prev = '';
  const base1 = (x) => NAMES[x] ?? x;
  let at = -1;
  const keys = c.keys.replace(/(?:C-u )?C-x r SPC p/g, 'M-x "point-to-register" RET p').replace(/C-x C-k SPC/, 'M-x "kmacro-step-edit-macro" RET').match(/"[^"]*"|\S+/g) ?? [];
  for (const k of keys) {
    at += 1;
    const direct = k === 'C-u' && !(await god()) && /^(?:"|C-.$|M-|RET|TAB|DEL)/.test(keys.slice(at + 1).find((x) => !/^(?:\d|-|C-u)$/.test(x)) ?? '') && !/^C-[xchgk]$/.test(keys.slice(at + 1).find((x) => !/^(?:\d|-|C-u)$/.test(x)) ?? ''); // a count before a key that is typed outside god-mode
    const inField = await page.evaluate(() => document.activeElement?.tagName === 'INPUT' || document.activeElement?.closest('#findbar') != null);
    if (k.startsWith('"')) await page.keyboard.type(k.slice(1, -1), { delay: 10 });
    else if (NAMES[k]) { if (await god()) await g.plain(NAMES[k]); else await page.keyboard.press(NAMES[k]); }
    else if (k === 'C-SPC') await page.keyboard.press('Control+Space');
    else if (/^C-M-./.test(k)) await page.keyboard.press(`Control+Alt+${base1(k.slice(4))}`);
    else if (/^M-./.test(k)) await page.keyboard.press(`Alt+${base1(k.slice(2))}`);
    else if (/^C-./.test(k)) { if (inField || direct || (!/[xcuhgk]/.test(k[2]) && !(await god()))) await page.keyboard.press(`Control+${base1(k.slice(2))}`); else await g.ctrl(k.slice(2)); }
    else if (await god()) { if (k === 'q' && prev === 'C-x') await page.keyboard.press('Space'); await g.plain(k); }
    else await page.keyboard.press(k);
    await page.waitForTimeout(25);
    prev = k;
  }
  await page.waitForTimeout(100);
  const got = await page.evaluate(() => { const e = document.getElementById('editor'); return { text: e.value, at: e.selectionStart, message: document.getElementById('message').textContent }; });
  await ctx.close();
  const hidden = new Set(c.emacs.hidden);
  const shown = c.emacs.text.split('\n').map((x, i) => [i + 1, x]).filter(([n]) => !hidden.has(n));
  const tidy = (t) => t.replace(/…|\.\.\.$/gm, '').replace(/ +$/gm, '');
  const want = tidy(shown.map((x) => x[1]).join('\n'));
  const have = tidy(got.text);
  const before = got.text.slice(0, got.at).split('\n');
  const cursor = [before.length, before.at(-1).length];
  const wantCursor = [shown.findIndex(([n]) => n === c.emacs.line) + 1, c.emacs.col];
  const same = want === have;
  const placed = String(cursor) === String(wantCursor);
  const fine = same && placed && errors.length === 0;
  if (KNOWN[c.id]) { if (fine) console.log(`note  typed: ${c.id} now matches (${KNOWN[c.id]})`); return; }
  if (fine) { passed++; return; }
  failed++;
  console.log(`FAIL  typed: ${c.id} ${c.question} | ${c.keys}${same ? '' : `\n        Emacs  ${JSON.stringify(full ? want : want.slice(0, 160))}\n        Serita ${JSON.stringify(full ? have : have.slice(0, 160))}`}${placed ? '' : `\n        cursor ${wantCursor}, Serita ${cursor}`}\n        ${JSON.stringify(c.emacs.errors)} ${JSON.stringify(got.message)} ${errors.join('; ')}`);
}

const cases = CASES.filter((c) => only.length === 0 || only.some((o) => c.id === o || c.id.startsWith(`${o}-`))).filter((_, i) => i % shares === share - 1);
const queue = [...cases];
await Promise.all([1, 2, 3].map(async () => { for (let c = queue.shift(); c; c = queue.shift()) { try { await run(c); } catch (e) { failed++; console.log(`FAIL  typed: ${c.id} ${e.message.slice(0, 200)}`); } } }));
console.log(`${failed ? 'FAIL  ' : 'ok    '}typed: ${passed} cases do what Emacs does, ${failed} differ`);
await close();
process.exit(failed ? 1 : 0);
