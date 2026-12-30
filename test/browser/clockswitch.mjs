// org-clock-out-switch-to-state and org-clock-in-switch-to-state, in headless Chrome: reaching a done state this way does what org-todo does (Emacs 30.1): a repeating task moves on with its State line, another task gets CLOSED, and a log marker adds its State line.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}clockswitch: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
async function run(text, settings, line = 0) {
  await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
  await page.evaluate((s) => { localStorage.setItem('serita.settings', JSON.stringify(s)); }, settings);
  await page.reload(); await page.waitForSelector('.tab.current');
  if (!(await page.locator('#editor').isVisible())) { await page.click('#btn-view'); await page.getByRole('button', { name: 'Emacs', exact: true }).click(); }
  await page.fill('#editor', text);
  await page.evaluate((n) => { const e = document.getElementById('editor'); e.focus(); const i = e.value.split('\n').slice(0, n).join('\n').length + (n ? 1 : 0); e.setSelectionRange(i, i); }, line);
  await page.click('#godbtn');
  for (const k of ['c', 'x', 'i']) await page.keyboard.press(k);
  await page.waitForTimeout(200);
  if (!(await page.locator('#godbtn.on').count())) await page.click('#godbtn');
  for (const k of ['c', 'x', 'o']) await page.keyboard.press(k);
  await page.waitForTimeout(300);
  return page.evaluate(() => document.getElementById('editor').value);
}
const OUT = { 'org-clock-out-switch-to-state': 'DONE' };
let t = await run('* TODO Task\nSCHEDULED: <2026-11-20 Fri +1d>\nbody\n', OUT);
ok(/^\* TODO Task\nSCHEDULED: <2026-11-2\d [A-Z][a-z]{2} \+1d>/.test(t) && !/<2026-11-20/.test(t), `a repeating task moves its date on and stays TODO (${JSON.stringify(t.slice(0, 80))})`);
ok(/:LAST_REPEAT: \[/.test(t) && /- State "DONE"\s+from "TODO"/.test(t), 'it gets :LAST_REPEAT: and the State line');
t = await run('* TODO Task\nbody\n', { ...OUT, 'org-log-done': 'time' });
ok(/^\* DONE Task\nCLOSED: \[/.test(t), `a plain task gets CLOSED with org-log-done (${JSON.stringify(t.slice(0, 60))})`);
t = await run('* TODO Task\nbody\n', OUT);
ok(/^\* DONE Task\n(?!CLOSED)/.test(t), 'and none without it');
t = await run('#+TODO: TODO(t!) | DONE(d!)\n* TODO Task\nbody\n', OUT, 1);
ok(/^\* DONE Task\n- State "DONE"\s+from "TODO"\s+\[/m.test(t.split('\n').slice(1).join('\n')) || /\* DONE Task\n- State "DONE"\s+from "TODO"/.test(t), `a ! log marker adds the State line (${JSON.stringify(t.slice(0, 120))})`);
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
if (failed) process.exit(1);
