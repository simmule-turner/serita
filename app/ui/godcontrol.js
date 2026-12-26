// God-mode as a whole: when it is on, how a key from the keyboard or the pad becomes a chord, what the card and the line at the bottom say, and
// the on-screen keyboard that goes with the pad. The rules for reading keys are in core/godmode.js; what a chord does is in the target of the view in
// front (app/ui/godtargets.js); who gets a key press is decided by app/ui/keyrouter.js.

import { createGod, nextKeys } from '../../core/godmode.js';
import { createGodScreen } from './godmode.js';

const ARROWS = new Set(['<up>', '<down>', '<left>', '<right>']);
const echo = (pend) => `${pend}-`; // the keys typed so far, as Emacs shows a prefix in the echo area

/**
 * @param {{
 *   els: { card: HTMLElement, button: HTMLElement, pad: HTMLElement, editor: HTMLTextAreaElement, input: HTMLInputElement },
 *   store: Storage, targets: () => object[], current: () => object, label: (command: string) => string,
 *   settings: { card: () => boolean, emacsKeys: () => boolean }, message: (text: string, bad?: boolean) => void, busy: () => boolean,
 *   ignores: (e: KeyboardEvent) => boolean, onKeyboardChange?: () => void,
 * }} deps  `targets` are all the targets, `current` the one for the view in front, `busy` says a prompt of Describe key has the pad's keys.
 */
