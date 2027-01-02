// Shared by the browser smoke scripts: serves the repository on localhost and starts headless Chrome.
//   PLAYWRIGHT=/path/to/playwright CHROME=/path/to/chrome
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { extname, join, normalize } from 'node:path';

const require = createRequire(import.meta.url);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

/**
 * The sizes and distances in the sheet on top that differ from every other sheet's, as lines of text; none when it is like the others. The crawl asks this of every sheet it
 * reaches, so a new screen with measures of its own is found there, and sizes.mjs of the main ones.
 */
export const oddSizes = (page) => page.evaluate(() => {
  const s = [...document.querySelectorAll('#layer .sheet')].pop();
  if (!s) return [];
  const out = new Set();
  const box = (e) => e.getBoundingClientRect();
  const seen = (q) => [...s.querySelectorAll(q)].filter((e) => e.offsetParent !== null);
  const name = (e) => (e.textContent || e.getAttribute('aria-label') || e.placeholder || e.className).trim().slice(0, 24);
  const want = (e, what, is, should) => { if (Math.abs(is - should) > 0.6) out.add(`${name(e)}: ${what} is ${Math.round(is * 10) / 10}, elsewhere ${should}`); };
  const radius = (e) => parseFloat(getComputedStyle(e).borderTopLeftRadius);
  const me = box(s);
  for (const e of seen('h2')) { want(e, 'the left edge of the title', box(e).left - me.left, 20); want(e, 'the size of the title', parseFloat(getComputedStyle(e).fontSize), 20); }
  for (const e of seen('.row > button, .abar > button')) { want(e, 'the height of the button', box(e).height, 44); want(e, 'the corner', radius(e), 8); }
  for (const e of seen('.stepper button, .seg button, .tabs2 button, .timerow > button')) { want(e, 'the height of the small button', box(e).height, 36); want(e, 'the corner', radius(e), 8); }
  for (const row of seen('.row, .abar, .seg, .tabs2')) { // next to one another: 8 pixels
    for (const k of row.querySelectorAll(':scope > button:has(+ button)')) {
      const [l, r] = [box(k), box(k.nextElementSibling)];
      if (l.width && r.width && Math.abs(r.top - l.top) < 2) want(row, 'the distance between buttons', r.left - l.right, 8);
    }
  }
  for (const e of seen('input:not([type=checkbox], [type=radio], [type=color], [type=range], [type=file]), textarea:not([readonly]), select')) want(e, 'the corner', radius(e), 8);
  for (const e of seen('.list > .item, .list > * > .item')) want(e, 'the room before the text of a row', parseFloat(getComputedStyle(e).paddingLeft), 14);
  for (const e of seen('.aday, .agrid, .aempty, .crow')) want(e, 'the left edge of the list', box(e).left + parseFloat(getComputedStyle(e).paddingLeft) - me.left, 20);
  const all = seen('button:not(.item, .cal *, .pcal *, .dots)').filter((e) => !e.disabled || e.textContent).map((e) => [e, box(e)]); // no button lies on another
  all.forEach(([e, b], i) => { for (const [f, c] of all.slice(i + 1)) if (!e.contains(f) && !f.contains(e) && Math.min(b.right, c.right) - Math.max(b.left, c.left) > 1 && Math.min(b.bottom, c.bottom) - Math.max(b.top, c.top) > 1 && e.closest('.body, .abody') === f.closest('.body, .abody')) out.add(`${name(e)}: lies on ${name(f)}`); });
  for (const e of seen('.sign')) if (/[☐☑]/.test(e.textContent)) out.add(`${name(e.parentElement)}: a check box of its own kind`);
  return [...out];
});

/**
 * Looks at every frame the page draws. Gives a function that does something, slowly, and tells of each frame that is unlike both the one before and the one after: a panel gone for a moment,
 * a list or a view scrolled elsewhere, a panel or a bar at another height.
 */
