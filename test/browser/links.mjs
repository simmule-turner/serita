// Links, footnotes and emphasis from the keys, in headless Chrome. The text results are what Emacs gave (conformance cases ij-*, fb-*, fm-*, em-*).
import { start, godKeys } from './harness.mjs';

const { base, browser, close } = await start();
let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'ok    ' : 'FAIL  '}links: ${m}`); if (!c) failed++; };
const page = await (await browser.newContext({ viewport: { width: 393, height: 800 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/`);
await page.waitForSelector('.tab.current');
const sheet = page.locator('.sheet');
const btn = (n) => sheet.getByRole('button', { name: n, exact: true });
await page.click('#btn-menu'); await btn('Settings').click(); await btn(/\d+ settings/).click(); await btn('‹ Settings').click(); await btn('Dismiss').click();
const at = async (text, line, col = 0) => {
  await page.fill('#editor', text);
  await page.evaluate(([l, c]) => { const e = document.getElementById('editor'); const o = e.value.split('\n').slice(0, l - 1).reduce((n, s) => n + s.length + 1, 0) + c; e.focus(); e.setSelectionRange(o, o); }, [line, col]);
};
const select = (a, b) => page.evaluate(([x, y]) => { const e = document.getElementById('editor'); e.focus(); e.setSelectionRange(x, y); }, [a, b]);
const text = () => page.inputValue('#editor');
const { ctrl, meta, plain } = godKeys(page);
const chord = async (...keys) => { for (const k of keys) await ctrl(k); };
const cursor = () => page.evaluate(() => document.getElementById('editor').selectionStart);
const prompt = () => page.locator('#findbar .prompt').textContent();
const typeAnswer = async (s) => { await page.keyboard.type(s); await page.keyboard.press('Enter'); };

// C-c C-x C-f around the region (em-emphasize-b)
await at('one two three\n', 1); await select(4, 7);
await ctrl('c'); await ctrl('x'); await ctrl('f');
await sheet.getByRole('button', { name: /^\*/ }).first().click();
ok((await text()) === 'one *two* three\n', 'C-c C-x C-f * wraps the region');

// C-c C-x f on a new footnote (fm-new-key)
await at('* Alpha\nsome text\n', 2, 4);
await ctrl('c'); await ctrl('x'); await page.keyboard.press(' '); await plain('f');
ok((await text()) === '* Alpha\nsome[fn:1] text\n\n* Footnotes\n\n[fn:1] \n', 'C-c C-x f adds the reference and the definition');
ok((await cursor()) === (await text()).indexOf('[fn:1] \n') + 6, 'the cursor is in the definition');

// C-c C-l inserts a link (ij-http)
await at('one two three\n', 1);
await ctrl('c'); await ctrl('l');
ok((await prompt()).startsWith('Insert link'), 'C-c C-l asks for the link');
await page.keyboard.press('Escape');
// The prompt offers completions: * headings, # IDs, file: names; a tap fills the field and RET answers with the text
await at('* Alpha\n* Beta plan\n', 0);
await ctrl('c'); await ctrl('l');
await page.keyboard.type('*be');
ok((await page.locator('.choice').first().textContent()).startsWith('*Beta plan'), 'a * offers the headings of the buffer');
await page.locator('.choice').first().click();
ok((await page.locator('#findbar .field > :is(input, textarea)').inputValue()) === '*Beta plan' && (await prompt()).startsWith('Insert link'), 'a tap on a completion fills the field and keeps asking');
await page.keyboard.press('Control+g');
await at('one two three\n', 1);
await ctrl('c'); await ctrl('l');
await typeAnswer('http://x.y');
ok((await prompt()) === 'Description:', 'then for the description');
await typeAnswer('d');
ok((await text()) === 'done two three\n', 'the link is inserted, and shows its description');
await meta('x'); await page.keyboard.type('org-toggle-link-display'); await page.keyboard.press('Enter'); await page.waitForTimeout(80);
ok((await text()) === '[[http://x.y][d]]one two three\n', 'M-x org-toggle-link-display shows it in full');
await meta('x'); await page.keyboard.type('org-toggle-link-display'); await page.keyboard.press('Enter'); await page.waitForTimeout(80);

// C-c C-o follows a heading link, and C-x C-SPC comes back (o2-mark-ring)
await at('* Alpha\n[[*Beta]]\n* Beta\n', 2, 3);
await ctrl('c'); await ctrl('o');
ok((await cursor()) === '* Alpha\n*Beta\n'.length, 'C-c C-o goes to the heading');
await ctrl('c'); await plain('&');
ok((await cursor()) === '* Alpha\n'.length + 3, 'C-c & goes back to where the link was');

// C-c l (sl-nonfile)
await at('* Alpha\n', 1);
await ctrl('c'); await page.keyboard.press(' '); await plain('l');
ok((await page.locator('#message').textContent()) === 'No method for storing a link from this buffer', 'C-c l in a buffer without a file says so, as Emacs does');

