// Keys during an incremental search in the Emacs view: the ones that belong to it (Emacs manual, Isearch Yank and Special Input), and the others, which end it and do what they always do.
import { start } from './harness.mjs';
const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}searchkeys: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 1000, height: 800 } })).newPage();
page.setDefaultTimeout(6000);
page.on('pageerror', (e) => ok(false, `page error ${e.message}`));
await page.addInitScript(() => { if (!localStorage.getItem('serita.settings')) localStorage.setItem('serita.settings', JSON.stringify({ 'view.mode': 'text' })); });
await page.goto(`${base}/`); await page.waitForSelector('.tab.current');
const DOC = '* One\nalpha Beta-gamma here\nsecond line\nbeta again\n';
const field = page.locator('#findbar .field > :is(input, textarea)');
const run = async (...keys) => {
  if (await field.count()) await page.keyboard.press('Escape');
  await page.fill('#editor', DOC); await page.evaluate(() => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(0, 0); });
  for (const k of keys) { if (k.startsWith('"')) await page.keyboard.type(k.slice(1)); else await page.keyboard.press(k); await page.waitForTimeout(30); }
  await page.waitForTimeout(60);
  return page.evaluate(() => { const e = document.getElementById('editor'); const before = e.value.slice(0, e.selectionStart).split('\n'); const f = document.querySelector('#findbar .field > :is(input, textarea)'); return { text: e.value, at: `${before.length}:${before.at(-1).length}`, empty: e.selectionStart === e.selectionEnd, query: document.getElementById('findbar').hidden ? null : f?.value, prompt: document.querySelector('#findbar .prompt')?.textContent, message: document.getElementById('message').textContent, focus: document.activeElement.id }; });
};
const S = ['Control+s', '"alpha'];
const ends = async (keys, at, what) => { const r = await run(...S, ...keys); ok(r.query === null && r.at === at && r.empty && r.text === DOC && r.focus === 'editor', `${keys.join(' ')} ends the search and ${what} (${r.at}, ${r.query})`); };
await ends(['Enter'], '2:5', 'stays after the match');
await ends(['Control+n'], '3:5', 'goes down'); await ends(['ArrowDown'], '3:5', 'goes down'); await ends(['ArrowUp'], '1:5', 'goes up');
await ends(['Control+a'], '2:0', 'goes to the start of the line'); await ends(['Home'], '2:0', 'goes to the start of the line'); await ends(['Control+e'], '2:21', 'goes to the end of the line');
await ends(['ArrowLeft'], '2:4', 'goes back'); await ends(['Control+f'], '2:6', 'goes forward'); await ends(['Alt+f'], '2:10', 'goes a word on'); await ends(['Control+u', 'Control+f'], '2:9', 'takes the C-u with it');
let r = await run(...S, 'Control+k'); ok(r.text === '* One\nalpha\nsecond line\nbeta again\n', `C-k kills the rest of the line of the text (${JSON.stringify(r.text)})`);
r = await run(...S, 'Control+n', '"Z'); ok(r.text.includes('seconZd') || r.text.includes('seconZ'), 'typing goes on in the text');
r = await run(...S, 'Control+n', 'Control+Space'); ok(r.message === 'Mark set', 'C-SPC after it sets the mark');
r = await run(...S, 'Alt+x'); ok(r.prompt?.startsWith('M-x'), `M-x ends the search and asks for a command (${r.prompt})`); await page.keyboard.press('Escape');
r = await run(...S, 'Enter'); ok(r.message === 'Mark saved where search started', `the mark is where the search started (${r.message})`);
// The search's own keys
const stays = async (keys, query, what) => { const x = await run(...S, ...keys); ok(x.query === query, `${keys.join(' ')} ${what} (${JSON.stringify(x.query)})`); return x; };
await stays(['Control+w'], 'alpha beta', 'adds the next word, in lowercase'); await stays(['Control+w', 'Backspace'], 'alpha', 'DEL takes the whole word back'); await stays(['Control+u', '2', 'Control+w'], 'alpha beta-gamma', 'takes a number');
await stays(['Control+Alt+y'], 'alpha ', 'adds one character'); await stays(['Alt+s', 'Control+e'], 'alpha beta-gamma here', 'adds the rest of the line'); await stays(['Control+Alt+w'], 'alpha beta-gamma', 'adds the next symbol'); await stays(['Control+j', '"x'], 'alpha␊x', 'puts a line break in');
r = await run('Control+s', '"beta', 'Alt+c'); ok(r.message === 'Case counts', `M-c makes case count (${r.message})`);
r = await run('Control+s', '"beta', 'Alt+c', 'Enter'); ok(r.at === '2:10', `M-c alone stays on the match shown, as in Emacs (conformance sk-72, s02796) (${r.at})`);
r = await run('Control+s', '"beta', 'Alt+c', 'Control+s', 'Enter'); ok(r.at === '4:4', `and the next C-s finds beta, not Beta (${r.at})`);
r = await run('Control+s', '"alp', 'Alt+r'); ok(/Regexp I-search/.test(r.prompt), 'M-r switches to a regexp');
r = await run('Control+s', '"beta', 'Alt+%'); ok(/^Query replace beta with:/.test(r.prompt), `M-% replaces what was searched for (${r.prompt})`); await page.keyboard.press('Escape');
await run(...S, 'Enter'); r = await run('Control+s', 'Alt+p'); ok(r.query === 'alpha', 'M-p brings an earlier search back');
r = await run('Control+s', '"beta', 'Alt+s', '"_', 'Control+s', 'Enter'); ok(r.at === '4:4', `M-s _ finds whole symbols (${r.at})`);
r = await run('Control+s', '"beta', 'Alt+s', '"w'); ok(/^Word I-search/.test(r.prompt), `M-s w finds whole words (${r.prompt})`);
r = await run('Control+s', 'Enter', '"second', 'Enter'); ok(r.query === null && r.at === '3:6' && r.text === DOC, `C-s RET searches once (${r.at})`);
r = await run('Control+s', 'Enter', '"nowhere', 'Enter'); ok(r.query === null && r.at === '1:0' && /^Failing search: nowhere/.test(r.message), `and says when it fails (${r.message})`);
await run(...S, 'Enter'); await run('Control+s', '"beta', 'Enter'); r = await run('Control+s', 'Alt+p', 'Alt+p', 'Enter', 'Enter'); ok(r.at === '2:5' && r.query === null, `M-p twice, RET: the search before the last (${r.at})`);
r = await run('Control+s', '"alp', 'Control+Alt+i'); ok(r.query === 'alpha', `C-M-i completes from the earlier searches (${r.query})`);
await close();
process.exitCode = failed ? 1 : 0;
