// Commands of the matrix (conformance 0.1.258 and 0.1.259) in the app: each starts at a place of one of nine small documents, some with a setting changed, some with a region or folded, and the
// text and the cursor afterwards are those Emacs 30.1 gave. The keys are dispatched as events inside the page, which makes a case take a few milliseconds.
// Where a document has links, or a case hides the markers of emphasis, the Emacs view hides a part of the text: the whole text and the place in it are compared. A case that starts in a hidden part runs with links in full.
//   node test/browser/matrix.mjs [command ...] [--share 2/6] [--links]    --links runs only the cases with links
import { readFileSync } from 'node:fs';
import { start } from './harness.mjs';
import { TEXT_KEYS } from '../../app/ui/keys.js';
import { loadInit } from '../../core/init.js';
import { orgLooks } from '../../core/orgfaces.js';

const fx = JSON.parse(readFileSync(new URL('../fixtures/matrix-app.json', import.meta.url), 'utf8'));
const more = JSON.parse(readFileSync(new URL('../fixtures/matrix-keys.json', import.meta.url), 'utf8')); // selections, folds, searches and query replace, with marks set by C-SPC (conformance 0.1.262)
const undo = JSON.parse(readFileSync(new URL('../fixtures/matrix-undo.json', import.meta.url), 'utf8')); // searches and undo (conformance 0.1.263)
const terms = JSON.parse(readFileSync(new URL('../fixtures/matrix-terms.json', import.meta.url), 'utf8')); // the cursor before a keyword, and items with a term (conformance 0.1.268)
for (const c of terms.cases) if (c.init !== undefined) c.init += fx.inits.length;
fx.inits.push(...terms.inits);
const tab = JSON.parse(readFileSync(new URL('../fixtures/matrix-tab.json', import.meta.url), 'utf8')); // TAB on empty headings and items (conformance 0.1.269)
for (const c of tab.cases) if (c.init !== undefined) c.init += fx.inits.length;
fx.inits.push(...tab.inits);
const region = JSON.parse(readFileSync(new URL('../fixtures/matrix-undoregion.json', import.meta.url), 'utf8')); // undo in the region (conformance 0.1.268)
const args = process.argv.slice(2);
const [share, shares] = args.includes('--share') ? args.splice(args.indexOf('--share'), 2)[1].split('/').map(Number) : [1, 1];
const onlyLinks = args.includes('--links') && args.splice(args.indexOf('--links'), 1).length > 0;
/** Whether a place of a text is in a part of a link, or a marker of emphasis, that the Emacs view hides. */
const inHidden = (t, line, col, markers) => (orgLooks(t, { markers })[line - 1]?.hide ?? []).some(([a, b, opens]) => col > a && (opens ? col <= b : col < b));
const read = (f) => f.cases.map((c) => ({ ...c, input: f.docs[c.doc], want: c.text === undefined ? f.docs[c.doc] : f.texts[c.text] }));
const cases = [...read(fx), ...read(more), ...read(undo), ...read(terms), ...read(region), ...read(tab)]
  .map((c) => { const markers = /org-hide-emphasis-markers t/.test(fx.inits[c.init] ?? ''); const links = markers || /\[\[/.test(c.input + c.want); return { ...c, links, literal: links && (inHidden(c.input, c.line, c.col, markers) || (c.mark !== undefined && inHidden(c.input, c.mark[0], c.mark[1], markers))) }; })
  .filter((c) => !onlyLinks || c.links).filter((c, i) => (args.length ? args.includes(c.cmd) : i % shares === share - 1));
const PER_PAGE = 40;

/** Runs in the page: types the keys of each case and gives back what the text area holds. A case that leaves a sheet, a field or a mode behind ends the list, and a new page goes on. */
const inPage = async ([list, bindings]) => {
  const $ = (id) => document.getElementById(id); const ed = $('editor');
  const chan = new MessageChannel(); let go = null; chan.port1.onmessage = () => { const f = go; go = null; f?.(); };
  const tick = async (n = 2) => { for (let i = 0; i < n; i++) await new Promise((r) => { go = r; chan.port2.postMessage(0); }); };
  const NAMES = { RET: 'Enter', '<return>': 'Enter', TAB: 'Tab', SPC: ' ', DEL: 'Backspace', ESC: 'Escape', '<backspace>': 'Backspace', '<tab>': 'Tab', '<down>': 'ArrowDown', '<up>': 'ArrowUp', '<left>': 'ArrowLeft', '<right>': 'ArrowRight' };
  const known = (seq) => bindings.has(seq);
  const all = new Set(); for (const b of bindings) { const p = b.split(' '); for (let i = 1; i <= p.length; i++) all.add(p.slice(0, i).join(' ')); }
  const press = async (k) => {
    let c = false; let m = false; let s = false; let x;
    if (k === '<backtab>') { s = true; k = 'TAB'; }
    while ((x = /^([CMS])-(.+)$/.exec(k))) { if (x[1] === 'C') c = true; else if (x[1] === 'M') m = true; else s = true; k = x[2]; }
    const key = NAMES[k] ?? k;
    const target = document.activeElement && document.activeElement !== document.body ? document.activeElement : ed;
    const free = target.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: c, altKey: m, shiftKey: s, bubbles: true, cancelable: true }));
    if (free && !c && !m && document.activeElement && 'value' in document.activeElement) {
      if ([...key].length === 1) document.execCommand('insertText', false, key);
      else if (key === 'Enter' && document.activeElement === ed) document.execCommand('insertText', false, '\n');
      else if (key === 'Backspace' && document.activeElement.dispatchEvent(new InputEvent('beforeinput', { inputType: 'deleteContentBackward', bubbles: true, cancelable: true }))) document.execCommand('delete'); // a script's delete sends no beforeinput of its own
    }
    target.dispatchEvent(new KeyboardEvent('keyup', { key, ctrlKey: c, altKey: m, shiftKey: s, bubbles: true }));
    await tick(3);
  };
  const god = () => { const p = $('godpad'); return p.offsetParent !== null || p.getClientRects().length > 0; };
  const field = () => document.activeElement?.tagName === 'INPUT' || document.activeElement?.closest('#findbar') != null;
  const oneKey = () => [...document.querySelectorAll('#findbar .prompt')].some((x) => x.offsetParent && /\(\? for help\)/.test(x.textContent)); // query replace waits for a key, not for an answer
  const pending = () => /^\S.*-$/.test($('message').textContent.trim());
  const res = [];
  const errors = []; addEventListener('error', (e) => errors.push(e.message)); addEventListener('unhandledrejection', (e) => errors.push(String(e.reason?.message ?? e.reason)));
  for (const c of list) {
    const r = { id: c.id }; errors.length = 0;
    try {
      const load = async (t) => { ed.focus(); ed.value = t; ed.setSelectionRange(0, 0); ed.dispatchEvent(new Event('input')); await tick(2); window.__forgetUndo(); window.__skew += 5000; };
      const at = async (l, k) => { ed.focus(); const real = window.__org.text(); const rows = (c.links ? real : ed.value).split('\n'); const row = Array.from(rows[l - 1] ?? ''); const o = rows.slice(0, l - 1).join('\n').length + (l > 1 ? 1 : 0) + row.slice(0, k).join('').length; const p = c.links ? window.__org.shown(o) : o; ed.setSelectionRange(p, p); document.dispatchEvent(new Event('selectionchange')); await tick(2); };
      const answers = [...(c.answers ?? [])];
      const answer = async () => { for (let i = 0; i < 6; i++) { if (field() && !oneKey()) break; await new Promise((ok) => setTimeout(ok, 1)); } while (answers.length && field() && !oneKey()) { const a = answers.shift(); for (const k of a.split(' ')) for (const ch of (/^(?:RET|TAB|SPC|[CMS]-.+|<.+>)$/.test(k) ? [k] : [...k])) await press(ch); await new Promise((ok) => setTimeout(ok, 4)); } };
      const typeKeys = async (keys) => {
        let seq = ''; const ks = keys.split(' ');
        let fresh = true;
        for (let i = 0; i < ks.length; i++) {
          const k = ks[i];
          const count = seq === '' && (k === 'C-u' || (!fresh && /^[-\d]$/.test(k)));
          if (count) { const rest = ks.slice(i).find((x) => !/^(?:C-u|-|\d)$/.test(x)); if (k === 'C-u') { if (/^C-[xc]$/.test(rest ?? '')) { if (!god()) await press('ESC'); await press('u'); } else { if (god()) await press('ESC'); await press('C-u'); } } else await press(k); fresh = false; continue; }
          fresh = true;
          if (seq !== '' || (/^C-[xc]$/.test(k) && !field())) {
            if (seq === '' && !god()) await press('ESC');
            const plain = !/^C-|^<|^[MS]-/.test(k);
            if ((plain && /^\w/.test(k) && all.has(`${seq} C-${k}`)) || (/^C-[^\w]$/.test(k) && all.has(`${seq} ${k.slice(2)}`))) await press('SPC');
            await press(plain || !/^C-/.test(k) ? k : k.slice(2));
            seq = seq === '' ? k : `${seq} ${k}`;
            if (known(seq) || !all.has(seq)) { seq = ''; await tick(4); for (let w = 0; w < 4 && ks.length > i + 1 && !field(); w++) await new Promise((ok) => setTimeout(ok, 1)); if (god() && !field()) await press('ESC'); if (answers.length) await answer(); }
          } else { if (god() && !field()) await press('ESC'); await press(k); if (answers.length) await answer(); }
        }
      };
      while (field()) { await press('ESC'); if (field()) document.activeElement.blur(); }
      if (god()) await press('ESC');
      await press('C-g');
      if (/Narrow/.test($('modeline')?.textContent ?? document.body.textContent.slice(0, 0))) await typeKeys('C-x n w');
      await load(''); await load(c.input);
      const rows = c.input.split('\n'); let line = c.line;
      if (c.killed) { await load('AB\ncd'); await at(1, 0); await press('C-SPC'); await at(2, 2); await press('M-w'); await press('C-g'); await load(''); await load(c.input); }
      if (c.folded) { await at(1, 0); await press('<backtab>'); if (!c.links) line = ed.value.split('\n').findIndex((x) => x.replace(/(…|\.\.\.)$/, '') === rows[c.line - 1]) + 1; }
      if (c.mark) { await at(c.mark[0], c.mark[1]); await press('C-SPC'); }
      await at(line, c.col);
      if (c.mark && !c.spc) { const p = ed.selectionStart; await at(c.mark[0], c.mark[1]); const q = ed.selectionStart; ed.setSelectionRange(Math.min(p, q), Math.max(p, q), p < q ? 'backward' : 'forward'); document.dispatchEvent(new Event('selectionchange')); await tick(2); }
      window.__skew = c.now * 1000 - window.__real();
      window.__kills = []; $('message').textContent = '';
      await typeKeys(c.keys);
      await tick(4); await new Promise((ok) => setTimeout(ok, 2));
      const said = $('message').textContent;
      // what a key folded, such as a drawer that a command makes (conformance 0.1.262), is shown again: the recorded text has every line
      if (!c.links && ed.value !== c.want && /\.\.\.$/m.test(ed.value) && !/\.\.\.$/m.test(c.want) && !field()) { if (!god()) await press('ESC'); for (const k of ['u', 'u', 'u', 'TAB', 'ESC']) await press(k); await tick(4); }
      Object.assign(r, { text: ed.value, a: ed.selectionStart, b: ed.selectionEnd, message: said, kills: window.__kills, tab: document.querySelector('.tab.current')?.textContent });
      if (c.links) { const p = ed.selectionStart; Object.assign(r, { ...window.__org.look(p, c.at, /\.\.\.$/m.test(c.want) || /Narrow/.test($('modeline').textContent)) }); }
      if (field()) r.field = document.activeElement.value;
      const sheets = document.querySelectorAll('.sheet').length; if (sheets) r.sheet = sheets;
      if (errors.length) r.errors = [...errors];
    } catch (e) { r.fail = String(e.message).slice(0, 200); }
    res.push(r);
    if (r.sheet || r.fail || r.errors || r.field !== undefined || /C-x C-q|C-x \(|C-c C-x C-i|C-c C-z/.test(c.keys)) break; // the page is not as it was: a new one
  }
  return res;
};

