// Step-editing a macro, C-u C-x q, the register lists and the keys of the sparse tree, in the Text view of headless Chrome.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}macrosteps: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true' })));
await page.reload();
await page.waitForSelector('.tab.current');
const value = () => page.evaluate(() => document.getElementById('editor').value);
const msg = async () => (await page.locator('#message').textContent()).trim();
const at = () => page.evaluate(() => document.getElementById('editor').selectionStart);
const set = (t, n = 0, m = n) => page.evaluate(([x, a, b]) => { const e = document.getElementById('editor'); e.value = x; e.dispatchEvent(new Event('input')); e.focus(); e.setSelectionRange(a, b); }, [t, n, m]);
const wait = () => page.waitForTimeout(60);
const mx = async (name) => { await page.keyboard.press('Alt+x'); await page.keyboard.type(name); await page.keyboard.press('Enter'); await wait(); };
const press = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await wait(); } };

const endMacro = () => press('Escape', 'x', ')', 'Escape'); // C-x ) in god-mode
const define = async (typed) => { await mx('kmacro-start-macro'); await page.keyboard.type(typed); await press('Control+n', 'Control+a'); await endMacro(); };
await set('1\n2\n3\n4\n5\n');
await define('ab');
ok((await value()) === 'ab1\n2\n3\n4\n5\n', 'the macro is defined');
await mx('kmacro-step-edit-macro');
ok(/^a \(.*self-insert-command\)/.test(await page.locator('#findbar .prompt').textContent()), 'the question names the key and its command');
await press('i');
await page.keyboard.type('XY');
await press('Control+j');
ok((await value()) === 'ab1\nXY2\n3\n4\n5\n', 'keys put in run as they are typed');
await press('y', 'n', 'y', 'y');
ok((await value()) === 'ab1\nXYa2\n3\n4\n5\n', `the rest goes on key by key (${JSON.stringify(await value())})`);
await mx('call-last-kbd-macro');
ok((await value()) === 'ab1\nXYa2\nXYa3\n4\n5\n', 'the edited macro is the last one');
await mx('kmacro-step-edit-macro');
await press('R', 'Z');
await press('!');
ok((await value()) === 'ab1\nXYa2\nXYa3\nZYa4\n5\n', `R takes one key, and ! runs the rest (${JSON.stringify(await value())})`);
await mx('kmacro-step-edit-macro');
await press('q');
await mx('kmacro-view-macro');
ok(/: Z Y a C-n C-a$/.test(await msg()), `q changes nothing (${await msg()})`);

await set('1\n2\n');
await mx('kmacro-start-macro');
await page.keyboard.type('<');
await press('Escape', 'u', 'x', 'Space', 'q', 'Escape');
await page.keyboard.type('one');
await press('Control+Alt+c');
await page.keyboard.type('>');
await press('Control+n', 'Control+a');
await endMacro();
ok((await value()) === '<one>1\n2\n', `C-u C-x q lets you type while defining (${JSON.stringify(await value())})`);
await mx('call-last-kbd-macro');
await page.keyboard.type('two');
await press('Control+Alt+c');
ok((await value()) === '<one>1\n<two>2\n', `and something else in each run (${JSON.stringify(await value())})`);
await press('Control+Alt+c');
ok(/No recursive edit/.test(await msg()), 'C-M-c outside says there is nothing to end');

// registers
await set('one two\n', 0, 3);
await mx('copy-to-register'); await press('a');
await set('one two\n', 4, 7);
await mx('append-to-register'); await press('a');
await mx('view-register'); await press('a');
ok((await msg()) === 'Register a contains the text:\nonetwo', `view-register shows the text (${JSON.stringify(await msg())})`);
await mx('list-registers');
ok(/^Register a contains text starting with\n {4}onetwo\n$/.test(await value()), `list-registers opens a tab with all of them (${JSON.stringify(await value())})`);
ok(/\*Output\*/.test(await page.locator('.tab.current').textContent()), 'named *Output*');
await page.locator('.tab.current button[aria-label^="Close"]').click();

// the matches of a sparse tree
await set('* A\nred\n* B\nblue\n** C\nred too\n');
await mx('org-sparse-tree');
await wait();
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await press('Control+g');
await press('Escape', 'c', '/', 'r');
await page.keyboard.type('red');
await press('Enter');
await press('Alt+g', 'n');
ok((await at()) === (await value()).indexOf('red'), 'M-g n goes to the first match');
await press('Alt+g', 'n');
ok((await at()) === (await value()).lastIndexOf('red'), 'and to the next');
await press('Alt+g', 'n');
ok(/No more matches/.test(await msg()), 'after the last it says so');
await press('Alt+g', 'p');
ok((await at()) === (await value()).indexOf('red'), 'M-g p goes back');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
