// A keyboard macro keeps what is typed in a search, in a query replace and in the other questions, in headless Chrome.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}macroask: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 }, hasTouch: true, godStays: true })).newPage();
page.setDefaultTimeout(6000);
page.on('pageerror', (e) => ok(false, `no page error: ${e.message}`));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true' })); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const text = () => page.inputValue('#editor'); const said = () => page.locator('#message').textContent(); const open = () => page.locator('#findbar').isVisible();
const at = () => page.evaluate(() => document.getElementById('editor').selectionStart);
const god = async (on) => { if (((await page.getAttribute('#godbtn', 'aria-pressed')) === 'true') !== on) { await page.click('#godbtn'); await page.waitForTimeout(40); } };
const press = async (s) => { for (const k of s.split(' ')) { await page.keyboard.press({ SPC: 'Space', RET: 'Enter', DEL: 'Backspace' }[k] ?? k.replace(/^C-/, 'Control+').replace(/^M-/, 'Alt+')); await page.waitForTimeout(20); } };
const load = async (t, p = 0) => { await god(false); if (await open()) await page.keyboard.press('Escape'); await page.fill('#editor', t); await page.evaluate((x) => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(x, x); }, p); };
/** Records what `keys` does, held Ctrl and Alt or in god-mode, puts the text back and plays it. */
const macro = async (t, keys, { inGod = false, times = '' } = {}) => {
  await load(t); await god(true); await press('x SPC ('); await god(inGod);
  if (typeof keys === 'string') await press(keys); else await keys();
  const live = [await text(), await at()]; await god(true); await press('x SPC )'); const end = await said();
  await load(t); await god(true); await press(`${times ? `u ${times} ` : ''}x SPC e`); await page.waitForTimeout(250);
  return { live, end, got: [await text(), await at()], open: await open(), said: await said() };
};
const same = (r, m) => ok(r.end === 'Keyboard macro defined' && !r.open && JSON.stringify(r.got) === JSON.stringify(r.live), `${m} (${JSON.stringify(r)})`);
const T = 'a foo b\nc foo d\ne Foo f\ng foo bar h\n';

same(await macro(T, 'C-s f o o RET !'), 'a search and RET, then text');
same(await macro(T, 'C-s f o o C-s C-s RET !'), 'going on to later matches');
same(await macro(T, 'C-s f o o C-f C-f !'), 'a key that ends the search and moves is done once');
same(await macro(T, 'C-s f o o C-s DEL RET !'), 'DEL takes a step back');
same(await macro(T, 'C-s f o o C-w C-w RET !'), 'C-w');
same(await macro(T, 'C-s F o o M-c RET !'), 'M-c');
same(await macro(T, 'C-s M-s w f o o RET !'), 'M-s w');
same(await macro('ab xy\nab xy\n', 'C-s b SPC x RET !'), 'a space');
same(await macro(T, 'C-s f o o RET C-r a RET !'), 'two searches, one backward');
same(await macro(T, 's SPC f o o SPC s RET d', { inGod: true }), 'the same in god-mode');
same(await macro(T, 's SPC f o o SPC DEL RET d', { inGod: true }), 'and DEL in god-mode');
same(await macro(T, 's SPC f o o SPC 2 s f d', { inGod: true }), 'and a number, and f to end it');
same(await macro(T, async () => { await page.click('#btn-find'); await press('f o o'); await page.locator('#findbar').getByRole('button', { name: 'Next match' }).click(); await press('RET !'); }), 'the Find button and its arrows');
// what an on-screen keyboard and a paste put in
same(await macro(T, async () => { await press('C-s'); await page.evaluate(() => { document.execCommand('insertText', false, 'foo'); }); await press('RET !'); }), 'a whole word at once');
// counts, and a search that finds nothing more stops it with what is done kept
ok((await macro(T, 'C-s f o o RET !', { times: '2' })).got[0] === 'a foo! b\nc foo! d\ne Foo f\ng foo bar h\n', 'C-u 2 runs it twice');
{ const r = await macro(T, 'C-s f o o RET !', { times: '0' }); ok(r.got[0] === 'a foo! b\nc foo! d\ne Foo! f\ng foo! bar h\n' && !r.open, `C-u 0 runs it until the search fails (${JSON.stringify(r)})`); }
{ const t = 'foo foo\nfoo foo foo\n'; const r = await macro(t, 'M-% f o o RET c a t RET y n y q'); same(r, 'query replace'); ok(r.live[0] === 'cat foo\ncat foo foo\n', 'with each answer'); }
same(await macro('foo foo\nfoo foo\n', 'M-% f o o RET c a t RET y C-n !'), 'a key that ends query replace is done once');
same(await macro('foo foo\nfoo foo\n', 'M-% f o o RET c a t RET y e C-a x RET n y'), 'e in a query replace');
same(await macro('foo foo\nfoo foo\n', 'C-s f o o M-% c a t RET !'), 'query replace from a search');
same(await macro('foo foo\nfoo foo\n', 'M-% f o o RET c a t RET y RET !'), 'RET ends it');
same(await macro('one, two\n', 'M-z , !'), 'zap to char');
same(await macro('* One\n', async () => { await press('C-e'); await god(true); await press('c .'); await god(false); await press('2 0 2 6 - 0 1 - 0 2 RET !'); }), 'a date');
// C-g and errors while a macro is defined (Emacs 30.1, conformance 0.1.266): C-g in the text drops it and the last macro stays; in a search, a query replace or after an error what was
// typed before is the last macro; at a question C-g is only the question's, and the definition goes on
const quit = async (keys, what, wantEnd, wantLast) => {
  await macro(T, 'Z'); await load(T); await god(true); await press('x SPC ('); await god(false); if (typeof keys === 'string') await press(keys); else await keys();
  await god(false); if (await open()) await press('C-g'); await god(true); await press('x SPC )'); const end = await said(); await press('x k v'); const last = await said();
  ok(end === wantEnd && last === `Last macro: ${wantLast}`, `C-g ${what} (${end}, ${last})`);
};
const NOT = 'Not defining kbd macro'; const DONE = 'Keyboard macro defined';
await quit('a b C-g', 'in the text', NOT, 'Z'); await quit('C-s f o o C-g', 'in a search', NOT, 'C-s f 2*o'); await quit('C-s f o z C-g', 'in a search that failed', NOT, 'C-s f o z');
await quit('M-x f o C-g', 'at a question', DONE, 'M-x f o C-g'); await quit('M-% f o o RET x RET y C-g', 'in a query replace', NOT, 'M-% f 2*o RET x');
await quit(async () => { await press('a'); await god(true); await press('x C-g'); }, 'after a prefix', NOT, 'a'); await quit(async () => { await press('C-s f o o'); await page.locator('#findbar').getByRole('button', { name: 'Cancel search' }).click(); }, 'from the button of a search', NOT, 'C-s f 2*o');
await quit('a C-b C-b C-b !', 'is not needed when a command fails', NOT, 'a C-b');

