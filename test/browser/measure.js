// What of the sheet on top differs in size or distance from every other sheet, as lines of text. It runs in the page: in the browser tests (harness.mjs) and in Safari on a simulated iPhone (tools/ios).
export const measureSheet = () => {
  const s = [...document.querySelectorAll('#layer .sheet')].pop();
  if (!s) return [];
  const out = new Set();
  const box = (e) => e.getBoundingClientRect();
  const seen = (q) => [...s.querySelectorAll(q)].filter((e) => e.offsetParent !== null);
  const name = (e) => (e.textContent || e.getAttribute('aria-label') || e.placeholder || e.className).trim().slice(0, 24);
  const want = (e, what, is, should) => { if (Math.abs(is - should) > 0.6) out.add(`${name(e)}: ${what} is ${Math.round(is * 10) / 10}, elsewhere ${should}`); };
  const radius = (e) => parseFloat(getComputedStyle(e).borderTopLeftRadius);
  const me = box(s);
  for (const e of seen('h2')) { want(e, 'the left edge of the title', box(e).left - me.left, 20); want(e, 'the size of the title', parseFloat(getComputedStyle(e).fontSize), 20); }
  for (const e of seen('.row > button, .abar > button')) { want(e, 'the height of the button', box(e).height, 44); want(e, 'the corner', radius(e), 8); }
  for (const e of seen('.stepper button, .seg button, .tabs2 button, .timerow > button')) { want(e, 'the height of the small button', box(e).height, 36); want(e, 'the corner', radius(e), 8); }
  for (const row of seen('.row, .abar, .seg, .tabs2')) { // next to one another: 8 pixels
    for (const k of row.querySelectorAll(':scope > button:has(+ button)')) {
      const [l, r] = [box(k), box(k.nextElementSibling)];
      if (l.width && r.width && Math.abs(r.top - l.top) < 2) want(row, 'the distance between buttons', r.left - l.right, 8);
    }
  }
  for (const e of seen('input:not([type=checkbox], [type=radio], [type=color], [type=range], [type=file]), textarea:not([readonly]), select')) want(e, 'the corner', radius(e), 8);
  for (const e of seen('.list > .item, .list > * > .item')) want(e, 'the room before the text of a row', parseFloat(getComputedStyle(e).paddingLeft), 14);
  for (const e of seen('.aday, .agrid, .aempty, .crow')) want(e, 'the left edge of the list', box(e).left + parseFloat(getComputedStyle(e).paddingLeft) - me.left, 20);
  const all = seen('button:not(.item, .cal *, .pcal *, .dots)').filter((e) => !e.disabled || e.textContent).map((e) => [e, box(e)]); // no button lies on another
  all.forEach(([e, b], i) => { for (const [f, c] of all.slice(i + 1)) if (!e.contains(f) && !f.contains(e) && Math.min(b.right, c.right) - Math.max(b.left, c.left) > 1 && Math.min(b.bottom, c.bottom) - Math.max(b.top, c.top) > 1 && e.closest('.body, .abody') === f.closest('.body, .abody')) out.add(`${name(e)}: lies on ${name(f)}`); });
  for (const e of seen('.sign')) if (/[☐☑]/.test(e.textContent)) out.add(`${name(e.parentElement)}: a check box of its own kind`);
  return [...out];
};
