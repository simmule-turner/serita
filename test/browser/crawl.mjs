// Crawls the app's screens: from every toolbar button, taps every button of every sheet it can reach (to a depth), and checks each sheet.
//   node test/browser/crawl.mjs [text|outline] [depth] [width] [only-root-selector]
// Per sheet: it has a title and an x that closes the whole chain; Cancel, when shown, is leftmost and not beside an x; buttons in a row are
// equal; no row button's label wraps; nothing runs past the screen or under the button row; every button has a name and a tap target.
// Per tap: nothing may throw, and a button must change something (the screen, the text, a message, a setting) or it is reported as dead.
import { oddSizes, start } from './harness.mjs';
import { writeFileSync } from 'node:fs';

const view = process.argv[2] ?? 'text';
const maxDepth = Number(process.argv[3] ?? 3);
const width = Number(process.argv[4] ?? 393);
const onlyRoot = process.argv[5] ?? null;
const { base, browser, close } = await start();
const doc = `#+TITLE: Crawl
#+TODO: TODO NEXT | DONE
* TODO [#A] First heading :work:
SCHEDULED: <2026-12-24 Thu 09:00>
:PROPERTIES:
:ID: abc
:END:
Body text with a [[https://example.com][link]] and a [[file:other.org][file link]].
- [ ] item one
- [X] item two
| a | b |
|---+---|
| 1 | 2 |
#+BEGIN_SRC emacs-lisp
(+ 1 2)
#+END_SRC
** NEXT Child
CLOCK: [2026-12-23 Wed 08:00]--[2026-12-23 Wed 09:00] =>  1:00
* DONE Second
`;
const findings = new Map();
const note = (kind, where, what) => { const k = `${kind}|${where}|${what}`; if (!findings.has(k)) { findings.set(k, 1); console.log(`FOUND ${kind}: ${where}: ${what}`); } };