// the macro as text: what was typed in questions is there and can be changed
const mx = async (name) => { await god(false); await page.keyboard.press('Alt+x'); await page.keyboard.type(name); await page.keyboard.press('Enter'); await page.waitForTimeout(120); };
const edit = async (t, keys, change, start = t) => {
  await macro(t, keys); await mx('kmacro-edit-macro'); const was = await text(); const now = change(was);
  await page.evaluate((x) => { const e = document.getElementById('editor'); e.value = x; e.dispatchEvent(new Event('input')); e.focus(); }, now); await mx('edmacro-finish-edit'); const s = await said();
  await load(start); await god(true); await press('x SPC e'); await page.waitForTimeout(300);
  return { was: was.split('\nMacro:\n\n')[1], changed: was !== now, s, got: await text(), open: await open(), said: await said() };
};
const check = (r, want, what) => ok(r.changed && r.got === want && !r.open, `${what} (${JSON.stringify(r)})`);
const L = (...k) => k.map((x) => `(${x.replace(/[*+?.^$|()[\]\\]/g, '\\$&')})([^\\n]*)\\n`).join('');
const swap = (a, b) => (t) => { const i = t.indexOf('\nMacro:\n\n') + 9; return t.slice(0, i) + t.slice(i).replace(new RegExp(`^${L(...a)}`, 'm'), `${b.join('\n')}\n`); };
check(await edit(T, 'C-s f o o RET !', swap(['f', '2*o'], ['b', 'a', 'r'])), 'a foo b\nc foo d\ne Foo f\ng foo bar! h\n', 'another text to search for');
check(await edit(T, 'C-s f o o RET !', swap(['RET'], ['C-s', 'C-f'])), 'a foo b\nc foo !d\ne Foo f\ng foo bar h\n', 'the search goes on and C-f ends it');
check(await edit(T, 'C-e !', swap(['C-e'], ['C-s', 'd', 'RET'])), 'a foo b\nc foo d!\ne Foo f\ng foo bar h\n', 'a search that was not there');
check(await edit('foo foo\nfoo foo\n', 'M-% f o o RET c a t RET y n q', swap(['c', 'a', 't'], ['d', 'o', 'g'])), 'dog foo\nfoo foo\n', 'another replacement');
check(await edit('foo foo\nfoo foo\n', 'M-% f o o RET c a t RET y n q', swap(['n'], ['y', 'C-n'])), 'cat cat\nfoo foo\nq', 'other answers, and a key that ends them');
check(await edit('one, two; x\n', 'M-z ,', swap([','], [';'])), ' x\n', 'another key for zap to char');
check(await edit(T, 'M-x e n d - o f - l i n e RET !', (t) => t.replace(/\nM-x[^]*RET[^\n]*\n/, '\nM-x\nz\na\np\n-\nt\no\n-\nc\nh\na\nr\nRET\nf\n')), '!oo b\nc foo d\ne Foo f\ng foo bar h\n', 'another command, which asks for a key');
check(await edit(T, 'C-s f o o RET !', (t) => `${t}C-x\nC-x\nC-s\nd\nC-x\nh\nZ\n`), 'Za foo! b\nc foo d\ne Foo f\ng foo bar h\n', 'C-x that ends a search');
await close(); process.exit(failed ? 1 : 0);
