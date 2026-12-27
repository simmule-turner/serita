// On a phone with scheduled notifications an appointment is scheduled again every appt-display-interval minutes until its time.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const ok = (c, m) => console.log(c ? `ok: ${m}` : `FAIL: ${m}`);
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
page.on('pageerror', (e) => console.log('FAIL: page error', e.message));
const p2 = (n) => String(n).padStart(2, '0');
const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const soon = new Date(Date.now() + 14 * 60000);
const stamp = `<${soon.getFullYear()}-${p2(soon.getMonth() + 1)}-${p2(soon.getDate())} ${days[soon.getDay()]} ${p2(soon.getHours())}:${p2(soon.getMinutes())}>`;
await page.addInitScript(([text, stamp]) => {
  window.__sched = [];
  const caps = { notify: { available: true } };
  const methods = {
    'secrets.read': () => ({ text: null, lost: false }),
    hello: () => ({ platform: 'android', version: 'test', capabilities: caps }),
    'notify.schedule': (a) => { window.__sched.push({ id: a.id, at: a.at, body: a.body }); return null; },
    'notify.cancel': () => null,
    'intents.take': () => [],
  };
  window.SeritaAndroid = { post(json) { const { id, method, args } = JSON.parse(json); setTimeout(() => { try { window.__seritaBridge.reply(id, true, methods[method]?.(args ?? {}) ?? null); } catch (e) { window.__seritaBridge.reply(id, false, { code: 'error', message: e.message }); } }, 0); } };
  localStorage.setItem('serita.settings', JSON.stringify({ 'appt-active': 't', 'org-agenda-files': '("appt.org")' }));
  indexedDB.deleteDatabase('x');
  window.__seed = new Promise((res) => { const r = indexedDB.open('serita-local', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => { const t = r.result.transaction('files', 'readwrite'); t.objectStore('files').put({ text: `* Dentist\nSCHEDULED: ${stamp}\n`, version: 'v1' }, 'appt.org'); t.oncomplete = res; }; });
}, [null, stamp]);
await page.goto(`${base}/`); await page.waitForSelector('.tab.current'); await page.evaluate(() => window.__seed);
await page.reload(); await page.waitForSelector('.tab.current');
await page.waitForFunction(() => window.__sched.length > 0, null, { timeout: 15000 }).catch(() => {});
const got = await page.evaluate(() => window.__sched);
const mins = got.map((g) => Math.round(new Date(g.at).getTime() / 60000)).sort((a, b) => a - b);
const gaps = mins.slice(1).map((m, i) => m - mins[i]);
ok(got.length >= 3, `the appointment is scheduled more than once (${got.length} times)`);
ok(gaps.length > 0 && gaps.every((g) => g === 3), `3 minutes apart (${gaps})`);
ok(got.every((g) => /Dentist/.test(g.body)), `each carries the appointment text (${got[0]?.body})`);
await close();
