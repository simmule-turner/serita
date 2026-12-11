// The god-mode screen parts: the card of keys that can come next, the g button and the line at the bottom. The key rules are in core/godmode.js.

import { h } from './dom.js';

/**
 * @param {{ card: HTMLElement, button: HTMLElement, bar: HTMLElement, pad: HTMLElement, store: Storage, label(command: string): string, send(chord: string): void, toggle(): void, press(key: string, shift: boolean): void, toggleKeyboard(): void }} o
 */
export function createGodScreen({ card, button, bar, pad, store, label, send, toggle, press, toggleKeyboard }) {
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
  const grip = h('span', { class: 'ggrip', 'aria-hidden': 'true' }, '⠿');
  const kbd = h('button', { type: 'button', class: 'gk kbd', 'aria-label': 'Show or hide the keyboard', onpointerdown: noFocus, onmousedown: noFocus, onclick: () => toggleKeyboard() }, '⌨');
  // One outline in the shape of a cross: blue blocks first, dark blocks inset 3px over them, so the arms and the row share an edge. Sizes follow the layout the user supplied.
  const at_ = (cls, el, x, y) => { el.classList.add(cls); el.style.left = `${x}px`; el.style.top = `${y}px`; return el; };
  const up = at_('gk', key('↑', 'ArrowUp', 'Up'), 130, 6);
  const down = at_('gk', key('↓', 'ArrowDown', 'Down'), 130, 98);
  const keys = [
    at_('gk', kbd, 36, 52), at_('gk', key('Tab', 'Tab'), 71, 52), at_('gk', key('←', 'ArrowLeft', 'Left'), 108, 52), at_('gk', key('→', 'ArrowRight', 'Right'), 153, 52), at_('gk', sBtn, 198, 52), at_('gk', gBtn, 234, 52),
  ];
  keys[0].classList.add('w32'); keys[1].classList.add('w33'); keys[4].classList.add('w32'); keys[5].classList.add('w32');
  grip.style.left = '10px'; grip.style.top = '52px';
  pad.replaceChildren(
    h('span', { class: 'gb arm' }), h('span', { class: 'gb row' }), h('span', { class: 'gd arm' }), h('span', { class: 'gd row' }),
    grip, up, ...keys, down);
  const place = (x, y) => {
    at.x = Math.min(Math.max(0, x), Math.max(0, window.innerWidth - pad.offsetWidth));
    at.y = Math.min(Math.max(0, y), Math.max(0, window.innerHeight - pad.offsetHeight));
    pad.style.left = `${at.x}px`; pad.style.top = `${at.y}px`;
  };
  const layout = () => { if (pad.hidden) return; place(at.x ?? Math.max(0, (window.innerWidth - pad.offsetWidth) / 2), at.y ?? Math.max(0, window.innerHeight * 0.58)); };
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const dx = e.clientX - at.x; const dy = e.clientY - at.y;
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
    setOn(on) {
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
      bar.hidden = !on;
      pad.hidden = !on;
      if (!on) { card.hidden = true; setShift(false); } else requestAnimationFrame(layout);
      gBtn.classList.remove('on');
    },
    /** g on the pad lights while Meta is waiting for the next key. */
    armed(on) { gBtn.classList.toggle('on', on); },
    showButton(show) { button.hidden = !show; },
    say(text) { bar.textContent = text; },
  };
}
