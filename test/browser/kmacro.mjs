// Keyboard macros in headless Chrome, checked against what Emacs 30.1 did (conformance 0.1.163): C-x ( C-x ) C-x e, counts, the counter, typed text, apply to region lines.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}kmacro: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn(/Emacs keys/).click(); await btn('On').click(); await btn('Save').click(); await btn('‹ Settings').click().catch(() => {});
await btn('Dismiss').click().catch(() => {});
const T = 'abcdef\nghijkl\nmnopqr\nstuvwx\n';
const value = () => page.evaluate(() => document.getElementById('editor').value);
const at = () => page.evaluate(() => document.getElementById('editor').selectionStart);
const msg = () => page.locator('#message').textContent();
const godOn = async () => { if (!(await page.locator('#godbar').isVisible())) await page.keyboard.press('Escape'); };
const fresh = async () => { await page.evaluate((t) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(0, 0); }, T); await godOn(); };
const god = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await page.waitForTimeout(25); } };
const settle = () => page.waitForTimeout(150);
// god-mode is on after fresh(): x ( starts, f f d are C-f C-f C-d, x ) ends
await fresh();
await god('x', '(');
ok(/Defining kbd macro/.test(await msg()), `C-x ( says it is defining (${await msg()})`);
await god('f', 'f', 'd', 'x', ')');
await settle();
ok((await value()) === 'abdef\nghijkl\nmnopqr\nstuvwx\n' && /Keyboard macro defined/.test(await msg()), `the keys ran while recorded (${await msg()})`);
await god('x', 'e');
await settle();
ok((await value()) === 'abde\nghijkl\nmnopqr\nstuvwx\n', 'C-x e runs the macro once');
// a count, until it fails, and a failure part-way keeps the work done (cf-3, cf-0)
await fresh();
await god('x', '(', 'f', 'f', 'd', 'x', ')');
await settle();
await page.evaluate((t) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.setSelectionRange(0, 0); }, T);
await godOn();
await god('u', '3', 'x', 'e');
await settle();
ok((await value()) === 'abde\ngijkl\nmnopqr\nstuvwx\n', `C-u 3 C-x e runs it three times, one of them while recorded is not counted (${JSON.stringify(await value())})`);
// the counter and typed text
await fresh();
await god('x', '(', 'x', 'k', 'i');
await page.keyboard.press('Escape');
await page.keyboard.type(' ');
await godOn();
await god('x', ')');
await settle();
ok((await value()) === '0 abcdef\nghijkl\nmnopqr\nstuvwx\n', `the counter and typed text work while recording (${JSON.stringify(await value())})`);
await god('x', 'e');
await settle();
ok((await value()).startsWith('0 1 abcdef'), `C-x e inserts the next counter value and the typed space at the cursor (${JSON.stringify((await value()).slice(0, 12))})`);
// until it fails, keeping what it did (cf-0)
await fresh();
await god('x', '(', 'f', 'f', 'd', 'x', ')');
await settle();
await page.evaluate((t) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.setSelectionRange(0, 0); }, T);
await godOn();
await god('u', '0', 'x', 'e');
await settle();
ok((await value()) === 'abde\ngijl\nnoqrstvw\n' && /End of buffer/.test(await msg()), `C-u 0 C-x e repeats until it fails and keeps the work done (${JSON.stringify(await value())}, ${await msg()})`);
// apply to the lines of a region (reg-l23): the macro C-a x C-e ! on lines 2 and 3
await fresh();
await god('x', '(', 'a');
await page.keyboard.press('Escape');
await page.keyboard.type('x');
await godOn();
await god('e');
await page.keyboard.press('Escape');
await page.keyboard.type('!');
await godOn();
await god('x', ')');
await settle();
await page.evaluate((t) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.setSelectionRange(7, 21); }, T);
await godOn();
await god('x', 'k', 'r');
await settle();
ok((await value()) === 'abcdef\nxghijkl!\nxmnopqr!\nstuvwx\n', `C-x C-k r runs the macro on the lines that begin in the region (${JSON.stringify(await value())})`);
// the macro ring (conformance 0.1.164): the macro made last goes on the ring when a new one starts, with the counter it had
const mx = async (name) => { await page.evaluate(() => document.getElementById('editor').focus()); await page.keyboard.press('Alt+x'); await page.keyboard.type(name); await page.keyboard.press('Enter'); await settle(); };
for (let i = 0; i < 12; i++) await mx('kmacro-delete-ring-head'); // an empty ring, whatever the earlier checks left
await fresh();
await god('x', '(', 'f', 'x', ')'); await settle();           // A = C-f
await god('x', '(', 'n', 'x', ')'); await settle();           // B = C-n; A is on the ring
await mx('kmacro-view-macro');
ok(/^Last macro \[0\]: C-n$/.test(await msg()), `view-macro names the last macro and the counter (${await msg()})`);
await mx('kmacro-view-ring-2nd');
ok(/^2nd macro \[0\]: C-f$/.test(await msg()), `view-ring-2nd names the next one (${await msg()})`);
await mx('kmacro-swap-ring');
ok(/^Macro \[0\]: C-f$/.test(await msg()), `swap makes the second macro last (${await msg()})`);
await mx('kmacro-cycle-ring-previous');
ok(/^Macro \[0\]: C-n$/.test(await msg()), `cycle-previous brings the other one back (${await msg()})`);
await mx('kmacro-delete-ring-head');
ok(/^Macro \[0\]: $/.test(await msg()), `delete-ring-head drops the last macro and takes the head of the ring, here the empty one the first start pushed (${await msg()})`);
await mx('kmacro-delete-ring-head');
ok(/^Macro \[0\]: C-f$/.test(await msg()), `and the next (${await msg()})`);
await mx('kmacro-cycle-ring-previous');
ok(/^Only one keyboard macro defined\.$/.test(await msg()), `an empty ring says so (${await msg()})`);
await mx('kmacro-delete-ring-head');
ok(/^Keyboard macro ring is now empty\.$/.test(await msg()), `deleting the only macro empties it (${await msg()})`);
await mx('kmacro-delete-ring-head');
ok(/^No keyboard macro defined\.$/.test(await msg()), `and again (${await msg()})`);
// start then end with nothing recorded puts the ring back
await fresh();
await god('x', '(', 'f', 'x', ')'); await settle();
await god('x', '(', 'x', ')'); await settle();
await mx('kmacro-view-macro');
ok(/^Last macro \[0\]: C-f$/.test(await msg()), `an empty macro leaves the last one as it was (${await msg()})`);
// a name makes a command: M-x runs it
await mx('kmacro-name-last-macro');
await page.keyboard.type('forward-one'); await page.keyboard.press('Enter'); await settle();
await page.evaluate((t) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(0, 0); }, T);
await mx('forward-one');
ok((await at()) === 1, `a named macro runs from M-x (point ${await at()})`);
// the editing buffer: C-x C-k RET shows the macro as text, C-c C-c makes the changed text the macro
await fresh();
await god('x', '(', 'f', 'f', 'x', ')'); await settle(); // C-f C-f
await mx('kmacro-edit-macro');
ok(/\*Edit Macro\*/.test(await page.locator('.tab.current').textContent()), 'C-x C-k RET opens the *Edit Macro* tab');
const edit = await value();
ok(edit.startsWith(';; Keyboard Macro Editor.  Press C-c C-c to finish; press C-x k RET to cancel.\n;; Original keys: 2*C-f\n\nCommand: last-kbd-macro\nKey: none\n\nMacro:\n\n2*C-f\t\t\t;; ') && /\(Edmacro\)/.test(await page.locator('#modeline').textContent()), `it holds the header and 2*C-f (${JSON.stringify(edit)})`);
await page.evaluate(() => { const e = document.getElementById('editor'); const i = e.value.lastIndexOf('2*C-f'); e.value = `${e.value.slice(0, i)}3*C-f${e.value.slice(i + 5)}`; e.dispatchEvent(new Event('input')); e.focus(); });
await godOn(); // a keyboard's own C-c stays copy: the prefix comes from god-mode
await god('c', 'c'); await settle();
ok(/Compiling keyboard macro\.\.\.done/.test(await msg()) && !/Edit Macro/.test(await page.locator('#tabs').textContent()), `C-c C-c closes the tab (${await msg()})`);
await page.evaluate((t) => { const e = document.getElementById('editor'); e.value = t; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(0, 0); }, T);
await godOn();
await god('x', 'e'); await settle();
ok((await at()) === 3, `the macro now moves three characters (point ${await at()})`);
await mx('kmacro-edit-macro');
await godOn();
await god('x', ' ', 'k'); await settle(); await page.keyboard.press('Enter'); await settle();
await page.locator('.sheet').getByRole('button', { name: 'Kill', exact: true }).click().catch(() => {});
await settle();
ok(!/Edit Macro/.test(await page.locator('#tabs').textContent()), `C-x k RET kills the tab (${await page.locator('#tabs').textContent()} | ${await msg()} | ${await page.locator('.sheet').count()})`);
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
