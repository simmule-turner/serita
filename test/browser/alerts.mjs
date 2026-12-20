// Alerts in headless Chrome: a countdown that ends runs org-timer-done-hook and the handler, a clock over its Effort alerts once, and an appointment that is near is shown.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}alerts: ${m}`); if (!c) failed++; };
const functions = [
  '(defun my-hook () (message "hook ran"))',
  '(defun my-handler (s) (message "handled %s" s))',
  '(defun my-appt (m d s) (message "appt in %s: %s" m s))',
].join('\n\n');
const alerts = [
  "(add-hook 'org-timer-done-hook #'my-hook)",
  "(setq org-show-notification-handler #'my-handler)",
  "(setq appt-disp-window-function #'my-appt)",
  '(appt-activate 1)',
].join('\n');
const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.evaluate(async ([text]) => {
  await new Promise((res, rej) => { const r = indexedDB.open('serita-local', 1); r.onsuccess = () => { const t = r.result.transaction('files', 'readwrite'); t.objectStore('files').put({ text, version: 'v1' }, 'init.el'); t.oncomplete = res; t.onerror = rej; }; });
  localStorage.setItem('serita.settings', JSON.stringify({ 'serita-init-file': 'local:init.el' }));
}, [`${functions}\n\n${alerts}\n`]);
await page.reload();
await page.getByRole('button', { name: 'Run', exact: true }).click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Init file:'));
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click(); await btn('Dismiss').click();
await page.evaluate(() => { window.__echo = []; new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) window.__echo.push(n.textContent); }).observe(document.getElementById('message'), { childList: true, characterData: true, subtree: true }); });
const echoes = () => page.evaluate(() => window.__echo);
const set = (text, from, to = from) => page.evaluate(([t, a, b]) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(a, b); }, [text, from, to]);
const bar = () => page.locator('#godpad').isVisible();
const god = async (...ks) => { await page.locator('#editor').focus(); if (!(await bar())) { await page.keyboard.press('Escape'); await page.locator('#godpad').waitFor({ timeout: 2000 }); } for (const k of ks) await page.keyboard.press(k); };

// the countdown: the hook runs, then the handler replaces the default echo
await set('* TODO Boil the eggs\n', 3);
await god('c', 'x', ';');
await page.keyboard.type('0:00:02'); await page.keyboard.press('Enter');
await page.waitForFunction(() => window.__echo.some((m) => /^handled .*: time out$/.test(m)), null, { timeout: 8000 });
const e1 = await echoes();
ok(e1.includes('hook ran'), 'org-timer-done-hook ran');
ok(e1.includes('handled TODO Boil the eggs: time out'), 'org-show-notification-handler got the heading with ": time out"');
ok(e1.indexOf('hook ran') < e1.indexOf('handled TODO Boil the eggs: time out'), 'the hook ran before the handler');
ok(!e1.includes('TODO Boil the eggs: time out'), 'the default echo was replaced');

// clock effort: already over, so the alert comes at once, and not again
await page.evaluate(() => { window.__echo.length = 0; });
const work = '* TODO Work\n:PROPERTIES:\n:Effort: 1:00\n:END:\n:LOGBOOK:\nCLOCK: [2026-01-01 Thu 09:00]--[2026-01-01 Thu 10:30] =>  1:30\n:END:\n';
await set(work, 3);
await god('c', 'x', 'i');
await page.waitForFunction(() => window.__echo.some((m) => /handled Task/.test(m)), null, { timeout: 5000 });
ok((await echoes()).includes('handled Task ‘TODO Work’ should be finished by now. (1:00)') || (await echoes()).some((m) => /handled Task ‘.*Work’ should be finished by now\. \(1:00\)/.test(m)), 'the handler got the Effort text');
await page.waitForTimeout(1500);
ok((await echoes()).filter((m) => /handled Task/.test(m)).length === 1, 'the alert came once');

// an appointment that is near is shown by appt-disp-window-function
const now = new Date();
const soon = new Date(now.getTime() + 5 * 60000);
const p2 = (n) => String(n).padStart(2, '0');
const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const stamp = `<${soon.getFullYear()}-${p2(soon.getMonth() + 1)}-${p2(soon.getDate())} ${days[soon.getDay()]} ${p2(soon.getHours())}:${p2(soon.getMinutes())}>`;
await set(`* Dentist :health:\nSCHEDULED: ${stamp}\n`, 3);
await page.click('#btn-files'); await btn('Save as').click(); await sheet.getByLabel('File name').fill('appt.org'); await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote'));
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click();
await btn('‹ Settings').click().catch(() => {}); await btn('Dismiss').click().catch(() => {});
await page.waitForTimeout(200);
await page.evaluate(() => document.getElementById('editor').focus());
await page.keyboard.press('Alt+x'); await page.keyboard.type('org-agenda-file-to-front'); await page.keyboard.press('Enter');
await page.waitForFunction(() => document.getElementById('message').textContent.includes('agenda file list'));
await page.evaluate(() => { window.__echo.length = 0; });
await page.waitForFunction(() => window.__echo.some((m) => /^appt in \d+: /.test(m)), null, { timeout: 40000 });
const hit = (await echoes()).find((m) => /^appt in \d+: /.test(m));
ok(/Dentist\s+:health:$/.test(hit) && hit.includes(`${p2(soon.getHours())}:${p2(soon.getMinutes())} Dentist`), `the display function got the minutes and the text (${hit})`);
// Settings, Emacs, Alerts: the rows, in order, with the init file's setting shown as read-only
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click();
const rows = await sheet.locator('.item').allTextContents();
const at = rows.findIndex((r) => /^Appointments/.test(r));
ok(at >= 0 && /^Clock sound/.test(rows[at + 1]) && /^Repeat interval/.test(rows[at + 2]) && /^Sound/.test(rows[at + 3]) && /^Warning minutes/.test(rows[at + 4]), 'Settings, Emacs has the Alerts rows in alphabetical order');
ok(/init file/.test(rows[at]), 'Appointments shows that the init file turned it on');
// the rows keep what they are given: a row the init file does not set is saved, shown and read back (Sound, Clock sound and Warning minutes)
await sheet.locator('.item', { hasText: /^Sound/ }).click();
await sheet.locator('textarea').fill('(setq appt-audible nil)'); await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent === 'Sound saved');
await sheet.locator('.item', { hasText: /^Clock sound/ }).click();
await sheet.locator('textarea').fill('(setq org-clock-sound t)'); await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent === 'Clock sound saved');
await sheet.locator('.item', { hasText: /^Warning minutes/ }).click();
await sheet.locator('textarea').fill('(setq appt-message-warning-time 20)'); await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent === 'Warning minutes saved');
const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('serita.settings')));
ok(kept['appt-audible'] === 'nil' && kept['org-clock-sound'] === 't' && kept['appt-message-warning-time'] === '20', `the rows are stored (${JSON.stringify(kept)})`);
const shown = await sheet.locator('.item').allTextContents();
ok(/Sound.*Off/.test(shown.find((r) => /^Sound/.test(r))) && /Clock sound.*Beep/.test(shown.find((r) => /^Clock sound/.test(r))) && /Warning minutes.*20/.test(shown.find((r) => /^Warning minutes/.test(r))), 'the rows show the saved values');
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
if (failed) process.exit(1);
