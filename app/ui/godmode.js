// The god-mode screen parts: the card of keys that can come next, the g button and the line at the bottom. The key rules are in core/godmode.js.

import { h, sign } from './dom.js';

/**
 * @param {{ card: HTMLElement, button: HTMLElement, pad: HTMLElement, store: Storage, label(command: string): string, send(chord: string): void, toggle(): void, press(key: string, shift: boolean): void, toggleKeyboard(): void }} o
 */
export function createGodScreen({ card, button, pad, store, label, send, toggle, press, space, toggleKeyboard, padKey }) {
  const noFocus = (e) => e.preventDefault(); // pressing here must not open or close the on-screen keyboard
  button.onpointerdown = noFocus;
  button.onmousedown = noFocus;
  card.onpointerdown = noFocus;
  card.onmousedown = noFocus;
  button.onclick = () => toggle();

  // The floating pad: a cross with the keyboard, Tab, the arrows, S (Shift for the next key) and g (Meta for the next key). Its grip drags it.
  let shift = false;
  const saved = (() => { try { return JSON.parse(store.getItem('serita.godpad') ?? '{}'); } catch { return {}; } })();
  const at = { x: saved.x ?? null, y: saved.y ?? null };
  const key = (label, name, aria, extra = {}) => h('button', { type: 'button', class: 'gk', 'aria-label': aria ?? label, onpointerdown: noFocus, onmousedown: noFocus, onclick: () => { press(name, shift); if (name !== 'g') setShift(false); }, ...extra }, label);
  const sBtn = h('button', { type: 'button', class: 'gk', 'aria-label': 'Shift', 'aria-pressed': 'false', onpointerdown: noFocus, onmousedown: noFocus, onclick: () => setShift(!shift) }, 'S');
  const gBtn = key('g', 'g', 'Meta');
  const setShift = (on) => { shift = on; sBtn.classList.toggle('on', on); sBtn.setAttribute('aria-pressed', String(on)); };
  const grip = h('span', { class: 'ggrip', 'aria-hidden': 'true' }, sign('⠿'));
  const kbd = h('button', { type: 'button', class: 'gk kbd', 'aria-label': 'Show or hide the keyboard', onpointerdown: noFocus, onmousedown: noFocus, onclick: () => toggleKeyboard() }, '⌨');
  // One outline in the shape of a cross: blue blocks first, dark blocks inset 3px over them, so the arms and the row share an edge. Sizes follow the layout the user supplied.
  const at_ = (cls, el, x, y) => { el.classList.add(cls); el.style.left = `${x}px`; el.style.top = `${y}px`; return el; };
  const up = at_('gk', key('↑', 'ArrowUp', 'Up'), 130, 6);
  const down = at_('gk', key('↓', 'ArrowDown', 'Down'), 130, 98);
  const keys = [
    at_('gk', kbd, 36, 52), at_('gk', key('Tab', 'Tab'), 71, 52), at_('gk', key('←', 'ArrowLeft', 'Left'), 108, 52), at_('gk', key('→', 'ArrowRight', 'Right'), 153, 52), at_('gk', sBtn, 198, 52), at_('gk', gBtn, 234, 52),
  ];
  keys[0].classList.add('w32'); keys[1].classList.add('w33'); keys[4].classList.add('w32'); keys[5].classList.add('w32');
  // One key that follows the cursor: c` (edit the field) in a table, ct (the TODO state) on a heading, cc (C-c C-c) on a checkbox, a source block or a #+ line. It is one tap
  // for a sequence that takes several on a phone, and is hidden anywhere else.
  const PLACES = { table: ['c`', 'Edit field', 'Edit field (C-c `)'], heading: ['ct', 'TODO state', 'TODO state (C-c C-t)'], act: ['cc', 'Act on this line', 'Act on this line (C-c C-c)'] };
  let place_ = null;
  const edit = at_('gk', h('button', { type: 'button', class: 'gk', 'aria-label': 'Edit field', title: 'Edit field (C-c `)', hidden: true, onpointerdown: noFocus, onmousedown: noFocus, onclick: () => padKey(place_) }, 'c`'), 180, 6);
  // C-g (quit) sits left of the up arrow, in a block of its own that mirrors the one of c` on the right
  const quit = at_('gk', h('button', { type: 'button', class: 'gk', 'aria-label': 'Quit (C-g)', title: 'Quit (C-g)', onpointerdown: noFocus, onmousedown: noFocus, onclick: () => send('C-g') }, 'C-g'), 82, 6);
  // C-x b (another tab) mirrors C-g under the left arrow; it sends the two keys, so a macro records them
  const other = at_('gk', h('button', { type: 'button', class: 'gk small', 'aria-label': 'Switch buffer (C-x b)', title: 'Switch buffer (C-x b)', onpointerdown: noFocus, onmousedown: noFocus, onclick: () => padKey('buffer') }, 'C-x b'), 82, 98);
  // A space sits right of the down arrow: SPC turns literal mode on and off, so text needs a key of its own for it
  const blank = h('button', { type: 'button', class: 'gk icon', 'aria-label': 'Space', title: 'Space', onpointerdown: noFocus, onmousedown: noFocus, onclick: () => { space(); setShift(false); } });
  blank.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11v5h16v-5"/></svg>';
  at_('gk', blank, 180, 98);
  const extBlue = h('span', { class: 'gb ext', hidden: true });
  const extDark = h('span', { class: 'gd ext', hidden: true });
  grip.style.left = '10px'; grip.style.top = '52px';
  // The shapes are one layer, so that with Pad opacity under 100% the places where they overlap are not darker
  pad.replaceChildren(
    h('div', { class: 'shapes' }, h('span', { class: 'gb ext left' }), h('span', { class: 'gb ext left low' }), h('span', { class: 'gb ext low right' }), extBlue, h('span', { class: 'gb arm' }), h('span', { class: 'gb row' }), h('span', { class: 'gd ext left' }), h('span', { class: 'gd ext left low' }), h('span', { class: 'gd ext low right' }), extDark, h('span', { class: 'gd arm' }), h('span', { class: 'gd row' })),
    grip, quit, up, edit, ...keys, other, down, blank);
  // The pad stays inside what can be seen: with the keyboard open the visible part is shorter, and the pad rests above the keyboard without losing the place the person gave it.
  const bounds = () => { const vv = window.visualViewport; const h_ = vv ? vv.height + vv.offsetTop : window.innerHeight; const row = document.getElementById('findbar'); return { w: window.innerWidth, h: row && !row.hidden ? Math.min(h_, row.getBoundingClientRect().top) : h_ }; }; // and it does not cover a question
  const clamp = (v, max) => Math.min(Math.max(0, v), Math.max(0, max));
  const layout = () => {
    if (pad.hidden) return;
    const b = bounds();
    pad.style.left = `${clamp(at.x ?? (b.w - pad.offsetWidth) / 2, b.w - pad.offsetWidth)}px`;
    pad.style.top = `${clamp(at.y ?? b.h * 0.58, b.h - pad.offsetHeight)}px`;
  };
  const place = (x, y) => { const b = bounds(); at.x = clamp(x, b.w - pad.offsetWidth); at.y = clamp(y, b.h - pad.offsetHeight); layout(); };
  window.addEventListener('resize', layout);
  window.visualViewport?.addEventListener('resize', layout);
  window.visualViewport?.addEventListener('scroll', layout);
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const r = pad.getBoundingClientRect(); const dx = e.clientX - r.left; const dy = e.clientY - r.top;
    const move = (ev) => place(ev.clientX - dx, ev.clientY - dy);
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); store.setItem('serita.godpad', JSON.stringify(at)); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  });
  pad.style.touchAction = 'none';
  return {
    /** Shows the card for the keys in `next` ([{ chord, command, more }]), or hides it when there are none. */
    cardFor(next) {
      card.hidden = next.length === 0;
      card.replaceChildren(...next.map((e) => h('button', { type: 'button', onclick: () => send(e.chord) },
        h('span', { class: 'k' }, e.chord), h('span', { class: 'c' }, e.command ? label(e.command) : '…'))));
    },
    /** `held`: a sheet or a question has the keys, so the pad is away, and the g button still says god-mode is on. */
    setOn(on, held = false) {
      button.classList.toggle('on', on || held);
      button.setAttribute('aria-pressed', String(on || held));
      pad.hidden = !on;
      if (!on) { card.hidden = true; setShift(false); } else requestAnimationFrame(layout);
      gBtn.classList.remove('on');
    },
    /** The key for the place of the cursor ('table', 'heading' or 'act'), and the corner it sits in; null hides both. */
    placeKey(place) {
      edit.hidden = extBlue.hidden = extDark.hidden = place === null;
      if (place === null || place === place_) return;
      place_ = place;
      const [text, name, title] = PLACES[place];
      edit.textContent = text; edit.setAttribute('aria-label', name); edit.title = title;
    },
    /** g on the pad lights while Meta is waiting for the next key. */
    armed(on) { gBtn.classList.toggle('on', on); },
    showButton(show) { button.hidden = !show; },
    /** Puts the pad where it fits now: a question opened or closed. */
    layout: () => requestAnimationFrame(layout),
  };
}
