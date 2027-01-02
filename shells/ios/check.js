// What the app needs of the iOS shell, checked inside it: start the shell with -page check.html. Each start leaves a mark for the next one to find.
// A line is "ok ...", "FAIL ..." or "note ..."; the last one is "all ok" or "N failed". shells/ios/Tests/ShellTests.swift reads them.
import { openIdbKv } from './app/storage/kv-idb.js';
import { createLocalProvider } from './app/storage/local.js';
import { connectBridge } from './app/interface/bridge.js';
import { selftest } from './selftest.js';

const out = document.getElementById('out');
let failed = 0;
const say = (line) => { const p = document.createElement('p'); p.textContent = line; out.append(p); };
const check = (name, good, detail = '') => { if (!good) failed++; say(`${good ? 'ok' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`); };
const attempt = async (name, fn) => { try { await fn(); } catch (e) { check(name, false, `${e.name}: ${e.message}`); } };

say(`note address ${location.origin}, window ${innerWidth} x ${innerHeight}, ${navigator.userAgent}`);
check('the page is a secure context', isSecureContext === true);
await attempt('the app finds its random names', async () => check('the app finds its random names', /^[0-9a-f-]{36}$/.test(crypto.randomUUID())));
await attempt('encryption', async () => {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const back = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode('héllo')));
  check('encryption', new TextDecoder().decode(back) === 'héllo');
});
await attempt('the files of the app', async () => {
  const names = ['index.html', 'app.css', 'app/main.js', 'icons/icon-192.png'];
  const got = await Promise.all(names.map(async (n) => { const r = await fetch(n); return `${n} ${r.status} ${(await r.arrayBuffer()).byteLength > 0}`; }));
  check('the files of the app', got.every((g) => g.endsWith(' 200 true')), got.join(', '));
  check('a file that is not there answers 404', (await fetch('none.js')).status === 404);
});
await attempt('the preview of an export', async () => {
  const url = URL.createObjectURL(new Blob(['<p>shown'], { type: 'text/html' }));
  const frame = document.createElement('iframe'); frame.src = url;
  const loaded = new Promise((done) => { frame.onload = () => done(true); setTimeout(() => done(false), 5000); });
  document.body.append(frame);
  const good = await loaded && frame.contentDocument?.body?.textContent === 'shown';
  check('the preview of an export', good); frame.remove(); URL.revokeObjectURL(url);
});
await attempt('files kept', async () => {
  const files = createLocalProvider(await openIdbKv({ indexedDB, name: 'serita-check' }));
  const kept = await files.read('check.org');
  const marked = localStorage.getItem('serita-check');
  const before = Number(/(\d+)/.exec(kept?.text ?? '')?.[1] ?? 0);
  say(`note start ${before + 1}`);
  check('files and settings agree on the starts before this one', before === Number(marked ?? 0), `${before} and ${marked}`);
  const r = await files.write('check.org', `* start ${before + 1}\n`, kept ? { baseVersion: kept.version } : {});
  localStorage.setItem('serita-check', String(before + 1));
  check('a file is written', r.ok === true);
});
await attempt('the bridge', async () => {
  const bridge = await connectBridge(window);
  check('the bridge to the shell', bridge?.info.platform === 'ios', bridge?.info.version);
  if (!bridge) return;
  await selftest(bridge.call, (line) => { if (!/^(all ok|\d+ failed)$/.test(line)) { if (line.startsWith('FAIL')) failed++; say(line.startsWith('skipped') ? `note ${line}` : line); } });
  // the passwords outlast a restart, as the files do
  const text = (await bridge.call('secrets.read')).text; const all = JSON.parse(text ?? '{}'); const starts = Number(localStorage.getItem('serita-check'));
  check('the passwords of the start before are still there', (all['serita-check'] ?? 0) === starts - 1, `${all['serita-check'] ?? 0} and ${starts - 1}`);
  await bridge.call('secrets.write', { text: JSON.stringify({ ...all, 'serita-check': starts }) });
  document.getElementById('two').onclick = async () => { try { say(`note two pages: ${(await bridge.call('links.openAll', { urls: ['https://example.com/', 'https://example.org/'] })).opened.join(' ')}`); } catch (e) { say(`note two pages: ${e.message}`); } };
});
await attempt('storage', async () => { const { usage, quota } = await navigator.storage?.estimate?.() ?? {}; say(`note storage: ${Math.round(usage / 1024)} KB used of ${Math.round(quota / 2 ** 20)} MB, kept for good: ${await navigator.storage?.persisted?.()}`); });
try { const r = await fetch('https://api.github.com/', { cache: 'no-store' }); say(`note network: GitHub answers the app with ${r.status}`); } catch (e) { say(`note network: none (${e.message})`); }
say(failed === 0 ? 'all ok' : `${failed} failed`);