const { base, browser, close } = await start();
const groups = new Map();
for (const c of cases) { const k = `${c.init ?? -1}${c.literal ? ' literal' : ''}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(c); }
const inits = new Map();
for (const k of groups.keys()) { const n = parseInt(k, 10); inits.set(k, { ...(n < 0 ? {} : (await loadInit({ file: 'init.el', read: async () => fx.inits[n], trusted: async () => true })).settings), ...(k.endsWith('literal') ? { 'org-link-descriptive': 'nil', 'org-hide-emphasis-markers': 'nil' } : {}) }); }
const queue = [...groups].map(([k, list]) => ({ k, list }));
/** Answers that other recorded answers contradict: the region of n04463 has no heading, and in t00760 to t00775 of conformance 0.1.262 the cursor goes on to the next one. */
const KNOWN = new Set(['n04463',
  't00839', 't00840', 't00841', 'u00654']); // C-c , with a region, or answered with RET: nothing was changed there, and it is not known whether Emacs got the answer
let passed = 0; let failed = 0;
const same = (c, r) => r.text === c.want && r.a === c.at;

/** The text with links in full and the cursor in it; `folded`: only the lines that show, with dots, as the recorded text has them. `at` is where Emacs has the cursor: the same place on the screen is the same place. */
const look = String((p, at, folded) => {
  const real = currentBuffer().text;
  if (!folded) return { text: real, a: toShown(cur.proj, at) === p ? at : toFull(cur.proj, p) };
  const lines = real.split('\n'); const rows = []; const starts = []; let text = '';
  for (const s of cur.proj.segs) { if (rows.at(-1)?.line !== s.line) { rows.push({ line: s.line, dots: false, full: s.full }); } if (s.dots > 0) rows.at(-1).dots = true; }
  if (cur.proj.value.endsWith('\n')) { const p = toFull(cur.proj, cur.proj.value.length); rows.push({ line: lines.length, dots: false, full: p }); lines.push(''); }
  text = rows.map((r) => lines[r.line] + (r.dots ? '...' : '')).join('\n');
  let n = 0; for (const r of rows) { starts.push(n); n += lines[r.line].length + (r.dots ? 3 : 0) + 1; }
  const toReal = (o) => { const i = starts.findLastIndex((x) => x <= o); return rows[i].full + Math.min(o - starts[i], lines[rows[i].line].length); };
  if (toShown(cur.proj, toReal(at)) === p) return { text, a: at };
  const f = toFull(cur.proj, p); const i = rows.findLastIndex((r) => r.full <= f);
  return { text, a: starts[i] + f - rows[i].full };
});
async function page(k, list) {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, timezoneId: 'America/New_York' });
  try {
    await ctx.addInitScript((init) => {
      window.__kills = []; window.__skew = 0; window.__real = Date.now.bind(Date);
      const Real = Date;
      window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(Real.now() + window.__skew); } static now() { return Real.now() + window.__skew; } };
      localStorage.setItem('serita.settings', JSON.stringify({ ...init, 'view.mode': 'text' }));
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__kills.push(t); }, readText: async () => '' } });
    }, inits.get(k));
    // Undo starts at the text a case begins with: the page gets a way to forget what was there before
    const patched = async (file, change) => ctx.route(`**/${file}`, async (r) => r.fulfill({ contentType: 'text/javascript', body: change(readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')) }));
    await patched('app/ui/session.js', (t) => t.replace('    joinLast(id) {', '    forgetUndo(id) { replace(id, { undo: [], redo: [], group: false }); },\n    joinLast(id) {'));
    await patched('app/main.js', (t) => `${t}\nwindow.__forgetUndo = () => session.forgetUndo(currentBuffer().id);\nwindow.__org = { text: () => currentBuffer().text, shown: (o) => toShown(cur.proj, o), look: ${look} };`);
    const p = await ctx.newPage();
    await p.goto(`${base}/`); await p.waitForSelector('.tab.current');
    return await p.evaluate(`(${inPage})([${JSON.stringify(list)}, new Set(${JSON.stringify(Object.keys(TEXT_KEYS))})])`);
  } finally { await ctx.close(); }
}
async function worker() {
  while (queue.length) {
    const job = queue[0];
    const list = job.list.splice(0, PER_PAGE);
    if (!job.list.length) queue.shift();
    const got = await page(job.k, list);
    if (got.length < list.length) queue.unshift({ k: job.k, list: list.slice(got.length) });
    for (const [i, r] of got.entries()) {
      const c = list[i];
      if (same(c, r) || same(c, (await page(job.k, [c]))[0])) { passed++; continue; } // once more on a page of its own
      if (KNOWN.has(c.id)) { console.log(`note  matrix: ${c.id} differs, as known`); continue; }
      failed++;
      const w = c.want.split('\n'); const h = (r.text ?? r.fail ?? '').split('\n'); const n = w.findIndex((l, j) => l !== h[j]);
      console.log(`FAIL  ${c.id} ${c.cmd}: ${c.keys} at ${c.doc} ${c.line}:${c.col}${c.init === undefined ? '' : ` with ${fx.inits[c.init]}`}: ${n < 0 && w.length === h.length ? `cursor ${r.a}, not ${c.at}` : `line ${n + 1} is ${JSON.stringify(h[n])}, not ${JSON.stringify(w[n])}`}`);
    }
  }
}
await Promise.all([worker(), worker()]);
console.log(`${failed ? 'FAIL ' : 'ok   '} matrix: ${passed} passed, ${failed} failed`);
await close();
process.exit(failed ? 1 : 0);
