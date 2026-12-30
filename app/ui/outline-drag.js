// Dragging a heading by its grip in the Document view. A blue line snaps between headings; moving sideways steps through the levels
// that fit there (rightward is deeper) and a tag names the result. Letting go outside the outline or pressing Escape cancels.
// The places and levels come from the core (dragheading.js); this file reads the screen and draws the line.

import { dropMeaning, fitLevels } from '../../core/dragheading.js';
import { h } from './dom.js';

const STEP = 28;     // pixels of sideways movement per level
const EDGE = 56;     // pixels from the top or bottom of the outline where it scrolls
const short = (s) => (s.length > 22 ? `${s.slice(0, 21)}…` : s || 'heading');

/** The words for a drop: into a heading, the same level as one, or the top level. */
export function meaningText(prev, level) {
  const m = dropMeaning(prev, level);
  return m.kind === 'top' ? 'Top level' : m.kind === 'into' ? `Into ${short(m.title)}` : `Same level as ${short(m.title)}`;
}

/**
 * @param {{ root: HTMLElement, heads: () => { line: number, level: number, title: string, end: number, bodyEnd: number, parent: object | null }[],
 *   endAt: () => number, drop: (d: { line: number, at: number, level: number, subtree: boolean }) => void }} o
 */
export function createOutlineDrag({ root, heads, endAt, drop }) {
  let st = null;
  const line = h('div', { class: 'drop-line', hidden: '' });
  const tag = h('span', { class: 'drop-tag' });
  const modeSub = h('button', { type: 'button' }, 'Subtree');
  const modeOne = h('button', { type: 'button' }, 'Heading only');
  const chip = h('div', { class: 'drop-chip', hidden: '' }, tag, h('span', { class: 'drop-mode' }, modeSub, modeOne));
  document.body.append(chip);

  const setMode = (subtree) => {
    if (!st) return;
    st.subtree = subtree;
    modeSub.classList.toggle('on', subtree);
    modeOne.classList.toggle('on', !subtree);
    build();
    place();
  };
  modeSub.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); setMode(true); });
  modeOne.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); setMode(false); });

  const top = (el) => el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop;

  /** The places between the headings that are on screen, without the dragged ones. */
  function build() {
    const all = heads();
    const src = all.find((x) => x.line === st.line);
    const rows = [...root.querySelectorAll('.ol-head')].map((el) => ({ el, head: all.find((x) => x.line === Number(el.dataset.line)) })).filter((r) => r.head);
    for (const r of rows) r.el.classList.toggle('drag-src', st.subtree ? r.head.line >= src.line && r.head.line < src.end : r.head.line === src.line);
    const kept = rows.filter((r) => !r.el.classList.contains('drag-src'));
    st.places = kept.map((r, i) => ({ y: top(r.el), at: r.head.line, prev: i ? kept[i - 1].head : null, next: r.head }));
    const last = [...root.children].filter((c) => c !== line).pop();
    st.places.push({ y: last ? top(last) + last.getBoundingClientRect().height : 0, at: endAt(), prev: kept.length ? kept[kept.length - 1].head : null, next: null });
    st.src = src;
  }

  function choose() {
    const y = st.y - root.getBoundingClientRect().top + root.scrollTop;
    let best = null;
    for (const p of st.places) if (!best || Math.abs(p.y - y) < Math.abs(best.y - y)) best = p;
    st.place = best;
    const { min, max } = fitLevels(best.prev, best.next);
    st.level = Math.max(min, Math.min(max, st.src.level + Math.round((st.x - st.x0) / STEP)));
  }

  const outside = () => { const r = root.getBoundingClientRect(); return st.y < r.top || st.y > r.bottom; };

  function place() {
    if (!st) return;
    choose();
    const cancel = outside();
    line.hidden = cancel;
    root.classList.toggle('drop-cancel', cancel);
    if (!cancel) {
      line.style.top = `${st.place.y - 1}px`;
      line.style.paddingLeft = `calc(var(--ind) * ${st.level - 1})`;
    }
    tag.textContent = cancel ? 'Release to cancel' : meaningText(st.place.prev, st.level);
    const w = Math.min(window.innerWidth - 16, 330);
    chip.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, st.x - w / 2))}px`;
    chip.style.top = `${Math.max(8, st.y - 96)}px`;
  }

  function scrollLoop() {
    if (!st) return;
    const r = root.getBoundingClientRect();
    const dy = st.y < r.top + EDGE && st.y >= r.top ? -(1 - (st.y - r.top) / EDGE) * 14 : st.y > r.bottom - EDGE && st.y <= r.bottom ? (1 - (r.bottom - st.y) / EDGE) * 14 : 0;
    if (dy) { root.scrollTop += dy; build(); place(); }
    st.frame = requestAnimationFrame(scrollLoop);
  }

  function finish(commit) {
    const s = st;
    st = null;
    cancelAnimationFrame(s.frame);
    document.removeEventListener('keydown', s.key, true);
    s.grip.releasePointerCapture?.(s.id);
    line.remove();
    chip.hidden = true;
    root.classList.remove('dragging', 'drop-cancel');
    for (const el of root.querySelectorAll('.drag-src')) el.classList.remove('drag-src');
    if (commit) drop({ line: s.src.line, at: s.place.at, level: s.level, subtree: s.subtree });
  }

  root.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest?.('.grip');
    if (!grip || st || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    const lineNo = Number(grip.closest('.ol-head').dataset.line);
    st = { line: lineNo, id: e.pointerId, grip, x0: e.clientX, x: e.clientX, y: e.clientY, subtree: true, frame: 0 };
    grip.setPointerCapture(e.pointerId);
    root.classList.add('dragging');
    root.append(line);
    line.hidden = false;
    chip.hidden = false;
    modeSub.classList.add('on'); modeOne.classList.remove('on');
    build();
    place();
    st.key = (ev) => {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); finish(false); }
      else if (ev.key === 'Shift' && !ev.repeat) setMode(!st.subtree);
    };
    document.addEventListener('keydown', st.key, true);
    st.frame = requestAnimationFrame(scrollLoop);
  });
  root.addEventListener('pointermove', (e) => {
    if (!st || e.pointerId !== st.id) return;
    st.x = e.clientX; st.y = e.clientY;
    place();
  });
  root.addEventListener('pointerup', (e) => { if (st && e.pointerId === st.id) finish(!outside()); });
  root.addEventListener('pointercancel', (e) => { if (st && e.pointerId === st.id) finish(false); });
  return { active: () => st !== null };
}