/** A page with the app as it is on the first day: the storage is emptied, and the files of the app come from the browser's cache. */
async function fresh(context) {
  const page = await context.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|Blocked script execution in 'about:srcdoc'/.test(m.text())) page.errors.push(m.text()); });
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  page.on('popup', (p) => p.close().catch(() => {}));
  await page.addInitScript((v) => { try { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': v })); } catch { /* none */ } }, view);
  await page.goto(`${base}/manifest.webmanifest`);
  await page.evaluate(async () => { localStorage.clear(); sessionStorage.clear(); for (const d of await indexedDB.databases()) await new Promise((r) => { const q = indexedDB.deleteDatabase(d.name); q.onsuccess = q.onerror = q.onblocked = r; }); });
  await page.goto(`${base}/`);
  await page.waitForSelector('.tab.current');
  await page.evaluate((t) => { const e = document.getElementById('editor'); const d = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value'); d.set.call(e, t); e.dispatchEvent(new Event('input', { bubbles: true })); }, doc);
  await page.waitForTimeout(150);
  return page;
}

const topSheet = (page) => page.evaluate(() => {
  const s = [...document.querySelectorAll('#layer .sheet')].pop();
  if (!s) return null;
  const bs = [...s.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
  return { selected: bs.filter((b) => b.getAttribute('aria-selected') === 'true').map((b) => b.textContent.trim().slice(0, 40)), off: bs.map((b) => b.disabled), title: s.getAttribute('aria-label'), labels: bs.map((b) => (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 40)), n: document.querySelectorAll('#layer .sheet').length };
});
const world = (page) => page.evaluate(() => JSON.stringify([document.getElementById('layer').innerHTML.length, document.getElementById('layer').textContent, document.getElementById('message').textContent,
  document.getElementById('editor').value, document.getElementById('modeline').textContent, document.getElementById('changebar').textContent, document.getElementById('tabs').textContent,
  document.getElementById('outline').innerText.length, document.getElementById('godpad').hidden, document.getElementById('findbar').innerHTML.length, localStorage.getItem('serita.settings'),
  document.getElementById('tools').innerHTML, document.getElementById('toolbar').innerHTML.length, document.getElementById('main').className, document.getElementById('scroller').scrollTop, document.getElementById('outline').scrollTop]));

async function tap(page, a) {
  if (a.root) { const l = page.locator(a.root).nth(a.nth ?? 0); if (!(await l.count()) || !(await l.isVisible())) return false; await l.click({ timeout: 2000 }).catch(() => {}); }
  else {
    const l = page.locator('#layer .sheet').last().locator('button').filter({ visible: true }).nth(a.nth);
    if (!(await l.count())) return false;
    const txt = ((await l.textContent()) || (await l.getAttribute('aria-label')) || '').trim().slice(0, 40);
    if (txt !== a.label) return false;
    await l.click({ timeout: 2000, force: true }).catch(() => {});
  }
  await page.waitForTimeout(120);
  return true;
}

async function check(page, path) {
  const where = `${view}/${width} ${path.map((a) => a.label).join(' > ')}`;
  const r = await page.evaluate(() => {
    // the lines a text takes: pieces that stand beside each other count once, also when a drawn sign is not as high as the letters
    const rowsOf = (r) => { let n = 0, end = -Infinity; for (const q of [...r.getClientRects()].filter((c) => c.width).sort((c, d) => c.top - d.top)) { if (q.top >= end - 3) { n++; end = q.bottom; } else end = Math.max(end, q.bottom); } return n; };
    const out = [];
    const s = [...document.querySelectorAll('#layer .sheet')].pop();
    const vw = innerWidth, vh = innerHeight;
    const title = s.querySelector('.head h2, h2, h1, h3')?.textContent.trim();
    if (!title) out.push('no title');
    const x = s.querySelector('.head button.dismiss');
    if (!x) out.push('no x on the title line');
    else { const b = x.getBoundingClientRect(); if (b.width < 40 || b.height < 40) out.push(`x is ${Math.round(b.width)}x${Math.round(b.height)}`); if (b.right > vw + 1 || b.top < 0) out.push('x is off screen'); }
    const r = s.getBoundingClientRect();
    if (r.width > vw + 1 || r.right > vw + 1 || r.left < -1) out.push(`sheet runs past the screen (${Math.round(r.left)}..${Math.round(r.right)} of ${vw})`);
    if (r.top < 0) out.push('sheet taller than the screen');
    const row = [...s.children].find((c) => c.classList.contains('row'));
    const body = s.querySelector(':scope > .body');
    if (row) {
      const bs = [...row.children].filter((b) => b.tagName === 'BUTTON');
      const ws = bs.map((b) => Math.round(b.getBoundingClientRect().width)), hs = bs.map((b) => Math.round(b.getBoundingClientRect().height));
      if (Math.max(...ws) - Math.min(...ws) > 2) out.push(`row buttons differ in width ${ws.join('/')}`);
      if (Math.max(...hs) - Math.min(...hs) > 2) out.push(`row buttons differ in height ${hs.join('/')}`);
      const ci = bs.findIndex((b) => b.textContent.trim() === 'Cancel');
      if (ci > 0) out.push('Cancel is not leftmost');
      if (ci >= 0 && x && bs.length === 1) out.push('Cancel beside an x');
      if (x && ci >= 0) out.push('has both an x and Cancel');
      for (const b of bs) { const rg = document.createRange(); rg.selectNodeContents(b); const lines = rowsOf(rg); if (lines > 1) out.push(`button "${b.textContent.trim()}" wraps`); if (b.scrollWidth > b.clientWidth + 1) out.push(`button "${b.textContent.trim()}" is cut off`); }
      if (body) { const br = body.getBoundingClientRect(), rr = row.getBoundingClientRect(); if (br.bottom > rr.top + 1) out.push('content runs under the button row'); }
      if (!row.getBoundingClientRect().height) out.push('empty button row');
    } else if (body && body.scrollHeight > body.clientHeight + 1 && false) out.push('');
    for (const b of s.querySelectorAll('button')) {
      if (b.offsetParent === null) continue;
      const name = (b.textContent || b.getAttribute('aria-label') || b.title || '').trim();
      if (!name) out.push('a button has no name');
      const q = b.getBoundingClientRect();
      if (q.height && q.height < 30 && !b.matches('.mbox, .chip, .tiny, sup *, .sample *, [role=checkbox]')) out.push(`button "${name.slice(0, 20)}" is only ${Math.round(q.height)}px high`);
      const sr = b.closest('.body, .sheet').getBoundingClientRect();
      if (q.width && q.right > sr.right + 2 && !b.closest('.digits')) out.push(`button "${name.slice(0, 20)}" runs past its panel`);
    }
    // a settings-style row: label and value on one line
    for (const l of s.querySelectorAll('.item .label, .item > span:first-child')) { const rg = document.createRange(); rg.selectNodeContents(l); if (rowsOf(rg) > 1) out.push(`row label "${l.textContent.trim().slice(0, 30)}" wraps`); }
    for (const e of s.querySelectorAll('*')) { const q = e.getBoundingClientRect(); if (q.width && q.right > vw + 2 && !e.closest('.digits') && getComputedStyle(e).position !== 'fixed') { out.push(`${e.tagName.toLowerCase()}.${e.className} runs past the screen edge`); break; } }
    if (!s.getAttribute('aria-label')) out.push('dialog has no label');
    return out;
  });
  for (const m of r) note('LAYOUT', where, m);
}

const seen = new Set();
const dead = new Set();
let taps = 0;
const queue = [];
const roots = ['#btn-files', '#btn-find', '#btn-view', '#btn-menu', '#btn-save', '#tools button', '#extra', '#godbtn', '#modeline', '#tabs .tab'];
for (const r of roots) { if (onlyRoot && r !== onlyRoot) continue; for (let i = 0; i < (r === '#tools button' ? 9 : r === '#tabs .tab' ? 1 : 1); i++) queue.push([{ root: r, nth: i, label: `${r}[${i}]` }]); }
if (!onlyRoot || onlyRoot === 'outline') queue.push([{ root: '#outline .ol-head', nth: 0, label: 'outline heading' }]);

async function replay(context, path) {
  const page = await fresh(context);
  for (const a of path) { if (!(await tap(page, a))) { await page.close(); return null; } }
  return page;
}

// Buttons that rightly leave the screen as it is: the view, day or month that already shows, and a choice that opens the browser's own file picker. A tab that is selected already is known by its aria-selected.
const still = (title, label) => (title === 'Agenda' && ['Week', 'Today'].includes(label)) || (title === 'Calendar' && ['Today', String(new Date().getDate())].includes(label)) || (title === 'Import' && /\.ics\)$/.test(label));
const t0 = Date.now();
/** One path: goes to its last sheet, taps the last button and looks at what came of it. */
async function visit(context, path) {
  // the step before the last, for the dead-button check
  const parent = path.slice(0, -1);
  const page = await replay(context, parent);
  if (!page) return;
  try {
  const before = await world(page), sheetBefore = await topSheet(page);
  page.errors.length = 0;
  if (!(await tap(page, path[path.length - 1]))) return;
  taps++;
  const where = `${view}/${width} ${path.map((a) => a.label).join(' > ')}`;
  for (const e of page.errors) note('ERROR', where, e.slice(0, 200));
  const after = await world(page), sheet = await topSheet(page);
  const last = path[path.length - 1];
  if (before === after && !last.root && !sheetBefore?.selected.includes(last.label) && !still(sheetBefore?.title, last.label)) { const k = `${sheetBefore?.title}|${last.label}`; if (!dead.has(k)) { dead.add(k); note('DEAD', where, `"${last.label}" in "${sheetBefore?.title}" changed nothing`); } }
  if (!sheet) return;
  const sig = `${sheet.title}|${sheet.labels.join(',')}`;
  if (seen.has(sig)) return;
  seen.add(sig);
  for (const odd of await oddSizes(page)) note('SIZE', where, odd);
  await check(page, path).catch((e) => note('ERROR', where, `check failed: ${e.message.slice(0, 120)}`));
  // the x closes the whole chain; Escape closes the top sheet
  if (sheet.n >= 1) {
    const x = page.locator('#layer .sheet').last().locator('button.dismiss');
    if (await x.count()) { await x.click().catch(() => {}); await page.waitForTimeout(150); const left = await page.locator('#layer .sheet:not(.agenda):not(.calendar)').count(); /* the Agenda and Calendar screens stay */ if (left) note('X', where, `the x left ${left} sheet(s) open`); }
  }
  if (path.length < maxDepth) sheet.labels.forEach((label, nth) => { if (label !== '×' && !sheet.off[nth]) queue.push([...path, { label, nth }]); });
  if (taps % 50 === 0) console.log(`... ${taps} taps, ${seen.size} sheets, ${queue.length} queued, ${Math.round((Date.now() - t0) / 1000)}s`);
  } finally { await page.close().catch(() => {}); }
}
/** Most of the time goes in waiting for a sheet to settle, so several paths are followed at the same time. */
const AT_ONCE = 4;
let busy = 0;
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  const context = await browser.newContext({ viewport: { width, height: width < 380 ? 640 : 800 }, acceptDownloads: true });
  while (queue.length || busy) {
    const path = queue.shift();
    if (!path) { await new Promise((r) => setTimeout(r, 50)); continue; }
    busy++;
    try { await visit(context, path); } finally { busy--; }
  }
}));
console.log(`done: ${taps} taps, ${seen.size} distinct sheets, ${findings.size} findings, ${Math.round((Date.now() - t0) / 1000)}s`);
writeFileSync(`/tmp/crawl-${view}-${width}.txt`, [...findings.keys()].join('\n'));
await close();
process.exit(findings.size ? 1 : 0);
