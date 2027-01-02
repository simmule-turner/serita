// Settings fits one screen, the GitHub and WebDAV sheets end in [‹ Settings][Reset][Save], and Syncing talks to a calendar server (faked here).
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}syncing: ${m}`); if (!c) failed++; };
const context = await browser.newContext({ viewport: { width: 393, height: 740 } });
const files = new Map([['serita-stale.ics', 'old'], ['mine.ics', 'keep']]);
const calls = [];
await context.route('https://dav.test/**', async (route) => {
  const req = route.request();
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  if (req.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: cors }); return; }
  calls.push(`${req.method()} ${new URL(req.url()).pathname}`);
  const name = decodeURIComponent(new URL(req.url()).pathname.split('/').pop());
  if (req.method() === 'PROPFIND') {
    const rows = [...files.keys()].map((n) => `<response><href>/cal/${encodeURIComponent(n)}</href></response>`).join('');
    await route.fulfill({ status: 207, headers: { ...cors, 'content-type': 'application/xml' }, body: `<?xml version="1.0"?><multistatus xmlns="DAV:"><response><href>/cal/</href></response>${rows}</multistatus>` });
  } else if (req.method() === 'DELETE') { files.delete(name); await route.fulfill({ status: 204, headers: cors }); }
  else if (req.method() === 'PUT') { files.set(name, req.postData()); await route.fulfill({ status: 201, headers: cors }); }
  else await route.fulfill({ status: 405, headers: cors });
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('#layer .sheet').last();
const btn = (name) => sheet.getByRole('button', { name, exact: true });

const now = new Date();
const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][now.getDay()]}`;
await page.fill('#editor', `* Dentist :health:\n<${stamp} 10:00-11:00>\n* Pay rent\nDEADLINE: <${stamp}>\n`);
await page.click('#btn-files'); await btn('Save as').click(); await sheet.getByLabel('File name').fill('plan.org'); await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent.startsWith('Wrote'));
await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('serita.settings') ?? '{}'); s['org-agenda-files'] = '("plan.org")'; localStorage.setItem('serita.settings', JSON.stringify(s)); });
await page.click('#btn-menu'); await btn('Settings').click();
const rows = await sheet.locator('.body .item').evaluateAll((els) => els.map((e) => e.querySelector('span')?.textContent));
ok(rows.indexOf('Syncing') === rows.indexOf('WebDAV') + 1, 'Syncing comes right after WebDAV');
ok(!(await sheet.textContent()).includes('Close') && !(await sheet.textContent()).includes('Restart to update'), 'Settings has no Close button and no Restart row while the app is current');
const room = await sheet.evaluate((el) => ({ over: el.querySelector('.body').scrollHeight - el.querySelector('.body').clientHeight, slack: innerHeight - parseFloat(getComputedStyle(document.getElementById('layer')).getPropertyValue('--message-h') || '0') - el.getBoundingClientRect().height }));
ok(room.over <= 0, `Settings does not scroll at 393 by 740 (${room.over}px over)`);
ok(room.slack >= 40, `there is room for the Restart row (${Math.round(room.slack)}px free)`);

await sheet.getByRole('button', { name: /^GitHub/ }).click();
const labels = await sheet.locator('.row button').allTextContents();
ok(labels.join('|') === '‹ Settings|Reset|Save', `GitHub ends in [‹ Settings][Reset][Save] (${labels.join(' ')})`);
await btn('Reset').click();
ok((await sheet.locator('h2').textContent()) === 'Reset GitHub?', 'Reset asks first');
ok((await sheet.locator('.row button').allTextContents()).join('|') === 'Reset', 'the confirmation has no Cancel beside the x');
await sheet.locator('button.dismiss').click();
await page.click('#btn-menu'); await btn('Settings').click(); await sheet.getByRole('button', { name: /^GitHub/ }).click();
await btn('‹ Settings').click();
await sheet.getByRole('button', { name: /^WebDAV/ }).click();
ok((await sheet.locator('.row button').allTextContents()).join('|') === '‹ Settings|Reset|Save', 'WebDAV ends in [‹ Settings][Reset][Save]');
await btn('‹ Settings').click();

await sheet.getByRole('button', { name: /^Syncing/ }).click();
ok((await sheet.locator('h2').textContent()) === 'Syncing', 'Syncing opens');
const box = sheet.getByRole('checkbox', { name: /Use WebDAV credentials/ });
ok(await box.getAttribute('aria-checked') === 'false', 'the checkbox starts off with no WebDAV login saved');
ok(await sheet.getByLabel('Password').isVisible(), 'its own user name and password show');
await box.click();
ok(await box.getAttribute('aria-checked') === 'true' && await sheet.getByLabel('Password').isDisabled(), 'checking it turns the login fields off');
await box.click();
const over = await sheet.locator('.body').evaluate((b) => b.scrollHeight - b.clientHeight);
ok(over <= 0, `the tallest Syncing sheet does not scroll (${over}px over)`);
const tall = page.viewportSize();
await page.setViewportSize({ width: 393, height: 420 });
const ticks = await page.locator('.sheet').last().locator('.item.check.sync').evaluateAll((els) => els.map((x) => Math.round(x.getBoundingClientRect().height)));
ok(ticks.length === 3 && ticks.every((x) => x === 27), `the tick rows keep their height on a short screen (${ticks.join('/')}px)`);
await page.setViewportSize(tall);
const edge = await sheet.evaluate((s) => { const r = s.getBoundingClientRect(); return [...s.querySelectorAll('button, input')].every((e) => { const b = e.getBoundingClientRect(); return b.width === 0 || (b.right <= r.right + 0.5 && b.left >= r.left - 0.5); }); });
ok(edge, 'nothing sticks out past the sheet at 393 wide');

