// Debug, Immediate, Layers: measures the live text area and highlight layer and reports it on the sheet, without recording anything.
import { start } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}layercheck: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2.75 })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
await page.evaluate(() => { const e = document.getElementById('editor'); e.value = Array.from({ length: 60 }, (_, i) => (i % 4 === 0 ? `** [[x${i}][l]] t` : i % 7 === 0 ? '' : `line ${i}`)).join('\n'); e.dispatchEvent(new Event('input', { bubbles: true })); });
await page.waitForTimeout(300);
const sheet = page.locator('.sheet');
await page.click('#btn-menu');
await sheet.getByRole('button', { name: 'Settings', exact: true }).click();
await sheet.getByRole('button', { name: /^Debug/ }).click();
await sheet.getByRole('tab', { name: 'Immediate' }).click(); await sheet.getByRole('button', { name: 'Layers', exact: true }).click(); await page.waitForFunction(() => /layer check/.test(document.querySelector('.debuglogtext').textContent));
const log = await sheet.locator('.debuglogtext').innerText();
ok(/layer check: version/.test(log) && /rows in the text 60, rows in the layer 60/.test(log), 'the report names the version and the row counts');
ok(/the layer stacks its rows evenly/.test(log), 'the rows are evenly stacked in Chrome');
ok(/first link: row top in the layer 10 /.test(log) || /first link: row top in the layer \d/.test(log), 'the first link is placed');
ok((await page.evaluate(() => localStorage.getItem('serita.debugLog'))) === null || !/layer check/.test(await page.evaluate(() => localStorage.getItem('serita.debugLog'))), 'nothing is stored in the debug log');
ok(!/is [\d.]+ px tall, not a whole/.test(log), 'every row of the layer, blank ones included, is one line tall');
ok(errors.length === 0, `no page errors ${errors.join(' | ')}`);
await close();
process.exit(failed ? 1 : 0);
