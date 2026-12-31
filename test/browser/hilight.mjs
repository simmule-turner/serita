// The toggles of a search (M-s SPC, ', i), what goes on from it (M-s o, M-s h), Hi Lock in both views, and C-c a /, ? and C, in headless Chrome.
// The cursor after each search is Emacs 30.1's (conformance 0.1.261, test/fixtures/search-toggles.json).
import { readFileSync } from 'node:fs';
import { godKeys, start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}hilight: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
page.setDefaultTimeout(6000);
page.on('pageerror', (e) => ok(false, `no page error: ${e.message}`));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text' })); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const NAMES = { SPC: 'Space', RET: 'Enter', DEL: 'Backspace' };
const keys = async (seq) => { for (const k of seq.split(' ')) { const m = /^((?:[CM]-)*)(.+)$/.exec(k); const mods = m[1].replace(/C-/g, 'Control+').replace(/M-/g, 'Alt+'); if (mods || NAMES[m[2]]) await page.keyboard.press(mods + (NAMES[m[2]] ?? m[2])); else await page.keyboard.type(m[2]); await page.waitForTimeout(25); } };
const load = async (text, line = 1, col = 0) => {
  if (await page.locator('#findbar .field > :is(input, textarea)').count()) { await page.keyboard.press('Control+g'); await page.waitForTimeout(30); if (await page.locator('#findbar .field > :is(input, textarea)').count()) await page.keyboard.press('Control+g'); }
  await page.fill('#editor', text);
  await page.evaluate(([l, c]) => { const e = document.getElementById('editor'); const at = e.value.split('\n').slice(0, l - 1).join('\n').length + (l > 1 ? 1 : 0) + c; e.focus(); e.setSelectionRange(at, at); }, [line, col]);
};
const at = () => page.evaluate(() => { const e = document.getElementById('editor'); const b = e.value.slice(0, e.selectionStart).split('\n'); return `${b.length}:${b.at(-1).length}`; });
const text = () => page.inputValue('#editor');
const lit = (root = '#hl') => page.locator(`${root} .hi`).evaluateAll((l) => l.map((e) => `${e.textContent}/${e.className.replace('hi ', '')}`));
const scratch = async () => { await page.locator('.tab', { hasText: 'scratch' }).locator('.title').click(); };

for (const c of JSON.parse(readFileSync('test/fixtures/search-toggles.json', 'utf8'))) {
  if (/M-s (o|h r)|M-s i$|M-s h/.test(c.keys)) continue; // these go on in another place: below
  await load(c.input, c.line, c.col);
  await keys(c.keys);
  if (await page.locator('#findbar .field > :is(input, textarea)').count()) await keys('C-g');
  if (/C-g$/.test(c.keys) || !/RET$/.test(c.keys)) continue;
  ok((await at()) === `${c.emacs.line}:${c.emacs.col}`, `${c.id} ${c.keys} from ${c.line}:${c.col} (${await at()}, Emacs ${c.emacs.line}:${c.emacs.col})`);
}
const DOC = 'foo bar\nfoo   bar Café\n* Foo\ncafe foo\n';
await load(DOC); await keys('C-s f o o SPC b a r C-s RET'); ok((await at()) === '2:9', `a space matches a run of spaces (${await at()})`);
await load(DOC); await keys('C-s M-s SPC f o o SPC b a r C-s RET'); ok((await at()) === '1:7', `M-s SPC: only as typed (${await at()})`);
await load(DOC); await keys("C-s M-s ' c a f e RET"); ok((await at()) === '2:14', `M-s ' finds the accented word (${await at()})`);
await load('* A\nhid foo\n* B\nfoo\n');
await keys('Tab'.replace('Tab', 'C-a')); await page.keyboard.press('Tab');
await keys('C-s M-s i f o o RET'); ok((await text()).startsWith('* A...\n* B'), `M-s i leaves the folded text shut (${JSON.stringify(await text())})`);

