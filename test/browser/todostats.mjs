// TODO statistics cookies in headless Chrome (conformance 0.1.203 and 0.1.204): C-c # counts the cookie of the heading again, with C-u every cookie.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}todostats: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click(); await btn('Dismiss').click();
const set = (text, from, to = from) => page.evaluate(([t, a, b]) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(a, b); }, [text, from, to]);
const value = () => page.evaluate(() => document.getElementById('editor').value);
const bar = () => page.locator('#godbar').isVisible();
const god = async (...ks) => { await page.locator('#editor').focus(); if (!(await bar())) { await page.keyboard.press('Escape'); await page.locator('#godbar').waitFor({ timeout: 2000 }); } for (const k of ks) await page.keyboard.press(k); };

const t = '* H [/]\n** TODO a\n** DONE b\n* K [/]\n** TODO c\n';
await set(t, 2);
await god('c', '#');
ok((await value()) === '* H [1/2]\n** TODO a\n** DONE b\n* K [/]\n** TODO c\n', `C-c # counts the cookie of the heading the cursor is under (${JSON.stringify(await value())})`);
await set(t, 2);
await god('u', 'c', '#');
ok((await value()) === '* H [1/2]\n** TODO a\n** DONE b\n* K [0/1]\n** TODO c\n', `C-u C-c # counts every cookie (${JSON.stringify(await value())})`);
const nested = '* H\n- item [/]\n  - [X] a\n    - sub [/]\n      - [X] s1\n      - [ ] s2\n  - [ ] b\n';
await set(nested, nested.indexOf('s2'));
await god('c', '#');
ok((await value()) === nested.replace('item [/]', 'item [1/2]').replace('sub [/]', 'sub [1/2]'), `C-c # in a nested item counts every item cookie around it (${JSON.stringify(await value())})`);
const body = '* H [/]\nbody\n- [X] a\n- [ ] b\n** TODO c\n';
await set(body, 8);
await god('c', '#');
ok((await value()) === body.replace('[/]', '[1/2]'), `C-c # in the text of an entry counts its boxes (${JSON.stringify(await value())})`);
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
if (failed) process.exit(1);
