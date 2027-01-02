// The text behind a sheet does not slip when a message of two lines gives way to a short one: whatever looks at the page between the two, before the frame is drawn, finds the line fitted.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
const page = await (await browser.newContext({ viewport: { width: 393, height: 791 }, hasTouch: true, isMobile: true })).newPage(); page.setDefaultTimeout(5000);
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text' })); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
await page.fill('#editor', `* ${'A heading with a long title that the message repeats '.repeat(2)}\n${'line\n'.repeat(200)}`);
await page.click('#btn-menu'); await page.waitForSelector('#layer .sheet');
const seen = await page.evaluate(async () => {
  const line = document.getElementById('message'); const view = document.getElementById('scroller'); const frame = () => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); });
  // two lines, as a long message leaves them
  const set = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent').set; set.call(line, 'A message that is longer than the line of this phone, and so stands in two lines of smaller text '); await frame();
  view.scrollTop = 1e6; await frame(); const before = view.scrollTop; const fitted = line.style.marginTop;
  // something looks at the page right after the app has changed the message
  Object.defineProperty(line, 'textContent', { configurable: true, get: () => line.innerText, set: (t) => { set.call(line, t); queueMicrotask(() => view.getBoundingClientRect()); } });
  line.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await null; await null; // a tap on the message takes it away
  const after = view.scrollTop; await frame();
  return { before, fitted, after, later: view.scrollTop, left: line.innerText };
});
const good = seen.before > 0 && parseFloat(seen.fitted) < 0 && seen.left === '' && seen.after === seen.before && seen.later === seen.before;
console.log(`${good ? 'ok    ' : 'FAIL  '}messageslip: the text behind a sheet stays when a long message goes (${JSON.stringify(seen)})`);
await browser.close(); await close();
process.exit(good ? 0 : 1);
