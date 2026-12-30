// Measures what one edit costs on a large file, in headless Chrome: node tools/perf-redraw.mjs [lines]
import { start } from '../test/browser/harness.mjs';

const lines = Number(process.argv[2] ?? 50000);
const { base, browser, close } = await start();
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const doc = Array.from({ length: lines }, (_, i) => (i % 10 === 0 ? `* TODO Heading ${i / 10} :tag:` : i % 10 === 5 ? '- [ ] an *item* with [[https://x.y][a link]]' : `Text line ${i} with some words and /emphasis/ in it.`)).join('\n') + '\n';
const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const edit = (at) => page.evaluate(async (at) => {
  const e = document.getElementById('editor');
  const t0 = performance.now();
  e.value = e.value.slice(0, at) + 'x' + e.value.slice(at);
  e.setSelectionRange(at + 1, at + 1);
  e.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: 'x' }));
  const sync = performance.now() - t0;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { sync, total: performance.now() - t0 };
}, at);
const run = async (name) => {
  const out = [];
  for (let i = 0; i < 5; i++) out.push(await edit(Math.floor(doc.length / 2) + i));
  const med = (k) => out.map((o) => o[k]).sort((a, b) => a - b)[2].toFixed(0);
  console.log(`${name}: handler ${med('sync')} ms, to next frame ${med('total')} ms (median of 5, ${lines} lines)`);
};
const t0 = Date.now();
await page.evaluate((d) => { const e = document.getElementById('editor'); e.value = d; e.dispatchEvent(new InputEvent('input', { bubbles: true })); }, doc);
await frames();
console.log(`load into Emacs view: ${Date.now() - t0} ms`);
await run('Emacs view');
await page.click('#btn-view'); await page.locator('.sheet').getByRole('button', { name: 'Outline', exact: true }).click();
await frames();
await page.evaluate(() => { const e = document.getElementById('editor'); e.hidden = false; });
await run('Document view (edit made through the editor)');
await close();
