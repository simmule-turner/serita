// Manuals a person adds to Info: from the device, plain, packed or in parts, and from a storage; kept after a reload, replaced only when asked, and taken out again.
import { gzipSync } from 'node:zlib';
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}manuals: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const top = () => page.locator('#layer .sheet').last();
const info = page.locator('#infopane .infoview');
// the manual and the node, from the header line
const HEADER = /^File: (.*?)\.info, Node: (.*?)(?:, (?:Next|Prev|Up): .*)?$/s;
const title = async () => (await info.locator('.itrail').innerText()).replace(HEADER, '($1) $2');
const msg = () => page.locator('#message').innerText();
const node = (name, links, text) => `\x1f\nFile: demo.info,  Node: ${name},  ${links}\n\n${text}\n`;
const demo = `Made by hand.\n\n${node('Top', 'Next: One,  Up: (dir)', 'Demo Manual\n***********\n\nHello.\n\n* Menu:\n\n* One::   The first.')}${node('One', 'Prev: Top,  Up: Top', '1 One\n=====\n\nBack to *note Top::.')}`;
const openInfo = async () => { await page.click('#btn-menu'); await page.locator('.sheet .item', { hasText: 'Info' }).click(); await info.waitFor(); };
const manuals = async () => { await info.getByRole('button', { name: 'More', exact: true }).click(); await top().getByRole('button', { name: 'Manuals' }).click(); };
const add = async (files) => {
  await manuals();
  await top().getByRole('button', { name: 'Add', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await top().getByRole('button', { name: /Device files/ }).click();
  await (await chooser).setFiles(files.map(([name, text]) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) })));
  await page.waitForTimeout(300);
};
await openInfo();
await manuals();
ok(await top().getByRole('button', { name: 'Remove', exact: true }).isDisabled(), 'Remove is dimmed while there is nothing to remove');
await top().getByRole('button', { name: '‹ Info', exact: true }).click();
ok(await top().locator('h2').innerText() === 'Info', '‹ Info goes back');
await page.keyboard.press('Escape');
await page.waitForTimeout(60);

await add([['demo.info.gz', gzipSync(demo)]]);
ok(await title() === '(demo) Top' && /Added Demo Manual/.test(await msg()), `a packed Info file opens (${await title()}, ${await msg()})`);
ok(await info.locator('.itrail').innerText() === 'File: demo.info, Node: Top, Next: One', 'with its header');
await info.locator('.imenu .item', { hasText: 'One' }).click();
ok(await title() === '(demo) One' && await info.locator('.ititle').innerText() === '1 One', 'its menu works');
await page.reload();
await page.waitForSelector('.tab.current');
await openInfo();
await page.waitForTimeout(300);
ok(await title() === '(demo) One', `it is there after a reload, at the node it was left at (${await title()})`);
await info.locator('.ibody .ilink').click();
ok(await title() === '(demo) Top', 'a cross-reference is followed');

await add([['demo.info', demo.replace('Hello.', 'Changed.')]]);
ok(await top().locator('h2').innerText() === 'Replace the manual?', 'one of the same name is replaced only when asked');
await top().getByRole('button', { name: 'Dismiss', exact: true }).click();
await page.waitForTimeout(100);
ok((await info.locator('.ibody').innerText()).includes('Hello.'), 'the x keeps the old one');

await add([['notes.org', '#+TITLE: My Notes\n* First\ntext\n* First\nmore\n']]);
ok(await title() === '(notes) Top' && await info.locator('.imenu .item').count() === 2, 'an Org file is a manual too');
await add([['big.info', 'x\n\x1f\nIndirect:\nbig.info-1: 3\n\x1f\nTag Table:\n(Indirect)\n\x1f\nEnd Tag Table\n']]);
ok(/choose these with it: big.info-1/.test(await msg()), 'a part that is missing is named');
await add([['a.txt', 'hello']]);
ok(/not an Info or Org file/.test(await msg()), 'another file is refused');

await manuals();
ok((await top().locator('.item').allInnerTexts()).slice(-2).map((t) => t.replace(/\s+/g, ' ')).join('|') === 'Demo Manual demo · added|My Notes notes · added', 'the added manuals are listed after those of Serita');
await top().getByRole('button', { name: 'Remove', exact: true }).click();
await top().locator('.item', { hasText: 'My Notes' }).click();
await top().getByRole('button', { name: 'Remove', exact: true }).click();
await page.waitForTimeout(150);
ok(await top().locator('.item').count() === 6 && await title() !== '(notes) Top', 'Remove takes one out, and Info leaves it');
await page.keyboard.press('Escape');
ok(errors.length === 0, `no page errors ${errors.join(' ')}`);
await close();
process.exit(failed ? 1 : 0);
