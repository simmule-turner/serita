// Time away from the clock, clocks left open and clocking in while one is open, in headless Chrome: the sheets, their keys, the settings and what is written.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}clockaway: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 }, timezoneId: 'America/New_York', godStays: true })).newPage(); page.setDefaultTimeout(8000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
const sheet = () => page.locator('.sheet').last(); const pause = (ms = 300) => page.waitForTimeout(ms);
/** The whole text, as saved: a new drawer is folded on the screen. */
const text = async () => { if (await page.locator('.sheet').count()) return page.evaluate(() => document.getElementById('editor').value); await page.click('#btn-save'); await page.waitForTimeout(200); return page.evaluate(async () => { const { openIdbKv } = await import('/app/storage/kv-idb.js'); return (await (await openIdbKv({ indexedDB, name: 'serita-local' })).get('work.org')).text; }); };
const title = async () => ((await page.locator('.sheet').count()) ? sheet().locator('h2').innerText() : 'none');
const rows = async () => (await sheet().locator('.item span:first-child').allInnerTexts()).join('|');
const said = () => page.locator('#message').innerText();
const row = (t) => sheet().locator('.item', { hasText: t }).first();
/** Opens work.org with a clock on Plan that began `clock` minutes ago, `idle` minutes after the last tap; `mine` false makes it one left open. */
async function open({ clock = 60, idle = 0, limit = '15', mine = true, more = {} }) {
  await page.goto(`${base}/manifest.webmanifest`); // a page of the same address without the app, so nothing writes over what is put here
  await page.evaluate(async (o) => {
    const { openIdbKv } = await import('/app/storage/kv-idb.js');
    const two = (n) => String(n).padStart(2, '0');
    const at = new Date(Date.now() - o.clock * 60000); at.setSeconds(0, 0);
    const stamp = `[${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][at.getDay()]} ${two(at.getHours())}:${two(at.getMinutes())}]`;
    const kv = await openIdbKv({ indexedDB, name: 'serita-local' });
    await kv.update('work.org', () => ({ write: { text: `* TODO Plan\n:LOGBOOK:\nCLOCK: ${stamp}\n:END:\n* Call\ntext\n`, version: `v${Date.now()}` }, result: undefined }));
    localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', ...(o.limit ? { 'org-clock-idle-time': o.limit } : {}), ...o.more }));
    localStorage.setItem('serita.session', JSON.stringify({ current: 0, buffers: [{ name: 'local:work.org', folds: {}, mode: 'org' }] }));
    if (o.mine) localStorage.setItem('serita.clock', new Date(Date.UTC(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes())).toISOString()); else localStorage.removeItem('serita.clock');
  }, { clock, limit, mine, more });
  await page.evaluate((m) => localStorage.setItem('serita.lastInput', String(Date.now() - m * 60000)), idle);
  await page.goto(`${base}/`); await page.waitForSelector('.tab.current'); await pause(500);
}
const caret = (find) => page.evaluate((f) => { const e = document.getElementById('editor'); const i = e.value.indexOf(f); e.focus(); e.setSelectionRange(i, i); }, find);
const keysNow = async (...ks) => { if (!(await page.locator('#godbtn.on').count())) await page.click('#godbtn'); for (const k of ks) await page.keyboard.press(k); await pause(); };
const clocks = async () => (await text()).split('\n').filter((l) => /CLOCK/.test(l));
const minutes = (l) => { const m = /=>\s+(\d+):(\d\d)$/.exec(l); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const near = (n, want) => n !== null && Math.abs(n - want) <= 1;

await open({ idle: 20 });
ok((await text()).startsWith('* TODO Plan'), 'the file is open again');
ok(await title() === 'Time away', `after 20 minutes with a limit of 15 the question comes (${await title()})`);
ok(await rows() === 'Keep the time|Keep it and clock out|Subtract it and go on|Subtract it and clock out|Got back earlier|Cancel the clock|Go to the clock|Leave as it is', `with every answer (${await rows()})`);
ok(/Plan: idle for 2[01] minutes, since .*\. Clocked in (?:at \d|yesterday \d)/.test(await sheet().innerText()), 'and says what and how long');
await row('Subtract it and go on').click(); await pause(400);
ok(/^Clock stopped at .*\. Clock starts at /.test(await said()), `the messages are Emacs's (${await said()})`);
let c = await clocks();
ok(c.length === 2 && /^CLOCK: \[[^\]]+\]$/.test(c[0]) && near(minutes(c[1]), 40), `Subtract closes the clock at 40 minutes and starts one now (${c.join(' / ')})`);
await page.locator('button[aria-label="Undo"]').first().click(); await pause();
ok((await clocks()).length === 1 && !(await clocks())[0].includes('--'), `one undo takes it all back (${(await clocks()).join(' / ')})`);

await open({ idle: 20 }); await row('Keep the time').click(); await pause();
ok(await title() === 'Keep the time' && await sheet().locator('input').inputValue() === '20', 'Keep asks for the minutes, all of them filled in');
await sheet().locator('input').fill('99'); await sheet().getByRole('button', { name: 'Keep', exact: true }).click(); await pause();
ok((await sheet().innerText()).includes('Type a whole number from 0 to 20'), 'more than there were is refused');
await sheet().getByRole('button', { name: '‹ Time away' }).click(); await pause(); ok(await title() === 'Time away', 'the button at the left goes back');
await row('Got back earlier').click(); await pause(); await sheet().locator('input').fill('5'); await page.keyboard.press('Enter'); await pause(400);
c = await clocks(); ok(c.length === 2 && near(minutes(c[1]), 40) && !c[0].includes('--'), 'Got back 5 minutes ago closes at 40 and starts again');