// The Document view shows a link by its description and a tap follows it (en-*, lo-*)
await at('* Alpha\n[[*Beta][see Beta]] and *bold*\n* Beta\n', 1);
await page.click('#btn-view'); await btn('Document').click();
const link = page.locator('#outline .ol-link', { hasText: 'see Beta' });
ok((await link.count()) === 1 && (await page.locator('#outline b', { hasText: '*bold*' }).count()) === 1, 'the Document shows the description and the bold text');
await link.click();
await page.waitForTimeout(200);
ok((await page.locator('#outline .ol-head.flash[data-line="2"]').count()) === 1, 'a tap on the link brings the heading into view and marks it');
await page.click('#back');
await page.waitForTimeout(200);
ok((await page.locator('#outline').isVisible()) && !(await page.locator('#editor').isVisible()), 'Back after following a link stays in the Document view');

// A link to a file that is not open yet leaves Back behind: it shows, and a tap returns to the file the link was in
await page.click('#btn-view'); await btn('Emacs').click();
await at('* Home\n[[file:outline.org][Older Journals]]\n', 1);
await page.click('#btn-view'); await btn('Document').click();
const originTab = await page.locator('.tab.current').textContent();
await page.locator('#outline .ol-link', { hasText: 'Older Journals' }).click();
await page.waitForTimeout(500);
ok(!(await page.locator('#back').evaluate((e) => e.hidden)) && (await page.locator('.tab.current').textContent()).startsWith('outline.org'), 'a link to a file that was not open opens it and shows Back');
await page.click('#back');
await page.waitForTimeout(300);
ok((await page.locator('.tab.current').textContent()) === originTab, 'Back goes to the file the link was in');

// Back after a link lands on the line of the link, not on the last heading
await page.click('#btn-view'); await btn('Emacs').click();
await at(Array.from({ length: 80 }, (_, i) => (i === 30 ? '* Middle\n[[file:outline.org][Older Journals]]' : `* Heading ${i}\nsome text`)).join('\n') + '\n', 1);
await page.click('#btn-view'); await btn('Document').click();
await page.locator('#outline .ol-link', { hasText: 'Older Journals' }).scrollIntoViewIfNeeded();
await page.locator('#outline .ol-link', { hasText: 'Older Journals' }).click();
await page.waitForTimeout(400);
await page.click('#back');
await page.waitForTimeout(600);
ok(await page.locator('#outline .ol-link', { hasText: 'Older Journals' }).evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'Back shows the line the link was on');

// A link in a heading is not inside a button: a screen reader reaches the link and the text next to it, and a tap on the text still opens the heading's actions
await page.click('#btn-view'); await btn('Emacs').click();
await at('* Read [[https://orgmode.org/][the guide]] today\n', 1);
await page.click('#btn-view'); await btn('Document').click();
ok((await page.locator('#outline .ol-head button .ol-link').count()) === 0 && (await page.locator('#outline .ol-head .title .ol-link').count()) === 1, 'the link in a heading sits beside the text buttons, not inside a button');
ok((await page.locator('#outline .ol-head .title .tpart[role=button]').allTextContents()).join('|') === 'Read|today', 'the text on each side of the link is its own button');
await page.locator('#outline .ol-head .title .tpart[role=button]', { hasText: 'today' }).click();
ok((await page.locator('.sheet').count()) === 1, 'a tap on the text opens the heading actions');
await page.keyboard.press('Escape'); await page.locator('.sheet').getByRole('button', { name: /Close|×/ }).first().click().catch(() => {});

// A radio link in a text line and in a list item follows to its target in the Document view, and the target's own line is marked
await page.click('#btn-view'); await btn('Emacs').click();
await at('* A\n<<<rad>>>\n* B\n- use rad here\nuse rad too\n', 1);
await page.click('#btn-view'); await btn('Document').click();
ok((await page.locator('#outline .ol-link').count()) === 2, 'the Document shows both uses of the radio target as links');
await page.locator('#outline .ol-link').first().click();
await page.waitForTimeout(200);
ok((await page.locator('#outline .ol-line.flash[data-line="1"]').count()) === 1, 'a tap on a radio link marks the line of its target');

// A radio link over a line break: C-c C-o on its second part goes to the target
await page.click('#btn-view'); await btn('Emacs').click();
await at('* A\n<<<rad one>>>\n* B\nuse rad\none here\n', 5, 1);
ok((await page.locator('#hl .e-link').count()) >= 2, 'both parts of a radio link over a line break are drawn as a link');
await ctrl('c'); await ctrl('o');
await page.waitForTimeout(150);
ok(await page.evaluate(() => { const e = document.getElementById('editor'); return e.value.slice(0, e.selectionStart).split('\n').length === 2; }), 'C-c C-o on the second part goes to the radio target');

// The Document view shows a radio link over a line break as links on both lines
await page.click('#btn-view'); await btn('Document').click();
ok((await page.locator('#outline .ol-link').count()) === 2, 'the Document draws both parts of a radio link over a line break as links');
await page.locator('#outline .ol-link').nth(1).click();
await page.waitForTimeout(200);
ok((await page.locator('#outline .ol-line.flash[data-line="1"]').count()) === 1, 'a tap on the second part goes to the target');

ok(errors.length === 0, `no page errors ${errors.join('; ')}`);
await close();
process.exit(failed ? 1 : 0);
