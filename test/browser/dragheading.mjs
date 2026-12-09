// 0.17.39 in headless Chrome: dragging headings by their grip in the Outline view.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}dragheading: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
const TEXT = '* A\n** A1\n* B\nb text\n** B1\n*** B11\n* C\n';
const setText = async () => { if (!(await page.locator('#editor').isVisible())) { await page.click('#btn-view'); await btn('Text').click(); } await page.fill('#editor', TEXT); await page.click('#btn-view'); await btn('Outline').click(); await page.waitForSelector('.ol-head'); };
const text = async () => { await page.click('#btn-view'); await btn('Text').click(); const v = await page.inputValue('#editor'); await page.click('#btn-view'); await btn('Outline').click(); await page.waitForSelector('.ol-head'); return v; };
const row = (t) => page.locator('.ol-head', { has: page.locator('.title', { hasText: new RegExp(`^${t}$`) }) });
const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, top: b.y, bottom: b.y + b.height, left: b.x }; };
await setText();
ok(await page.locator('.ol-head .grip').count() === 6, 'every heading has a grip');

// the gap above A, sideways: the line snaps there and the tag names the result
const g = await center(row('B').locator('.grip'));
const a = await center(row('A'));
await page.mouse.move(g.x, g.y); await page.mouse.down();
await page.mouse.move(g.x, a.top + 3, { steps: 6 });
ok(await page.locator('.drop-line:not([hidden])').count() === 1, 'a blue line shows while dragging');
ok(/Top level/.test(await page.locator('.drop-tag').textContent()), 'above the first heading the tag says Top level');
await page.keyboard.press('Escape');
ok(await page.locator('.drop-line').count() === 0 && await page.locator('.drop-chip:visible').count() === 0, 'Escape cancels');
ok(await text() === TEXT, 'a canceled drag changes nothing');

// into a heading: between A and A1 only that level fits; the tag says Into A
await page.mouse.move(g.x, g.y); await page.mouse.down();
const a1 = await center(row('A1'));
await page.mouse.move(g.x, a1.top + 3, { steps: 6 });
ok(/Into A/.test(await page.locator('.drop-tag').textContent()), 'between a heading and its first child the tag says Into the heading');
await page.mouse.up();
ok(await text() === '* A\n** B\nb text\n*** B1\n**** B11\n** A1\n* C\n', 'the subtree is dropped as a child of A, two levels moving with it');

// after C, sideways deeper then shallower
await setText();
const c = await center(row('C'));
const g2 = await center(row('A').locator('.grip'));
await page.mouse.move(g2.x, g2.y); await page.mouse.down();
await page.mouse.move(g2.x, c.bottom + 20, { steps: 8 });
await page.mouse.move(g2.x + 60, c.bottom + 20, { steps: 4 });
ok(/Into C/.test(await page.locator('.drop-tag').textContent()), 'moving right steps to the deeper level, Into C');
await page.mouse.up();
ok(await text() === '* B\nb text\n** B1\n*** B11\n* C\n** A\n*** A1\n', 'dropped after C as its child');

// heading only
await setText();
const g3 = await center(row('B').locator('.grip'));
const a3 = await center(row('A'));
await page.mouse.move(g3.x, g3.y); await page.mouse.down();
await page.mouse.move(g3.x, a3.top + 3, { steps: 6 });
await page.locator('.drop-mode button', { hasText: 'Heading only' }).dispatchEvent('pointerdown');
await page.mouse.up();
ok(await text() === '* B\nb text\n* A\n** A1\n** B1\n*** B11\n* C\n', 'Heading only leaves the children where they were');

// released over the top bar: canceled
await setText();
const g4 = await center(row('B').locator('.grip'));
await page.mouse.move(g4.x, g4.y); await page.mouse.down();
await page.mouse.move(g4.x, 20, { steps: 8 });
ok(/Release to cancel/.test(await page.locator('.drop-tag').textContent()), 'over the top bar the tag says Release to cancel');
await page.mouse.up();
ok(await text() === TEXT, 'letting go over the top bar changes nothing');

// the actions sheet no longer lists Level and place
await row('A').locator('.title').click();
ok(!(await sheet.textContent()).includes('Level and place') && !(await sheet.textContent()).includes('Promote'), 'the heading actions have no Level and place group');
ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