export function createGodControl({ els, store, targets, current, label, settings, message, busy, ignores, place, editField }) {
  const god = createGod();
  const { editor, input } = els;
  let soft = false; // the on-screen keyboard is wanted while the pad is shown
  let held = false; // a sheet or a question has the keys: god-mode is on, and its pad is away until they close
  const showCard = (next) => screen.cardFor(settings.card() ? next : []);
  const paint = () => { for (const t of targets()) t.paint(god.state().on); refresh(); };
  /** The pad's key that follows the cursor, or the tint: what it is while god-mode is on. */
  const refresh = () => screen.placeKey(god.state().on ? place?.() ?? null : null);

  const screen = createGodScreen({
    card: els.card, button: els.button, pad: els.pad, store, label,
    send: (chord) => { god.cancel(); screen.armed(false); chord_(chord); },
    toggle: () => setOn(!god.state().on),
    press: (key, shift) => press(key, shift),
    toggleKeyboard: () => toggleKeyboard(),
    padKey: async (at) => {
      god.cancel(); screen.armed(false); screen.cardFor([]); current().reset();
      if (at === 'table') { await editField?.(); return; }
      const t = current();
      if (at === 'buffer') { await t.chord('C-x', ''); await t.chord('b', 'C-x'); refresh(); return; }
      await t.chord('C-c', ''); await t.chord(at === 'heading' ? 'C-t' : 'C-c', 'C-c'); // the same keys as typed, so a macro records them
      refresh();
    },
  });

  /** God-mode is off (turned off here, or by Esc in the rules): clear what it showed and what it had half typed. */
  function teardown() {
    held = false;
    for (const t of targets()) t.reset();
    screen.setOn(false);
    paint();
    if (document.activeElement === input) input.blur();
  }

  function setOn(on) {
    if (on === god.state().on) return;
    const raised = on && document.documentElement.classList.contains('keyboard'); // a keyboard that is up stays up
    god.set(on);
    if (!on) { teardown(); return; }
    for (const t of targets()) t.reset();
    screen.setOn(true);
    paint();
    // The on-screen keyboard stays down until the pad's keyboard button asks for it, and stays up when it was up.
    soft = raised; editor.inputMode = raised ? 'text' : 'none'; input.inputMode = raised ? 'text' : 'none';
    current().enter();
    if (raised) (current().id === 'text' ? editor : input).focus({ preventScroll: true });
  }

  /** A sheet or a question opened and takes the keys: what was half typed is dropped and the pad goes away; god-mode stays on. */
  function hold() {
    if (!god.state().on || held) return;
    held = true;
    god.cancel();
    for (const t of targets()) t.reset();
    screen.armed(false); screen.setOn(false, true);
  }
  /** The last sheet or question closed: the pad is back where it was, on the view in front, with the on-screen keyboard as it was. */
  function release() {
    if (!held) return;
    held = false;
    screen.setOn(true);
    editor.inputMode = input.inputMode = soft ? 'text' : 'none';
    paint();
  }
  /** After release(), once no other sheet opened at once: the view has the focus again. */
  function settle() {
    if (!god.state().on || held) return;
    current().enter();
    if (soft && current().id !== 'text') input.focus({ preventScroll: true });
  }

  /** One key from the keyboard or the pad, in the browser's names (a character, ArrowUp, Tab, Enter, Backspace, Escape). */
  function press(key, shift = false) {
    const t = current();
    const pend = t.pending();
    const r = god.key(key, { shift, pending: pend !== '', accepts: (c) => nextKeys(t.keys, pend).some((e) => e.chord === c) });
    if (r.kind === 'off') { teardown(); return; }
    if (r.kind === 'cancel') { screen.armed(false); t.reset(); screen.cardFor([]); message(''); return; }
    if (r.kind === 'literal') { message(`${pend ? `${pend} ` : ''}${r.on ? 'literal' : ''}`.trim()); return; }
    if (r.kind === 'meta') {
      message(`${pend ? `${pend} ` : ''}${r.text}`);
      screen.armed(true);
      if (!pend) showCard(nextKeys(t.keys, '').filter((e) => e.chord.startsWith(r.text)));
      return;
    }
    screen.armed(false);
    if (r.kind === 'chord') chord_(r.chord);
  }

  /** One chord typed or tapped: an arrow, or a step along a sequence in the view in front. */
  async function chord_(chord) {
    const t = current();
    const pend = t.pending();
    const full = [pend, chord].filter(Boolean).join(' ');
    if (!pend && ARROWS.has(chord)) { t.arrow(chord); refresh(); return; }
    await t.chord(chord, pend);
    refresh();
    if (!god.state().on) return;
    const after = t.pending();
    showCard(after ? nextKeys(t.keys, after) : []);
    if (after) { if (!t.keys[full]) message(echo(after)); return; } // a command that stays in its prefix (the sparse tree menu) keeps what it said
    god.done();
  }

  // ---- the on-screen keyboard
  function toggleKeyboard() {
    const text = current().id === 'text';
    const target = text ? editor : input;
    if (soft) { soft = false; editor.inputMode = 'none'; input.inputMode = 'none'; target.blur(); if (text) current().enter(); return; }
    soft = true; editor.inputMode = 'text'; input.inputMode = 'text';
    if (document.activeElement === target) target.blur();
    target.focus({ preventScroll: true });
  }

  // The tint follows the cursor and the scrolling of the text.
  editor.addEventListener('scroll', () => { if (god.state().on) paint(); });
  document.addEventListener('selectionchange', () => { if (god.state().on && document.activeElement === editor) paint(); });

  // An on-screen keyboard sends typed text, not key presses.
  document.addEventListener('beforeinput', (e) => {
    if (!god.state().on || (e.target !== editor && e.target !== input)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.inputType === 'deleteContentBackward') press('Backspace');
    else if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') press('Enter');
    else if (e.data?.length === 1) press(e.data);
  }, true);

  return {
    on: () => god.state().on,
    setOn,
    /** The part of the screen for god-mode: the g button, the pad, the card and the line at the bottom. */
    screen,
    paint,
    refresh,
    /** The line the Outline view's marker is on (god-mode's row, or the row a swipe marked), or null. */
    head: () => current().head(),
    /** What the router needs to ask and to hand over. */
    routing: {
      active: () => god.state().on,
      ignores,
      key: (e) => press(e.key, e.shiftKey && e.key.length > 1),
      canEnter: () => settings.emacsKeys() && !busy(),
      enter: () => setOn(true),
      hold,
      release,
      settle,
    },
    keyboard: {
      /** The input mode of the editor: no keyboard while the pad is shown, unless the pad's keyboard button asked for it. */
      editorInputMode() { const shown = !els.pad.hidden || held; if (!shown) soft = false; return !shown || soft ? 'text' : 'none'; },
      /** The on-screen keyboard was put away. */
      closed() {
        if (held) return; // a field of the sheet or the question had it
        if (soft) { soft = false; editor.inputMode = els.pad.hidden ? 'text' : 'none'; input.inputMode = 'none'; }
        if (els.pad.hidden && document.activeElement === editor) editor.blur();
      },
    },
  };
}