await sheet.getByLabel('Calendar address (CalDAV)').fill('http://dav.test/cal/');
await sheet.getByRole('button', { name: 'Save', exact: true }).click();
ok((await page.locator('#message').textContent()).includes('Calendar address must start with https://'), 'an http calendar address is refused on Save');
await sheet.getByLabel('Calendar address (CalDAV)').fill('https://dav.test/cal/');
await sheet.getByLabel('User name').fill('me');
await sheet.getByLabel('Password').fill('pw');
ok(await sheet.getByLabel('Days back').inputValue() === '30' && await sheet.getByLabel('Days ahead').inputValue() === '183', 'the window starts at 30 days back and 183 ahead');
await sheet.getByLabel('Days back').fill('x');
await btn('Sync').click();
await page.waitForFunction(() => document.getElementById('message').textContent.includes('Days back must be a whole number'));
ok(true, 'a window that is not a number is refused');
await sheet.getByLabel('Days back').fill('1');
await sheet.getByLabel('Days ahead').fill('2');
await btn('Sync').click();
await page.waitForFunction(() => /\d\d:\d\d, \d+ events/.test(document.querySelector('#layer .sheet:last-child .syncstatus')?.textContent ?? ''));
ok(!files.has('serita-stale.ics') && files.has('mine.ics'), 'Sync removes the object of ours that is no longer wanted and leaves the others');
const sent = [...files.values()].join('\n');
ok(/SUMMARY:Dentist/.test(sent) && /SUMMARY:Pay rent/.test(sent) && /CATEGORIES:health,/.test(sent) && /TRIGGER:-PT12M/.test(sent), 'the agenda entries of today are sent, with their tags and an alarm on the timed one');
const before = calls.length;
await btn('Rebuild').click();
await page.waitForFunction(() => /\d\d:\d\d, \d+ events/.test(document.querySelector('#layer .sheet:last-child .syncstatus')?.textContent ?? ''));
ok(calls.length > before && calls.includes('PROPFIND /cal/'), 'Rebuild talks to the server again');
const tick = (n) => sheet.getByRole('checkbox', { name: new RegExp(`^.?\\s*${n}`) });
ok(await tick('Calendar').getAttribute('aria-checked') === 'true' && await tick('Contacts').getAttribute('aria-checked') === 'true', 'Calendar and Contacts both start ticked');
await tick('Calendar').click();
await tick('Contacts').click();
await btn('Sync').click();
await page.waitForFunction(() => document.getElementById('message').textContent === 'Tick Calendar or Contacts');
ok(true, 'with neither ticked, Sync says so');
await tick('Calendar').click();
await btn('Save').click();
await page.waitForFunction(() => document.getElementById('message').textContent === 'Syncing saved');
await sheet.getByRole('button', { name: /^Syncing/ }).click();
ok((await sheet.getByLabel('Calendar address (CalDAV)').inputValue()) === 'https://dav.test/cal/', 'Save keeps the address');
// A day later the "today" items are another day's: an app left open past midnight, or resumed, syncs the calendar again to clear the old ones.
{
  const p2 = await context.newPage();
  p2.on('pageerror', (e) => errors.push(e.message));
  await p2.clock.install({ time: new Date() });
  await p2.goto(`${base}/`);
  await p2.waitForSelector('.tab.current');
  await p2.waitForFunction(() => /Calendar: sent|sync/.test(document.body.textContent) || true);
  await p2.waitForTimeout(1500);
  const n0 = calls.filter((c) => c.startsWith('PROPFIND')).length;
  await p2.clock.fastForward('25:00:00');
  await p2.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await p2.waitForTimeout(1500);
  ok(calls.filter((c) => c.startsWith('PROPFIND')).length > n0, 'the calendar syncs again when the day has changed');
  await p2.close();
}
await btn('Reset').click();
await btn('Reset').last().click();
await page.waitForFunction(() => document.getElementById('message').textContent === 'Syncing reset');
await sheet.getByRole('button', { name: /^Syncing/ }).click();
ok((await sheet.getByLabel('Calendar address (CalDAV)').inputValue()) === '', 'Reset clears the address');
ok(errors.length === 0, `no page errors${errors.length ? ': ' + errors.join('; ') : ''}`);
await close();
process.exit(failed ? 1 : 0);