// M-s o and M-s h
await load(DOC); await keys('C-s f o o M-s o'); await page.waitForTimeout(150);
ok((await text()).startsWith('4 matches in 4 lines for "foo" in buffer: *scratch*') || (await text()).startsWith('4 matches for "foo" in buffer: *scratch*'), `M-s o lists the matches (${(await text()).split('\n')[0]})`);
await page.locator('#editor').focus(); await keys('n n RET'); await page.waitForTimeout(100); ok((await at()) === '2:0', `RET goes to the line (${await at()})`);
await load(DOC); await keys('C-s f o o M-s h r'); await page.waitForTimeout(80); await keys('RET'); await page.waitForTimeout(80);
ok((await lit()).join() === 'foo/hi-yellow,foo/hi-yellow,Foo/hi-yellow,foo/hi-yellow', `M-s h r keeps the matches lit (${await lit()})`);
await page.keyboard.type(' foo'); await page.waitForTimeout(60); ok((await lit()).length === 5, 'and what is typed later too');
await keys('M-s h r'); await page.waitForTimeout(60); await page.keyboard.type('bar'); await keys('RET RET'); await page.waitForTimeout(80); ok((await lit()).filter((x) => x === 'bar/hi-pink').length === 2, `the next pattern gets the next color (${await lit()})`);
await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name: 'Document', exact: true }).click(); await page.waitForTimeout(100);
ok((await lit('#outline')).filter((x) => /^foo\/hi-yellow$/i.test(x)).length === 5, `the Document view shows them (${await lit('#outline')})`);
await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name: 'Emacs', exact: true }).click(); await page.waitForTimeout(100); await page.locator('#editor').focus();
await keys('M-s h u'); await page.waitForTimeout(60); await keys('RET'); await page.waitForTimeout(80); ok((await lit()).every((x) => !x.startsWith('bar')) && (await lit()).length === 5, `M-s h u takes the last one away (${await lit()})`);
await keys('M-s h u'); await page.waitForTimeout(60); await keys('RET'); await page.waitForTimeout(80); ok((await lit()).length === 0, 'and then the first');
await load('foo-bar foo\nfoo-bar\n', 1, 2); await keys('M-s h .'); await page.waitForTimeout(80); ok((await lit()).join() === 'foo-bar/hi-yellow,foo-bar/hi-yellow', `M-s h . takes the whole symbol (${await lit()})`);
await keys('M-s h u'); await page.waitForTimeout(60); await keys('RET');

// the agenda menu
const sheet = page.locator('.sheet').last();
const saveAs = async (name, t) => { await load(t); await page.click('#btn-files'); await sheet.getByRole('button', { name: 'Save as', exact: true }).click(); await sheet.getByLabel('File name').fill(name); await sheet.getByRole('button', { name: /^Save$/ }).click(); await page.waitForTimeout(400); };
await saveAs('a.org', '* TODO Call proj :FLAGGED:\nbody\n');
await page.click('#btn-files'); await sheet.getByRole('button', { name: 'New', exact: true }).click().catch(() => {}); await page.waitForTimeout(200);
await saveAs('b.org', '* Other\ntext proj\n');
await page.evaluate(() => localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'org-agenda-files': '("local:a.org" "local:b.org")' })));
await page.reload(); await page.waitForSelector('.tab.current'); await page.locator('#editor').focus();
const { ctrl, plain } = godKeys(page);
const agendaKey = async (k) => { await ctrl('c'); await page.keyboard.press(' '); await plain('a'); await page.keyboard.press(' '); await plain(k); };
const say = () => page.locator('#message').innerText();
await agendaKey('/'); await page.waitForTimeout(150); await page.keyboard.type('proj'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
ok((await say()) === 'Searched 2 buffers; 2 matches for "proj"', `C-c a / says what Emacs says (s01508) (${await say()})`);
ok((await text()) === '2 matches total for "proj":\n1 match in buffer: b.org\n      2:text proj\n1 match in buffer: a.org\n      1:* TODO Call proj :FLAGGED:\n', `and lists both files, the last one first (${JSON.stringify(await text())})`);
await page.locator('#editor').focus(); await page.evaluate(() => document.getElementById('editor').setSelectionRange(0, 0)); await page.keyboard.press('n'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
ok((await text()).startsWith('* Other') && (await at()) === '2:5', `n skips the titles and RET opens the file at the match (${await at()})`);
await agendaKey('?'); await page.waitForTimeout(500);
ok(/FLAGGED/.test(await sheet.innerText()) && /Call proj/.test(await sheet.innerText()) && !/Other/.test(await sheet.innerText()), 'C-c a ? lists the flagged entry');
await page.keyboard.press('q'); await page.waitForTimeout(200); await page.locator('#editor').focus();
await agendaKey('C'); await page.waitForTimeout(300);
ok(/Agenda commands/.test(await sheet.innerText()) && /org-agenda-custom-commands/.test(await sheet.locator('textarea').first().inputValue()), 'C-c a C opens the setting of the commands');
if (process.env.SHOT) { await page.screenshot({ path: `${process.env.SHOT}/setting.png` }); await page.reload(); await page.waitForSelector('.tab.current'); await page.click('#btn-agenda'); await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.SHOT}/menu.png` }); }
await close();
process.exit(failed ? 1 : 0);
