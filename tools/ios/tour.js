// Walks Serita through its main screens inside Safari on a simulated iPhone, and asks tools/ios/pictures.mjs for a picture of each. The server adds this script to the page; it is no part of the app.
// ?scene=keyboard waits for the taps of the UI test (tools/ios/keyboard) instead, and reports where the sheet stood in every frame while the keyboard came up.
import { measureSheet } from '/test/browser/measure.js';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const post = (path, body) => fetch(path, { method: 'POST', body: JSON.stringify(body) });
const stage = Number(sessionStorage.getItem('tour') ?? 0);
const scene = sessionStorage.getItem('scene') ?? new URL(location.href).searchParams.get('scene') ?? 'screens';
const THEMES = ['light', 'dark'];
const now = new Date(); const day = (n) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const errors = [];
addEventListener('beforeunload', (e) => e.stopImmediatePropagation(), true); // the text of the tour is not saved, and nobody is there to say so to
addEventListener('error', (e) => errors.push(e.message)); addEventListener('unhandledrejection', (e) => errors.push(String(e.reason?.message ?? e.reason)));

const AGENDA = `#+CATEGORY: Home\n* TODO Write the quarterly report\nSCHEDULED: <${day(0)}>\n* TODO [#A] Call the plumber about the sink :home:\nSCHEDULED: <${day(0)} 10:00-11:00>\n* Dentist\n<${day(1)} 14:30>\n`;
const PEOPLE = '* Ann Smith :friend:\n:PROPERTIES:\n:EMAIL: ann@example.com\n:PHONE: 555 0100\n:BIRTHDAY: 1980-03-02\n:END:\n* Bob Jones\n:PROPERTIES:\n:PHONE: 555 0101\n:END:\n';
const TRIP = `* TODO Trip to Rome :home:\nSCHEDULED: <${day(0)}>\nSome text with *bold* and a [[https://example.com][link]].\n- one\n  more\n- [ ] two\n| City | Cost |\n| Rome |  420 |\n* DONE Folded :a:\ntext\n* Work\n`;

const sheets = () => [...document.querySelectorAll('#layer .sheet')];
const top = () => sheets().pop();
const until = async (what, test, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { const got = test(); if (got) return got; await wait(50); } throw new Error(`no ${what}`); };
/** Presses what the selector finds, or the button of the sheet on top whose text or name fits. */
const press = async (what) => {
  const find = () => (typeof what === 'string' ? document.querySelector(what) : [...(top()?.querySelectorAll('button') ?? [])].find((b) => b.offsetParent !== null && (what.test(b.textContent.trim()) || what.test(b.getAttribute('aria-label') ?? ''))));
  (await until(String(what), find, 4000)).click();
  await wait(250);
};
const away = async () => { for (let i = 0; i < 8 && sheets().length; i++) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await wait(120); } };
const typed = (text) => { const e = document.getElementById('editor'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, text); e.dispatchEvent(new Event('input', { bubbles: true })); };
/** The text is typed in the Emacs view, the only one where a person can. */
const write = async (text) => { await press('#btn-view'); await press(/^Emacs/); await away(); typed(text); document.activeElement?.blur(); await wait(300); };
const title = '.ol-head .title';
const SCREENS = [
  ['emacs-view', ['#btn-view', /^Emacs/]], ['document', ['#btn-view', /^Document/, '.ol-head:nth-of-type(n) ~ .ol-head .chev']], ['heading', [title]], ['edit-title', [title, /^Edit title/]], ['edit-entry', [title, /^Edit entry/]],
  ['timestamp', [title, /^timestamp/i]], ['scheduled', [title, /^Scheduled/]], ['table-cell', ['#outline td button']], ['files', ['#btn-files']], ['menu', ['#btn-menu']], ['export', ['#btn-menu', /^Export/]],
  ['settings', ['#btn-menu', /^Settings/]], ['syncing', ['#btn-menu', /^Settings/, /^Syncing/]], ['appearance', ['#btn-menu', /^Settings/, /^Appearance/]], ['debug', ['#btn-menu', /^Debug/]],
  ['agenda', ['#btn-agenda', /^Week/]], ['agenda-keys', ['#btn-agenda', /^Week/, /^Show the keys/]], ['calendar', ['#btn-view', /^Calendar/]], ['contacts', ['#btn-view', /^Contacts/]], ['heading-page-2', [title, /^More/]], // last of all, as the panel stays on the page it was left on
];

/** Distances that fonts and browsers set differently: each sign of a heading, seen from the middle of the title's first line, in pixels. */
const marks = () => [...document.querySelectorAll('.ol-head')].slice(0, 3).map((row) => {
  const r = (q) => { const e = row.querySelector(q); return e ? e.getBoundingClientRect() : null; }; const mid = (b) => (b ? Math.round(((b.top + b.bottom) / 2 - row.getBoundingClientRect().top) * 10) / 10 : null); const centre = (b) => (b ? Math.round(((b.left + b.right) / 2) * 10) / 10 : null);
  return { title: row.querySelector('.title').textContent, arrow: mid(r('.chev')), state: mid(r('.st')), tag: mid(r('.tag')), grip: mid(r('.gmark')), gripAt: centre(r('.gmark')), dotsAt: centre(r('.dots')) };
});

