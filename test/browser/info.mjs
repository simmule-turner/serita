// The Info reader: the Menu entry, the node screen, its moves (buttons and Emacs keys), search, index, history, bookmarks, and Help from the Commands list and a setting.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}info: ${m}`); if (!c) failed++; };
const context = await browser.newContext({ viewport: { width: 393, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const info = page.locator('#infopane .infoview');
// the manual and the node, from the header line
const HEADER = /^File: (.*?)\.info, Node: (.*?)(?:, (?:Next|Prev|Up): .*)?$/s;
const title = async () => (await info.locator('.itrail').innerText()).replace(HEADER, '($1) $2');
const top = () => page.locator('#layer .sheet').last();
const sheetTitle = () => top().locator('h2').first().innerText();

await page.click('#btn-menu');
ok((await page.locator('.sheet .item').allInnerTexts()).join('|').replace(/\s+/g, '') === 'Commands|Export|Import|Settings|InfoC-hi', 'the menu has Info after Settings');
await page.locator('.sheet .item', { hasText: 'Info' }).click();
await info.waitFor();
ok(await title() === '(serita) Top', 'Info opens at the Top node of the Guide');
ok(await info.locator('.imenu .item').count() > 20, 'the Top node has a menu of the Guide');
ok(await info.locator('.ifoot').getByRole('button', { name: 'Back', exact: true }).isDisabled(), 'Back is dimmed: there is nowhere to go back to yet');
ok(await info.locator('.imenu .item').evaluateAll((els) => els.every((e) => e.getBoundingClientRect().height <= 44.5)), 'each menu item is one line of at most 44px');
ok(await info.locator('.ifoot button').evaluateAll((els) => els.every((e) => Math.round(e.getBoundingClientRect().height) === 44)), 'the Info buttons are 44px, as in the agenda');
const arrow = () => page.locator('#back').evaluate((b) => { const was = b.hidden; b.hidden = false; const shows = getComputedStyle(b).display !== 'none'; b.hidden = was; return shows; });
ok(!(await arrow()), 'the arrow that goes back to a file is not over Info, which has a Back of its own');

await info.locator('.imenu .item', { has: page.locator('span:first-child', { hasText: /^\d*\s*Tables$/ }) }).first().click();
ok((await title()).includes('Tables'), 'a menu item goes to its node');
ok((await info.locator('.itrail').innerText()).includes('Up: Top'), 'the node shows Next, Prev and Up');
await info.getByRole('button', { name: /^Up:/ }).click();
ok(await title() === '(serita) Top', 'Up goes to the parent');
ok(await info.getByRole('button', { name: /^Next:/ }).count() === 0, 'Top has no Next');
await info.locator('.imenu .item', { hasText: /^\d*\s*Files/ }).first().click();
await info.getByRole('button', { name: /^Next:/ }).click();
ok((await title()).includes('Views'), 'Next goes to the next node at the same level');
await info.getByRole('button', { name: /^Prev:/ }).click();
ok((await title()).includes('Files'), 'Prev goes back');

// the header is a line of text in which only the names of nodes are links, and the buttons at the bottom make the same moves
ok(await info.locator('.itrail').innerText() === 'File: serita.info, Node: Files, Next: Views, Prev: The toolbar and the menu, Up: Top', `the header line (${await info.locator('.itrail').innerText()})`);
ok((await info.locator('.itrail .ilink').allInnerTexts()).join('|') === 'Views|The toolbar and the menu|Top', 'only the names are links');
ok((await info.locator('.ifoot button').allInnerTexts()).join('|') === 'Back|Prev|Up|Next|Index', 'the buttons at the bottom');
const foot = (n) => info.locator('.ifoot').getByRole('button', { name: n, exact: true });
await foot('Next').click(); ok(await title() === '(serita) Views', 'Next at the bottom');
ok((await page.locator('#modeline').innerText()).includes('(serita) Views'), 'the mode line names the node');
await foot('Back').click(); ok(await title() === '(serita) Files', 'Back at the bottom');
await foot('Up').click(); ok(await title() === '(serita) Top' && await foot('Up').isDisabled() && await foot('Next').isDisabled(), 'Up at the bottom; at the Top, Up and Next are dimmed');
await foot('Back').click();
const drag = async (dx) => { const b = await info.locator('.ibody').boundingBox(); await page.mouse.move(b.x + 200, b.y + 60); await page.mouse.down(); await page.mouse.move(b.x + 200 + dx, b.y + 62, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(60); };
await drag(-120); ok(await title() === '(serita) Views', 'a swipe left goes to the next node');
await drag(120); ok(await title() === '(serita) Files', 'a swipe right goes to the previous one');

// the header line is at the left in line with the text, and the menu at the right; the toolbar's Find searches the manual
ok(await info.evaluate((v) => { const [name, more] = v.querySelector('.abar').children; const start = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().left; }; return more.getAttribute('aria-label') === 'More' && more.getBoundingClientRect().left >= name.getBoundingClientRect().right && Math.abs(start(name) - start(v.querySelector('.ititle'))) <= 2; }), 'the header line is in line with the text, and the menu is at the right');
await page.click('#btn-find'); ok((await top().locator('h2').innerText()) === 'Search', "the toolbar's Find opens the search of Info"); await top().getByRole('button', { name: 'Close', exact: true }).click();

// the ⋯ sheet lists its rows in alphabetical order
await info.getByRole('button', { name: 'More' }).click();
ok((await top().locator('.item span:first-child').allInnerTexts()).join('|') === 'Bookmarks|Contents|History|Manuals|Menu|Search', 'the more sheet is in alphabetical order');
await top().getByRole('button', { name: 'Manuals' }).click();
ok((await top().locator('.item').allInnerTexts()).length === 5, 'Manuals lists the five manuals');
await top().locator('.item', { hasText: 'Serita Keys and Commands' }).click();
ok(await title() === '(keys) Top', 'a manual opens at its Top node');

// the index finds a command; search finds text and marks it
await foot('Index').click();
await top().locator('input').fill('org-table-align');
await top().locator('input').press('Enter');
ok(await title() === '(keys) Tables', 'the index goes to the node of a command');
await info.getByRole('button', { name: 'More' }).click(); await top().getByRole('button', { name: /^Search/ }).click();
await top().locator('input').fill('sunrise');
await top().locator('input').press('Enter');
ok(await title() === '(keys) Agenda and calendar' && await info.locator('mark').count() > 0, 'search goes to the next node that matches and marks the matches');

await info.getByRole('button', { name: 'More' }).click(); await top().getByRole('button', { name: /^Search/ }).click();
await top().locator('input').fill('sunrise');
await top().getByRole('button', { name: 'List' }).click();
ok((await top().locator('.item').allInnerTexts()).some((t) => t.includes('Agenda and calendar')), 'List shows the nodes that match, with their counts');
await top().locator('.item', { hasText: 'Agenda and calendar' }).click();
ok(await title() === '(keys) Agenda and calendar', 'a node in the list opens');

// history and bookmarks
await info.getByRole('button', { name: 'More' }).click();
await top().getByRole('button', { name: 'History' }).click();
ok((await top().locator('.item').first().innerText()).includes('Agenda and calendar'), 'History lists the latest node first');
await page.keyboard.press('Escape');
await info.getByRole('button', { name: 'More' }).click();
await top().getByRole('button', { name: 'Bookmarks' }).click();
await top().getByRole('button', { name: 'Add this node' }).click();
await info.getByRole('button', { name: 'More' }).click();
await top().getByRole('button', { name: 'Bookmarks' }).click();
ok((await top().locator('.item').allInnerTexts()).join().includes('Agenda and calendar'), 'a bookmark is kept');
await page.keyboard.press('Escape');

// the x of the tab closes Info
await page.getByRole('button', { name: 'Close *Info*' }).click();
await info.waitFor({ state: 'hidden' });
ok(true, 'the tab x closes Info');

// Emacs keys: the keys of Info move
await page.evaluate(() => localStorage.removeItem('serita.info.place.info'));
await page.reload(); await page.waitForSelector('.tab.current');
await page.click('#btn-menu');
ok((await page.locator('.sheet .item').allInnerTexts()).join('|').includes('C-h i'), 'the menu shows C-h i');
await page.keyboard.press('Escape');
await page.locator('#editor').click();
await page.keyboard.press('Control+h'); await page.keyboard.press('i');
await info.waitFor();
ok(await title() === '(serita) Top', 'C-h i opens Info');
await page.keyboard.press('3');
ok(!(await title()).includes('Top'), 'a digit goes to that menu item');
await page.keyboard.press('n');
const afterN = await title();
await page.keyboard.press('p');
ok(await title() !== afterN, 'n and p move among the nodes at one level');
await page.keyboard.press('u');
ok(await title() === '(serita) Top', 'u goes up');
await page.keyboard.press('l');
ok(await title() !== '(serita) Top', 'l goes back in the history');
await page.keyboard.press('t');
ok(await title() === '(serita) Top', 't goes to the Top node');
await page.keyboard.press('i');
await top().locator('input').fill('org-cycle');
await top().locator('input').press('Enter');
ok(await title() === '(keys) Folding and visibility', 'i asks for a topic and goes to its node');
await page.keyboard.press('q');
await info.waitFor({ state: 'hidden' });
ok(true, 'q leaves Info');

// Help from the Commands list: Help on, then a tap shows the entry in Info instead of running the command
await page.reload(); await page.waitForSelector('.tab.current');
await page.click('#btn-view'); await page.locator('.sheet .item', { hasText: 'Document' }).click();
await page.click('#btn-menu'); await page.locator('.sheet .item', { hasText: 'Commands' }).click();
await top().getByRole('button', { name: 'Help', exact: true }).click();
await top().getByPlaceholder('Search commands').fill('org-agenda-list');
await top().locator('.item', { hasText: 'org-agenda-list' }).first().click();
await info.waitFor();
ok(await title() === '(keys) Agenda and calendar', 'Help in the Commands list opens the entry of the command');
await page.getByRole('button', { name: 'Close *Help*' }).click();

// Help on a setting's sheet
await page.click('#btn-menu'); await page.locator('.sheet .item', { hasText: 'Settings' }).click();
ok((await top().locator('.list > .item .meta').count()) > 0 && (await top().locator('.list > .item > span:first-child').allInnerTexts()).slice(0, 5).join('|') === 'Appearance|Debug|Emacs|GitHub|WebDAV', 'Settings lists its sections in alphabetical order');
await top().locator('.item', { hasText: 'Emacs' }).first().click();
const labels = await top().locator('.item span:first-child').allInnerTexts();
ok(labels.length > 10, 'the Emacs settings list');
await top().locator('.item', { hasText: /Image width\s*Fit to screen/ }).click();
ok((await top().locator('.row button').allInnerTexts()).join('|') === '‹ Emacs|Reset|Help|Save', 'a setting sheet has [‹ Emacs][Reset][Help][Save]');
await top().getByRole('button', { name: 'Help', exact: true }).click();
await info.waitFor();
ok((await title()).startsWith('(variables)'), 'Help on a setting opens its entry in the Variables manual');
ok(/org-image-actual-width/.test(await info.locator('.ibody').innerText()), 'at the node that names its Emacs variable');
await page.keyboard.press('Escape');
ok(errors.length === 0, `no page errors ${errors.join(' ')}`);

// Info reopens where it was left, also after the page is reloaded
await page.evaluate(() => localStorage.setItem('serita.info.place.info', JSON.stringify({ file: 'serita', node: 'Tables' })));
await page.reload();
await page.waitForSelector('.tab.current');
await page.click('#btn-menu'); await page.locator('#layer .sheet').getByRole('button', { name: /^Info/ }).click();
await info.waitFor();
ok((await title()) === '(serita) Tables', 'Info opens at the node it was left at, after a reload');
// b, e, w and M-x
await page.evaluate(() => document.activeElement?.blur?.()); const at = () => info.locator('.ibody, .abody').first().evaluate((e) => ({ top: e.scrollTop, end: e.scrollTop + e.clientHeight >= e.scrollHeight - 2 }));
await page.keyboard.press('e'); ok((await at()).end, 'e goes to the end of the node'); await page.keyboard.press('b'); ok((await at()).top === 0, 'b goes to its start');
await page.keyboard.press('w'); ok((await page.locator('#message').innerText()) === '(serita) Tables', 'w copies the name of the node');
const node = await title(); await page.keyboard.press('Alt+x'); await page.waitForTimeout(150);
await page.keyboard.type('Info-next'); await page.waitForTimeout(100); await page.keyboard.press('Enter'); await page.waitForTimeout(150);
if (await page.locator('.sheet.palette').count()) { await page.locator('.sheet.palette .item', { hasText: 'Info-next' }).first().click(); await page.waitForTimeout(150); }
ok((await title()) !== node, `M-x runs a command of Info (${node} to ${await title()})`);
await close();
process.exit(failed ? 1 : 0);
