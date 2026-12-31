// The last column of the Emacs view, as on a text terminal: a \ right after the last character of a screen line that goes on in the next one, and a $ where a line is
// cut at the edge of the window (at its left edge too, once the text is scrolled sideways). Only the lines on the screen are looked at.

/**
 * `wraps()` says whether lines wrap at any character ('chars'), at words ('words', where only a word that is too long for a line has the mark) or not at all ('off'); `cursor()` gives the row and column of
 * the cursor in the shown text. `rows` is the drawn copy of the text (#hl), one element for each line.
 */
export function createLineMarks({ h, rows, scroller, layer, wraps, cursor }) {
  let asked = 0;
  /** The boxes of a drawn line's own text, one or more for each screen line; what is drawn after the text (a clock's total) is not text. */
  const boxes = (el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const extra = el.querySelector(':scope > .clock-total');
    if (extra) range.setEndBefore(extra);
    return [...range.getClientRects()].filter((r) => r.width > 0);
  };
  /** For each line of the screen of a drawn line, whether it ends in a space, where Emacs shows no mark. */
  const breaksAtSpace = (el) => {
    const out = [];
    const range = document.createRange();
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let top = null;
    let last = '';
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      if (node.parentElement.closest('.clock-total')) continue;
      for (let i = 0; i < node.data.length; i++) {
        range.setStart(node, i); range.setEnd(node, i + 1);
        const r = range.getClientRects()[0];
        if (!r) continue;
        const mid = r.top + r.height / 2;
        if (top !== null && mid > top + r.height / 2) out.push(/\s/.test(last));
        if (top === null || mid > top + r.height / 2) top = mid;
        last = node.data[i];
      }
    }
    return out;
  };
  const paint = () => {
    asked = 0;
    layer.replaceChildren();
    const how = wraps();
    const all = rows.children;
    if (how === null || all.length === 0) return;
    const at = layer.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    const right = view.left + scroller.clientWidth;
    const bottom = view.top + scroller.clientHeight;
    let low = 0; // the first line that reaches into the window
    for (let high = all.length; low < high;) { const mid = (low + high) >> 1; if (all[mid].getBoundingClientRect().bottom <= view.top) low = mid + 1; else high = mid; }
    const out = [];
    const put = (text, left, box, cls) => { const m = h('span', { class: cls }, text); m.style.left = `${left - at.left}px`; m.style.top = `${box.top + box.height / 2 - at.top}px`; out.push(m); };
    const probe = h('span', {}, '0000000000');
    layer.append(probe);
    const cell = probe.getBoundingClientRect().width / 10;
    const here = how === 'off' ? cursor() : null;
    for (let i = low; i < all.length; i++) {
      const line = all[i].getBoundingClientRect();
      if (line.top >= bottom) break;
      if (how !== 'off') {
        const whole = how === 'words' ? breaksAtSpace(all[i]) : [];
        const ends = [];
        for (const r of boxes(all[i])) { const last = ends.at(-1); if (last && r.top + r.height / 2 < last.bottom) { last.right = Math.max(last.right, r.right); last.bottom = Math.max(last.bottom, r.bottom); } else ends.push({ top: r.top, bottom: r.bottom, height: r.height, right: r.right }); }
        for (const [k, e] of ends.slice(0, -1).entries()) if (!whole[k] && e.bottom > view.top && e.top < bottom) put('\\', e.right, e, 'on');
        continue;
      }
      const text = boxes(all[i]);
      if (!text.length) continue;
      const start = Math.min(...text.map((r) => r.left));
      const end = Math.max(...text.map((r) => r.right));
      const caret = here?.row === i ? start + here.col * cell : null;
      const box = { top: line.top, height: line.height };
      if (end > right + 1) {
        // the last whole column of the window, so that no half letter stands before the mark; the cursor's own column stays in view
        const left = start + (Math.floor((right - start) / cell + 0.01) - 1) * cell;
        if (caret === null || caret < left - 1 || caret > right) { put('$', left, box, 'cut'); out.at(-1).style.width = `${right - left}px`; }
      }
      if (start < view.left - 1) { // also where all of the line is out of sight
        const next = start + Math.ceil((view.left - start) / cell - 0.01) * cell + cell;
        if (caret === null || caret < view.left - 1 || caret > next) { put('$', view.left, box, 'cut'); out.at(-1).style.width = `${next - view.left}px`; out.at(-1).style.textAlign = 'right'; }
      }
    }
    layer.replaceChildren(...out);
  };
  /** Paints before the next frame, once however often it is asked for. */
  const refresh = () => { if (asked === 0) asked = requestAnimationFrame(paint); };
  scroller.addEventListener('scroll', refresh, { passive: true });
  new ResizeObserver(refresh).observe(scroller);
  document.fonts?.addEventListener?.('loadingdone', refresh);
  return { refresh };
}
