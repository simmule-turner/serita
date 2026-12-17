// God-mode as a whole: when it is on, how a key from the keyboard or the pad becomes a chord, what the card and the line at the bottom say, and
// the on-screen keyboard that goes with the pad. The rules for reading keys are in core/godmode.js; what a chord does is in the target of the view in
// front (app/ui/godtargets.js); who gets a key press is decided by app/ui/keyrouter.js.

import { createGod, nextKeys } from '../../core/godmode.js';
import { createGodScreen } from './godmode.js';

const GOD_IDLE = '🧠 God-mode (Esc to exit)';
const ARROWS = new Set(['<up>', '<down>', '<left>', '<right>']);
const echo = (pend) => (pend ? `God-mode · ${pend}-` : GOD_IDLE);

/**
 * @param {{
 *   els: { card: HTMLElement, button: HTMLElement, bar: HTMLElement, pad: HTMLElement, editor: HTMLTextAreaElement, input: HTMLInputElement },
 *   store: Storage, targets: () => object[], current: () => object, label: (command: string) => string,
 *   settings: { card: () => boolean, emacsKeys: () => boolean }, message: (text: string, bad?: boolean) => void, busy: () => boolean,
 *   ignores: (e: KeyboardEvent) => boolean, onKeyboardChange?: () => void,
 * }} deps  `targets` are all the targets, `current` the one for the view in front, `busy` says a prompt of Describe key has the pad's keys.
 */
export function createGodControl({ els, store, targets, current, label, settings, message, busy, ignores, inTable, editField }) {
  const god = createGod();
  const { editor, input } = els;
  let soft = false; // the on-screen keyboard is wanted while the pad is shown
  const showCard = (next) => screen.cardFor(settings.card() ? next : []);
  const paint = () => { for (const t of targets()) t.paint(god.state().on); refresh(); };
  /** The c` key of the pad shows while god-mode is on and the cursor, or the tint, is in a table. */
  const refresh = () => screen.cellKey(god.state().on && Boolean(inTable?.()));

  const screen = createGodScreen({
    card: els.card, button: els.button, bar: els.bar, pad: els.pad, store, label,
    send: (chord) => { god.cancel(); screen.armed(false); chord_(chord); },
    toggle: () => setOn(!god.state().on),
    press: (key, shift) => press(key, shift),
    toggleKeyboard: () => toggleKeyboard(),
    editField: () => { god.cancel(); screen.armed(false); current().reset(); return editField?.(); },
  });

  /** God-mode is off (turned off here, or by Esc in the rules): clear what it showed and what it had half typed. */
  function teardown() {
    for (const t of targets()) t.reset();
    screen.setOn(false);
    paint();
    if (document.activeElement === input) input.blur();
  }

  function setOn(on) {
    if (on === god.state().on) return;
    god.set(on);
    if (!on) { teardown(); return; }
    for (const t of targets()) t.reset();
    screen.setOn(true);
    paint();
    screen.say(GOD_IDLE);
    // The on-screen keyboard stays down until the pad's keyboard button asks for it.
    soft = false; editor.inputMode = 'none'; input.inputMode = 'none';
    current().enter();
  }

  /** One key from the keyboard or the pad, in the browser's names (a character, ArrowUp, Tab, Enter, Backspace, Escape). */
  function press(key, shift = false) {
    const t = current();
    const pend = t.pending();
    const r = god.key(key, { shift, pending: pend !== '', accepts: (c) => nextKeys(t.keys, pend).some((e) => e.chord === c) });
    if (r.kind === 'off') { teardown(); return; }
    if (r.kind === 'cancel') { screen.armed(false); t.reset(); screen.cardFor([]); screen.say(GOD_IDLE); message(''); return; }
    if (r.kind === 'literal') { screen.say(`God-mode · ${pend ? `${pend} ` : ''}${r.on ? 'literal' : ''}`.trim()); return; }
    if (r.kind === 'meta') {
      screen.say(`God-mode · ${pend ? `${pend} ` : ''}${r.text}`);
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
    if (after) { screen.say(echo(after)); if (document.getElementById('message').textContent === `${after}-`) message(''); return; }
    god.done();
    const command = t.keys[full];
    screen.say(command ? `God-mode · ${full} → ${label(command)}` : GOD_IDLE);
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
    /** The line the Outline view's god-mode cursor is on, or null when god-mode is off or the view has none. */
    head: () => (god.state().on ? current().head() : null),
    /** What the router needs to ask and to hand over. */
    routing: {
      active: () => god.state().on,
      ignores,
      key: (e) => press(e.key, e.shiftKey && e.key.length > 1),
      canEnter: () => settings.emacsKeys() && !busy(),
      enter: () => setOn(true),
      end: () => setOn(false),
    },
    keyboard: {
      /** The input mode of the editor: no keyboard while the pad is shown, unless the pad's keyboard button asked for it. */
      editorInputMode() { const shown = !els.pad.hidden; if (!shown) soft = false; return !shown || soft ? 'text' : 'none'; },
      /** The on-screen keyboard was put away. */
      closed() {
        if (soft) { soft = false; editor.inputMode = els.pad.hidden ? 'text' : 'none'; input.inputMode = 'none'; }
        if (els.pad.hidden && document.activeElement === editor) editor.blur();
      },
    },
  };
}