async function seed(theme) {
  await post('/__theme', { theme }); // the phone's own, as Safari's bars follow that
  await until('app', () => document.querySelector('.tab.current, #layer .sheet')); // a first start offers the sample documents before there is a tab
  for (let i = 0; i < 100 && !(await indexedDB.databases()).some((d) => d.name === 'serita-local'); i++) await wait(100); // the app makes its storage itself
  localStorage.setItem('serita.samples', 'seen');
  localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.theme': theme, 'org-agenda-files': '("local:ag.org")', 'org-contacts-files': 'people.org' }));
  await new Promise((done, fail) => { const q = indexedDB.open('serita-local', 1); q.onerror = () => fail(q.error); q.onsuccess = () => { const x = q.result.transaction('files', 'readwrite'); for (const [n, t] of [['ag.org', AGENDA], ['people.org', PEOPLE]]) x.objectStore('files').put({ text: t, version: 'v1' }, n); x.oncomplete = done; x.onerror = () => fail(x.error); }; });
}

async function screens(theme) {
  await until('app', () => document.querySelector('.tab.current')); await wait(400); await away();
  await write(TRIP);
  let n = 0;
  for (const [name, steps] of SCREENS) {
    const found = { theme, n: ++n, name, odd: [], errors: [] };
    try { await away(); for (const s of steps) await press(s); await wait(350); found.odd = measureSheet(); if (steps.length && !/view$|^document$/.test(name) && !top()) found.errors.push('nothing opened'); if (name === 'document') found.marks = marks(); } catch (e) { found.errors.push(e.message); }
    found.errors.push(...errors.splice(0)); found.window = [innerWidth, innerHeight, Math.round(visualViewport.height)];
    await post('/__picture', found);
  }
  await away();
}

/** The sheet with the title's or the entry's box, frame by frame; the test taps, as only a finger brings up the keyboard. */
async function keyboard() {
  await until('app', () => document.querySelector('.tab.current')); await wait(400); await away();
  await write(TRIP);
  await press('#btn-view'); await press(/^Document/); await away();
  // what the page got of the test's taps: a tap that opens nothing was either never given to the page or is the app's fault
  const taps = []; let after = null;
  for (const ev of ['pointerdown', 'pointerup', 'pointercancel', 'click']) document.addEventListener(ev, (e) => {
    if (!e.isTrusted) return; taps.push(`${ev} on ${(e.target.closest('button')?.textContent || e.target.tagName).trim().slice(0, 20)} at ${Math.round(performance.now())}`);
    if (ev === 'pointerdown' && e.target.closest('.keypad')) { clearTimeout(after); after = setTimeout(() => { if (!sheets().some((x) => x.querySelector('textarea'))) post('/__failed', { message: `a tap opened nothing: ${taps.slice(-6).join(', ')}` }); }, 2500); }
  }, true);
  let frames = []; let sheet = null; let since = 0; let known = false;
  const report = () => { const t = sheet.querySelector('textarea').getBoundingClientRect(); const b = sheet.querySelector('.body').getBoundingClientRect();
    post('/__keyboard', { name: sheet.getAttribute('aria-label'), frames, known, whole: t.bottom <= b.bottom + 1 && t.top >= b.top - 1, box: [Math.round(t.top), Math.round(t.bottom)], room: Math.round(visualViewport.height), slid: Math.round(visualViewport.offsetTop), window: innerHeight, kept: localStorage.getItem('serita.keyboard') }); };
  const look = () => {
    const s = sheets().find((x) => x.querySelector('textarea')) ?? null;
    if (s !== sheet) { sheet = s; frames = []; since = performance.now(); known = localStorage.getItem('serita.keyboard') !== null; if (s) setTimeout(() => { if (sheet === s) report(); }, 2500); }
    if (s) { const at = Math.round(s.getBoundingClientRect().top); if (frames.at(-1)?.[1] !== at) frames.push([Math.round(performance.now() - since), at]); }
    requestAnimationFrame(look);
  };
  look();
  for (;;) { // the buttons of the heading again, whenever nothing is open; the x of a sheet keeps others from opening until the next tap
    if (!sheets().length) await wait(900);
    if (!sheets().length) { document.dispatchEvent(new Event('pointerdown', { bubbles: true })); document.querySelector(title)?.click(); }
    await wait(200);
  }
}

try {
  if (scene === 'keyboard') {
    sessionStorage.setItem('scene', scene);
    if (stage === 0) { await seed('light'); sessionStorage.setItem('tour', '1'); location.reload(); } else await keyboard();
  } else if (stage >= THEMES.length * 2) await post('/__done', {});
  else if (stage % 2 === 0) { await seed(THEMES[stage / 2]); sessionStorage.setItem('tour', String(stage + 1)); location.reload(); } else { await screens(THEMES[(stage - 1) / 2]); sessionStorage.setItem('tour', String(stage + 1)); location.reload(); }
} catch (e) { await post('/__failed', { message: `${e.message} (step ${stage} of ${scene})` }); }