await open({ idle: 20 }); await page.keyboard.press('i'); await pause(); ok(await title() === 'none' && (await clocks()).length === 1, `the key i leaves it as it is (${await title()} ${(await clocks()).join(' / ')})`);
await open({ idle: 20 }); await page.keyboard.press('S'); await pause(400);
c = await clocks(); ok(c.length === 1 && near(minutes(c[0]), 40), 'the key S subtracts and clocks out');
await caret('Call'); await keysNow('c', 'x', 'i');
ok(await title() === 'Clock in' && /You stopped another clock 2[01] mins ago; start this one from then\?/.test(await sheet().innerText()), 'the next clock-in offers to start from then');
await sheet().getByRole('button', { name: 'Yes', exact: true }).click(); await pause(400); await keysNow('c', 'x', 'o');
c = await clocks(); ok(c.length === 2 && near(minutes(c[1]), 20), `Yes starts it there (${c.join(' / ')})`);

await open({ idle: 10 }); ok(await title() === 'none', '10 minutes with a limit of 15 ask nothing');
await open({ idle: 500, limit: '' }); ok(await title() === 'none', 'and nothing asks without the setting');
await open({ idle: 500, mine: false }); ok(await title() === 'none', 'nor about a clock that was not started here');

// a clock left open
await open({ clock: 90, mine: false, limit: '' }); await caret('Call'); await keysNow('c', 'x', 'i');
ok(await title() === 'Clock in' && await rows() === 'Keep the time and close it|Cancel that clock|Go to that clock|Leave it open' && (await sheet().innerText()).includes('Plan has a clock left open since'), `clocking in elsewhere asks about it (${await rows()})`);
await sheet().getByRole('button', { name: 'Dismiss' }).click(); await pause(); ok((await clocks()).length === 1, 'the × clocks nothing in');
await caret('Call'); await keysNow('c', 'x', 'i'); await row('Cancel that clock').click(); await pause(400);
c = await clocks(); const t = await text(); ok(c.length === 1 && t.startsWith('* TODO Plan\n* Call\n:LOGBOOK:'), `Cancel takes the old one away and starts the new one on its heading (${JSON.stringify(t)})`);
await open({ clock: 90, mine: false, limit: '' }); await caret('Call'); await keysNow('c', 'x', 'i'); await row('Keep the time and close it').click(); await pause(); await page.keyboard.press('Enter'); await pause(400);
c = await clocks(); ok(c.length === 2 && near(minutes(c[0]), 90) && !c[1].includes('--'), `Keep closes it with its time (${c.join(' / ')})`);
await open({ clock: 90, mine: false, limit: '' }); await caret('Call'); await keysNow('c', 'x', 'i'); await row('Go to that clock').click(); await pause(400);
ok((await clocks()).length === 1 && await page.evaluate(() => document.getElementById('editor').selectionStart) < 20, 'Go to that clock goes there and clocks nothing in');
await open({ clock: 90, mine: false, limit: '', more: { 'org-clock-auto-clock-resolution': 'nil' } }); await caret('Call'); await keysNow('c', 'x', 'i');
ok(await title() === 'none' && (await clocks()).filter((l) => !l.includes('--')).length === 2, 'set to Never it asks nothing and leaves the old one open');
await keysNow('c', 'x', 'o'); ok((await clocks())[0].includes('--') === false && (await clocks())[1].includes('--'), 'and clocking out stops the one that was started');

// C-c C-x C-z
await open({ clock: 90, mine: false, limit: '' }); await caret('Call'); await keysNow('c', 'x', 'z');
ok(await title() === 'Clock left open' && await rows() === 'Keep the time|Keep it and clock out|Start again from now|Cancel the clock|Go to the clock|Leave it open' && /Plan, in work\.org: open since .*, 1 hour 3[01] minutes\.$/m.test(await sheet().innerText()), `C-c C-x C-z shows it (${await sheet().innerText().catch(() => 'none')})`);
await row('Keep the time').click(); await pause(); await page.keyboard.press('Enter'); await pause();
ok(/^Clock starts at /.test(await said()) && (await clocks()).length === 1, 'Keep all: the clock runs on'); await keysNow('u', 'c', 'x', 'z'); ok(await title() === 'none' && await said() === 'No clock is left open', `C-u leaves the running one out (${await said()})`);

// Settings
await page.click('#btn-menu'); await sheet().getByRole('button', { name: 'Settings', exact: true }).click(); await pause(); await row('Emacs').click(); await pause();
const names = (await sheet().locator('.item span:first-child').allInnerTexts()).filter((x) => /^(Ask about|Clock go|Clock idle|Clock in )/.test(x));
ok(names.join('|') === 'Ask about open clocks|Clock go-to finds the last task|Clock idle minutes|Clock in changes state to', `the settings are in their places (${names.join('|')})`);
await row('Ask about open clocks').click(); await pause(); ok((await sheet().locator('.chip').allInnerTexts()).join('|') === 'Always|If none runs|Never', 'with its three choices');
await sheet().getByRole('button', { name: 'Always', exact: true }).click(); await sheet().getByRole('button', { name: 'Save', exact: true }).click(); await pause();
await row('Clock idle minutes').click(); await pause(); await sheet().locator('textarea').fill('(setq org-clock-idle-time 25)'); await sheet().getByRole('button', { name: 'Save', exact: true }).click(); await pause();
const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('serita.settings')));
ok(kept['org-clock-idle-time'] === '25' && kept['org-clock-auto-clock-resolution'] === 't', 'and both are kept');

await close(); process.exit(failed ? 1 : 0);