export async function watchFrames(page) {
  await page.addInitScript(() => {
    let frames = [];
    const top = (q) => { const e = document.querySelector(q); return e?.offsetParent ? Math.round(e.getBoundingClientRect().top) : null; };
    const look = () => {
      const all = [...document.querySelectorAll('#layer .sheet')]; const s = all.at(-1); const out = document.getElementById('outline'); const ed = document.getElementById('scroller');
      return { n: all.length, title: s?.querySelector('h2')?.textContent ?? null, height: s ? Math.round(s.getBoundingClientRect().top) : null, lists: s ? [...s.querySelectorAll('.abody, .body, pre')].filter((e) => e.scrollHeight > e.clientHeight + 2).map((e) => Math.round(e.scrollTop)).join('/') : null,
        document: out?.offsetParent ? `${Math.sign(out.childElementCount)}@${Math.round(out.scrollTop)}` : null, text: ed?.offsetParent ? Math.round(ed.scrollTop) : null, bars: ['#tools', '#tabs', '#modeline', '#findbar'].map(top).join() };
    };
    const frame = () => { if (document.getElementById('layer')) { const now = look(); if (JSON.stringify(frames.at(-1)?.now) !== JSON.stringify(now)) frames.push({ t: performance.now(), now }); } requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
    window.framesFrom = () => { frames = frames.slice(-1); };
    window.oddFrames = () => frames.flatMap(({ t, now: m }, i) => {
      const a = frames[i - 1]?.now; const z = frames[i + 1]?.now;
      if (!a || !z || frames[i + 1].t - t > 300) return [];
      const odd = m.n < a.n && m.n < z.n ? [`no panel between ${a.title} and ${z.title}`] : [];
      for (const k of ['height', 'lists', 'document', 'text', 'bars']) {
        if (a.title === z.title && m.title === a.title && a.n === z.n && a[k] === z[k] && m[k] !== a[k]) odd.push(`${k}: ${a[k]}, ${m[k]} and ${z[k]}`);
        if (['height', 'lists'].includes(k) && m.title === z.title && m.n === z.n && m.title !== a.title && m[k] !== z[k]) odd.push(`${z.title} opens with ${k} ${m[k]} and then has ${z[k]}`);
      }
      return odd;
    });
  });
  const cdp = await page.context().newCDPSession(page);
  return async (act) => {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await page.evaluate(() => window.framesFrom());
    await act(); await page.waitForTimeout(400);
    const odd = await page.evaluate(() => window.oddFrames());
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    return odd;
  };
}

export async function start() {
  const { chromium } = require(process.env.PLAYWRIGHT ?? 'playwright');
  const root = process.cwd();
  const server = createServer(async (req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (path.includes('..')) { res.writeHead(400).end(); return; }
    if (path.endsWith('/')) path += 'index.html';
    try {
      const body = await readFile(join(root, path));
      res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'cache-control': 'max-age=3600' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME, headless: true, args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'], env: { FONTCONFIG_FILE: fileURLToPath(new URL('./fonts.conf', import.meta.url)), ...process.env } });
  // A fresh browser profile would show the sample documents on the first open; tests start past that unless they ask for the first run.
  // Each start of the app reads more than 200 files. The browser keeps them for the next start in the same context, which a route for every request (context.route) would prevent,
  // so other hosts, such as the live forecast service, are cut off by name above; a test that needs one answers for it with a route. Only the tests of the service worker let it run.
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async ({ firstRun = false, godStays = false, worker = false, ...options } = {}) => {
    const context = await newContext(options);
    if (!worker) await context.addInitScript(() => { if (window.ServiceWorkerContainer) ServiceWorkerContainer.prototype.register = () => new Promise(() => {}); });
    // The page's Content-Security-Policy must never block what the app does: any violation fails the script that caused it.
    await context.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI} ${e.sample ?? ''}`)));
    context.on('console', (m) => { if (m.text().startsWith('CSP violation')) { console.log(`FAIL  csp: ${m.text()}`); process.exitCode = 1; } });
    // God-mode goes on in a question and comes back when a sheet closes (godstay.mjs, godask.mjs). Most tests use it for one sequence at a time and go on typing text, so for them it is turned off as soon as a question opens or a sheet closes.
    if (!godStays) await context.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
      const pad = document.getElementById('godpad'); const button = document.getElementById('godbtn'); let waits = false;
      if (pad) new MutationObserver(() => { if (pad.hidden) waits = button.getAttribute('aria-pressed') === 'true'; else if (waits) { waits = false; button.click(); } }).observe(pad, { attributes: true, attributeFilter: ['hidden'] });
      const row = document.getElementById('findbar');
      if (row && pad) new MutationObserver(() => { if (!row.hidden && !pad.hidden) button.click(); }).observe(row, { attributes: true, attributeFilter: ['hidden'] });
    }));
    if (!firstRun) await context.addInitScript(() => { try { localStorage.setItem('serita.samples', 'seen'); } catch { /* unavailable */ } });
    // The app opens files in the Document view until a view is chosen; most tests type in the Emacs view, so for them that is the view chosen last.
    // Scripts that run before the page (no body yet) still see what is stored.
    if (!firstRun) await context.addInitScript(() => {
      const get = Storage.prototype.getItem;
      Storage.prototype.getItem = function (key) {
        const raw = get.call(this, key);
        if (key !== 'serita.settings' || !document.body) return raw;
        const s = raw === null ? {} : JSON.parse(raw);
        return 'view.mode' in s ? raw : JSON.stringify({ ...s, 'view.mode': 'text' });
      };
    });
    return context;
  };
  return { base, browser, close: async () => { await browser.close(); server.close(); } };
}

/** Puts the current tab in the Document or the Emacs view, from the View menu; a tab keeps the view it has when the setting changes. */
export async function showView(page, name) {
  if ((await page.locator('#outline').isVisible()) === (name === 'outline')) return;
  await page.click('#btn-view');
  await page.locator('.sheet').last().getByRole('button', { name: name === 'outline' ? /^Document/ : /^Emacs/ }).click();
  await page.waitForFunction(() => !document.querySelector('.sheet'));
}

/**
 * Ctrl and Meta for a test the way a phone gets them: through god-mode. A key typed while a sequence is still pending stays in god-mode;
 * once the sequence is complete god-mode is left again, so the next ordinary key is typed as text.
 */
export function godKeys(page) {
  const bar = page.locator('#godpad');
  const echo = page.locator('#message');
  const ensure = async () => { if (!(await bar.isVisible())) await page.keyboard.press('Escape'); };
  const settle = async () => {
    await page.waitForTimeout(40);
    if (!(await bar.isVisible())) return;
    if (!/^\S.*-$/.test(((await echo.textContent()) ?? '').trim())) await page.keyboard.press('Escape');
  };
  return {
    ctrl: async (k) => { await ensure(); await page.keyboard.press(k); await settle(); },
    meta: async (k) => { await ensure(); await page.keyboard.press('g'); await page.keyboard.press(k); await settle(); },
    leave: async () => { if (await bar.isVisible()) await page.keyboard.press('Escape'); },
    plain: async (k) => { await page.keyboard.press(k); await settle(); },
  };
}
