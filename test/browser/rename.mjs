// Rename or move in Files, and rename-file and copy-file from Commands: the sheet, its button, each question, the tab, Recent files and the agenda files list.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}rename: ${m}`); if (!c) failed++; };
const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
const page = await context.newPage(); page.setDefaultTimeout(8000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const seed = { 'notes/ideas.org': '* Ideas\nA garden plan.\n[[file:plants.org][Plants]]\n', 'notes/plants.org': '* Plants\n', 'notes/archive/old.org': '* Old\n' };
await page.evaluate(async (files) => {
  const { openIdbKv } = await import('/app/storage/kv-idb.js');
  const kv = await openIdbKv({ indexedDB, name: 'serita-local' });
  for (const [k, text] of Object.entries(files)) await kv.update(k, () => ({ write: { text, version: `v-${k}` }, result: undefined }));
  localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text', 'org-agenda-files': '("local:notes/ideas.org" "local:notes/plants.org")' }));
}, seed);
await page.reload(); await page.waitForSelector('.tab.current');
const disk = () => page.evaluate(async () => { const { openIdbKv } = await import('/app/storage/kv-idb.js'); const kv = await openIdbKv({ indexedDB, name: 'serita-local' }); const out = {}; for (const k of (await kv.keys()).sort()) out[k] = (await kv.get(k)).text; return out; });
const names = async () => Object.keys(await disk()).join(' ');
const sheet = () => page.locator('.sheet').last(); const pause = (ms = 300) => page.waitForTimeout(ms);
const btn = (t) => sheet().getByRole('button', { name: t, exact: true });
const item = (t) => sheet().locator('.item', { hasText: t }).first();
const files = async (row) => { await page.click('#btn-files'); await btn(row).click(); await pause(); };
const said = () => page.locator('#message').innerText(); const tab = () => page.locator('.tab.current .title').innerText();
const input = () => sheet().locator('input'); const last = () => sheet().locator('.row button').last();
const command = async (n) => { await page.click('#btn-menu'); await btn('Commands').click(); await page.keyboard.type(n); await page.keyboard.press('Enter'); await pause(); };
const agenda = () => page.evaluate(() => JSON.parse(localStorage.getItem('serita.settings'))['org-agenda-files']);

// a tab without a file
await page.click('#btn-files');
ok(await btn('Rename or move').isDisabled(), 'the row is dimmed in a tab without a file');
ok((await sheet().locator('.item').allInnerTexts()).slice(0, 7).join() === 'New,Open,Save,Save as,Rename or move,Save some buffers,Sample documents', 'and comes after Save as');
await btn('Dismiss').click(); await pause();
await command('rename-visited-file'); ok((await said()) === 'Buffer is not visiting a file', 'the command says why');

await files('Open'); await item('notes/').click(); await pause(); await item('ideas.org').click(); await pause(500);
await page.locator('#editor').evaluate((e) => { e.focus(); e.setSelectionRange(8, 8); }); await page.keyboard.type('New ');
await files('Rename or move');
ok((await sheet().innerText()).includes('From local:notes/ideas.org') && (await input().inputValue()) === 'ideas.org' && await btn('Rename').isDisabled(), 'the sheet starts with the name it has, and Rename is dimmed');
await input().fill('plants.org');
ok((await sheet().innerText()).includes('plants.org already exists (9 B).') && await last().isDisabled(), `a name that is taken is refused (${(await sheet().locator('p.tag').allInnerTexts()).join('|')})`);
await input().fill('../../../x.org'); ok(await last().isDisabled(), 'so is a path out of the storage');
await input().fill('garden.org'); await btn('Rename').click(); await pause(400);
ok(await sheet().locator('h2').innerText() === 'Agenda files' && (await sheet().innerText()).includes('Change the list to garden.org?'), 'an agenda file: the list is asked about');
await btn('Yes').click(); await pause(400);
ok(await agenda() === '("local:notes/garden.org" "local:notes/plants.org")', `and changed (${await agenda()})`);
ok((await tab()).startsWith('garden.org') && await page.evaluate(() => document.querySelector('#editor').value.startsWith('* Ideas\nNew A garden') && document.querySelector('#editor').selectionStart === 12), 'the tab has the new name, its unsaved edit and its cursor');
ok((await disk())['notes/garden.org'] === seed['notes/ideas.org'] && !(await names()).includes('ideas'), 'the file is renamed as it was saved');
await page.click('#btn-save'); await pause(400);
ok((await disk())['notes/garden.org'].includes('New A garden') && !(await names()).includes('ideas'), 'Save writes the new name and does not bring the old one back');
await page.click('#btn-files'); ok((await sheet().locator('.recent').innerText()).includes('notes/garden.org') && !(await sheet().locator('.recent').innerText()).includes('ideas'), 'Recent files has the new name'); await btn('Dismiss').click(); await pause();

// into another folder
await files('Rename or move'); await item('archive/').click(); await pause();
ok(await last().innerText() === 'Move', 'another folder: the button says Move');
await btn('Move').click(); await pause(400);
ok(await sheet().locator('h2').innerText() === 'Move' && (await sheet().innerText()).includes('1 link in it is relative to its folder and will stop working.'), 'a relative link is told about first');
await btn('No').click(); await pause(); ok((await said()) === 'Canceled' && (await names()).includes('notes/garden.org'), 'No leaves it');
await files('Rename or move'); await input().fill('archive'); ok(await last().innerText() === 'Move', 'the name of a folder means into it');
await btn('Move').click(); await pause(400); await btn('Yes').click(); await pause(400); await btn('No').click(); await pause();
ok(await names() === 'notes/archive/garden.org notes/archive/old.org notes/plants.org', `the file is moved (${await names()})`);
ok((await agenda()).includes('notes/garden.org'), 'No to the agenda question leaves the list');
await files('Rename or move'); await input().fill('2025/garden.org'); await btn('Move').click(); await pause(400);
ok((await sheet().innerText()).includes('Directory ‘notes/archive/2025/’ does not exist; create?'), 'a folder that is not there is asked about');
await btn('Yes').click(); await pause(400); await btn('Yes').click(); await pause(400);
ok((await names()).includes('notes/archive/2025/garden.org'), 'and made');
await files('Rename or move'); await btn('‹ Files').click(); await pause(); ok(await sheet().locator('h2').innerText() === 'Files', '‹ Files goes back'); await btn('Dismiss').click(); await pause();

// rename-file asks which file, and may replace one
await command('rename-file'); ok(await sheet().locator('h2').innerText() === 'Rename file', 'rename-file asks for the file');
await btn('Up').isVisible().catch(() => {}); await item('Up').click(); await pause(); await item('old.org').click(); await pause();
await item('Up').click(); await pause(); await input().fill('plants.org');
ok(await last().innerText() === 'Replace' && !(await last().isDisabled()), 'where a name that is taken can be replaced');
await btn('Replace').click(); await pause(400);
ok((await sheet().innerText()).includes('File plants.org already exists; rename to it anyway?'), 'after a question');
await btn('No').click(); await pause(); ok((await said()) === 'File already exists: plants.org' && (await disk())['notes/plants.org'] === '* Plants\n', 'No keeps both');
await command('copy-file'); await item('Up').click(); await pause(); await item('old.org').click(); await pause();
ok(await btn('Copy').isDisabled(), 'copy-file: a copy needs another name');
await input().fill('new.org'); await btn('Copy').click(); await pause(400);
ok((await disk())['notes/archive/new.org'] === '* Old\n' && (await names()).includes('notes/archive/old.org') && (await said()) === 'Copied old.org to local:notes/archive/new.org', `and leaves the original (${await said()})`);
await command('rename-file'); await item('Up').click(); await pause(); await item('new.org').click(); await pause(); await item('Up').click(); await pause(); await input().fill('plants.org'); await btn('Replace').click(); await pause(400); await btn('Yes').click(); await pause(400);
ok((await disk())['notes/plants.org'] === '* Old\n' && !(await names()).includes('new.org'), 'Yes replaces');
await command('rename-file'); await item('Up').click(); await pause(); await item('old.org').click(); await pause(); await input().fill('2025/garden.org'); await last().click(); await pause(400);
ok((await said()) === 'garden.org is open in a tab; close it first', 'but not a file that is open in a tab');
await files('Rename or move'); await input().fill('garden.el'); await btn('Rename').click(); await pause(500);
ok(/ELisp|Emacs-Lisp/i.test(await page.evaluate(() => [...document.querySelectorAll('[id*=mode]')].map((e) => e.textContent).join(' '))), 'a name ending in .el makes it Emacs Lisp');

await close(); process.exit(failed ? 1 : 0);
