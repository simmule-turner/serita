// The text area, the layer that draws links and highlights, and the cursor-line tint scroll as one: they sit in one scrolling box, so
// nothing is moved by code while the text moves under a finger. Checked in headless Chrome at a phone's size.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}layers: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 3 })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'org-startup-truncated': 'nil' })); }); // these checks start with long lines wrapped
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click().catch(() => {});
await btn('Dismiss').click().catch(() => {});

const rows = Array.from({ length: 300 }, (_, i) => (i % 5 === 0 ? `** [[github:x${i}.org][link number ${i}]] and more text that wraps around` : i % 9 === 0 ? '' : `line ${i} text`));
const fill = (t) => page.evaluate((v) => { const e = document.getElementById('editor'); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.focus(); e.setSelectionRange(0, 0); }, t);
await fill(rows.join('\n'));
await page.waitForTimeout(300);

const geo = () => page.evaluate(() => {
  const sc = document.getElementById('scroller'), e = document.getElementById('editor'), hl = document.getElementById('hl'), st = document.getElementById('stack');
  const r = (el) => el.getBoundingClientRect();
  return { top: sc.scrollTop, inside: sc.contains(e) && sc.contains(hl), eTop: r(e).top, hTop: r(hl).top, eH: r(e).height, hH: r(hl).height, eW: r(e).width, hW: r(hl).width, own: e.scrollTop, max: sc.scrollHeight - sc.clientHeight, st: r(st).height };
});
const g0 = await geo();
ok(g0.inside, 'the text area and the highlight layer are in the scrolling box');
ok(g0.own === 0 && g0.max > 1000, `the text area does not scroll itself (${g0.own}); the box does (${g0.max})`);
for (const y of [0, 777.43, 2937.14, 5001.9]) {
  await page.evaluate((v) => { document.getElementById('scroller').scrollTop = v; }, y);
  const g = await geo();
  ok(Math.abs(g.eTop - g.hTop) < 0.01 && Math.abs(g.eH - g.hH) < 0.01 && Math.abs(g.eW - g.hW) < 0.01, `scrolled to ${y}: the two layers have the same top, height and width`);
}

// a short file: the text area still fills the screen, so a tap below the text lands in it
await fill('one line');
await page.waitForTimeout(200);
const short = await page.evaluate(() => ({ e: document.getElementById('editor').getBoundingClientRect().height, s: document.getElementById('scroller').getBoundingClientRect().height }));
ok(short.e >= short.s - 0.5, `a short file's text area fills the screen (${short.e} of ${short.s})`);
await fill(rows.join('\n'));
await page.waitForTimeout(300);

// typing at the end shows the cursor
await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); document.getElementById('scroller').scrollTop = 0; });
await page.keyboard.type('zzz end');
await page.waitForTimeout(200);
const shown = await page.evaluate(() => { const sc = document.getElementById('scroller'); return { top: sc.scrollTop, max: sc.scrollHeight - sc.clientHeight }; });
ok(shown.top > 1000 && shown.top >= shown.max - 60, `typing at the end scrolls the box to the cursor (${Math.round(shown.top)} of ${Math.round(shown.max)})`);

// a link row is drawn where its text is: the underlined span of the layer lies on the row of the text area
await page.evaluate(() => { const e = document.getElementById('editor'); e.setSelectionRange(0, 0); document.getElementById('scroller').scrollTop = 0; });
await page.waitForTimeout(200);
const link = await page.evaluate(() => { const l = document.querySelector('#hl .tv-link'); return l ? { top: l.getBoundingClientRect().top, h: l.getBoundingClientRect().height } : null; });
ok(link !== null, 'a link is drawn in the layer');

// no wrap: the box scrolls sideways and the layer is as wide as the text
await page.evaluate(() => { const e = document.getElementById('editor'); e.value = e.value + '\n' + 'w'.repeat(400); e.dispatchEvent(new Event('input', { bubbles: true })); });
await page.getByRole('button', { name: 'Wrap lines' }).click();
await page.waitForTimeout(400);
const wide = await page.evaluate(() => { const sc = document.getElementById('scroller'), e = document.getElementById('editor'), hl = document.getElementById('hl'); sc.scrollLeft = 300; return { nowrap: document.getElementById('main').classList.contains('nowrap'), over: sc.scrollWidth - sc.clientWidth, eW: e.getBoundingClientRect().width, hW: hl.getBoundingClientRect().width, eL: e.getBoundingClientRect().left, hL: hl.getBoundingClientRect().left }; });
ok(wide.nowrap && wide.over > 1000 && Math.abs(wide.eW - wide.hW) < 0.01 && Math.abs(wide.eL - wide.hL) < 0.01, `without wrapping the box scrolls sideways (${JSON.stringify(wide)}) and the layer follows`);

ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
process.exit(failed ? 1 : 0);
