// Speed keys and allowed property values in the Text view, against what Emacs 30.1 did (conformance 0.1.244), and an agenda setting from storage.
import { readFileSync } from 'node:fs';
import { start } from './harness.mjs';
const fx = JSON.parse(readFileSync(new URL('../fixtures/speedkeys-244.json', import.meta.url), 'utf8'));
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}speedkeys: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 1000, height: 800 } })).newPage();
page.setDefaultTimeout(8000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'view.emacsKeys': 'true', 'org-use-speed-commands': 't' })); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const load = async (text, at) => { await page.fill('#editor', text); await page.evaluate((p) => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(p, p); }, at); await page.waitForTimeout(60); };
const state = () => page.evaluate(() => { const e = document.getElementById('editor'); const p = e.selectionStart; return { value: e.value, line: e.value.slice(0, p).split('\n').length, message: document.getElementById('message').textContent }; });
const lineAt = (text, n) => text.split('\n').slice(0, n - 1).join('\n').length + (n > 1 ? 1 : 0);
const press = async (k) => { await page.keyboard.press(k); await page.waitForTimeout(150); };

// keys that ask nothing: the text and the line the cursor is on are what Emacs left
for (const k of ['n', 'p', 'f', 'b', 'u', 'U', 'D', 'r', 'l', 'R', 'L', 'i', '#', 'k', 't', '0', '1', '2', '3', 'F', 'B', 'E', 'O', 'm', 'z', 'G']) {
  await load(fx.text, lineAt(fx.text, fx.start));
  await press(k);
  const want = fx.keys[k], got = await state();
  const same = (t) => t.replace(/[ \t]+(:\S+:)$/gm, ' $1');
  ok(same(got.value) === same(want.text ?? fx.text) && got.line === want.line, `${k} does what it does in Emacs${got.line === want.line ? '' : ` (line ${got.line}, not ${want.line})`}`);
  if (want.error) ok(got.message === want.error, `${k} says ${want.error}${got.message === want.error ? '' : `, not ${got.message}`}`);
}
await load(fx.text, lineAt(fx.text, 3) + 4); await press('n');
ok((await state()).value.includes('** tnwo') || (await state()).value.includes('** nt'), 'inside the heading a letter is text');
await load(fx.text, lineAt(fx.text, 4)); await press('t');
ok((await state()).value.includes('\ntbody two'), 'at the start of a body line a letter is text');
await load(fx.text, lineAt(fx.text, 3)); await press('?');
ok((await page.locator('#mini, .sheet, #completions').allTextContents()).join(' ').includes('Next heading'), '? lists the speed keys');
await page.keyboard.press('Escape'); await page.waitForTimeout(150);

// S-right and S-left on a property line
const props = '* h\n:PROPERTIES:\n:C_ALL: a "x y" b\n:C: a\n:Q: own\n:END:\n';
await load(props, props.indexOf(':C: a') + 4); await press('Shift+ArrowRight');
ok((await state()).value.includes(':C:        x y\n'), 'S-right sets the next allowed value');
await press('Shift+ArrowLeft'); await press('Shift+ArrowLeft');
ok((await state()).value.includes(':C:        b\n'), 'S-left goes back, round the end');
await load(props, props.indexOf(':Q:')); await press('Shift+ArrowRight');
ok((await state()).message === 'Allowed values for this property have not been defined', 'a property with no allowed values says so');

await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('serita.settings')); c['org-use-speed-commands'] = 'nil'; localStorage.setItem('serita.settings', JSON.stringify(c)); });
await page.reload(); await page.waitForSelector('.tab.current');
await load(fx.text, lineAt(fx.text, 3)); await press('n');
ok((await state()).value.includes('\nn** two'), 'with the variable off the letter is text');
await close();
process.exitCode = failed ? 1 : 0;
