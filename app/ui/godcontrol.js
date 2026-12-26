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
 *   question: () => object | null,
 * }} deps  `question` is the target for the search or question that is open, `targets` are all the targets, `current` the one for the view in front, `busy` says a prompt of Describe key has the pad's keys.
 */
export function createGodControl({ els, store, targets, current, label, settings, message, busy, ignores, place, editField, question }) {
  const god = createGod();
  const { editor, input } = els;
  let soft = false; // the on-screen keyboard is wanted while the pad is shown
  let held = false; // a sheet has the keys: god-mode is on, and its pad is away until it closes
  let sending = false; // a key press or a character of god-mode's own is on its way to a field
  const send_ = (fn) => { const was = sending; sending = true; try { return fn(); } finally { sending = was; } };
  /** The search or question that is open, which has the keys before the view in front. */
  const asked = () => (held ? null : question?.({ sending: send_ }) ?? null);
  const target = () => asked() ?? current();
  const showCard = (next) => screen.cardFor(settings.card() ? next : []);
  const paint = () => { for (const t of targets()) t.paint(god.state().on); refresh(); };
  /** The pad's key that follows the cursor, or the tint: what it is while god-mode is on. */
  const refresh = () => screen.placeKey(god.state().on && !asked() ? place?.() ?? null : null);

  const screen = createGodScreen({
    card: els.card, button: els.button, pad: els.pad, store, label,
    send: (chord) => { god.cancel(); screen.armed(false); chord_(chord); },
    toggle: () => setOn(!god.state().on),
    press: (key, shift) => press(key, shift),
    space: () => space(),
    toggleKeyboard: () => toggleKeyboard(),
    padKey: async (at) => {
      god.cancel(); screen.armed(false); screen.cardFor([]); if (!asked()) current().reset();
      if (at === 'table') { await editField?.(); return; }
      const t = current();
      if (at === 'buffer') { await chord_('C-x'); await chord_('b'); return; }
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
    if (asked()) return; // the question keeps the focus
    current().enter();
    if (raised) (current().id === 'text' ? editor : input).focus({ preventScroll: true });
  }

  /** A sheet or a question opened and takes the keys: what was half typed is dropped. The pad goes away under a sheet and stays for a search or a question; god-mode stays on. */
  function hold({ sheet = true } = {}) {
    if (!god.state().on || held) return;
    god.cancel();
    for (const t of targets()) t.reset();
    screen.armed(false); screen.cardFor([]);
    if (!sheet) { screen.placeKey(null); screen.layout(); return; }
    held = true;
    screen.setOn(false, true);
  }
  /** The last sheet or question closed: the pad is back where it was, on the view in front, with the on-screen keyboard as it was. */
  function release() {
    if (!held) { if (god.state().on) { god.cancel(); screen.armed(false); screen.layout(); refresh(); } return; }
    held = false;
    screen.setOn(true);
    editor.inputMode = input.inputMode = soft ? 'text' : 'none';
    paint();
  }
  /** After release(), once no other sheet opened at once: the view has the focus again. */
  function settle() {
    if (!god.state().on || held || asked()) return;
    current().enter();
    if (soft && current().id !== 'text') input.focus({ preventScroll: true });
  }

  /** One key from the keyboard or the pad, in the browser's names (a character, ArrowUp, Tab, Enter, Backspace, Escape). */
  function press(key, shift = false) {
    const t = target();
    if (t.direct && key.length === 1) { t.chord(key); return; } // one key is the answer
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
    const t = target();
    const pend = t.pending();
    const full = [pend, chord].filter(Boolean).join(' ');
    if (!pend && ARROWS.has(chord)) { t.arrow(chord); refresh(); return; }
    await t.chord(chord, pend);
    refresh();
    if (!god.state().on) return;
    const now = target(); // the key can have opened a question or ended one
    const after = now.pending();
    showCard(after ? nextKeys(now.keys, after) : []);
    if (after) { if (!now.keys[full]) message(echo(after)); return; } // a command that stays in its prefix (the sparse tree menu) keeps what it said
    if (!asked()) god.done(); // in a question literal mode lasts until SPC ends it
  }
  /** The pad's space key: a space where text is typed, SPC elsewhere. */
  function space() {
    const t = target();
    if (t.pending() || (t.id !== 'field' && t.id !== 'text')) { chord_('SPC'); return; }
    if (t.id === 'field') { t.space(); return; }
    send_(() => { editor.focus({ preventScroll: true }); document.execCommand('insertText', false, ' '); });
    refresh();
  }

  // ---- the on-screen keyboard
  function toggleKeyboard() {
    const q = asked();
    if (q) { const up = document.documentElement.classList.contains('keyboard'); q.input.inputMode = up ? 'none' : 'text'; q.input.blur(); q.input.focus({ preventScroll: true }); return; }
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
    if (!god.state().on || sending) return;
    const q = asked();
    if (q && e.target === q.input) { typedInQuestion(q, e); return; }
    if ((e.target !== editor && e.target !== input)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.inputType === 'deleteContentBackward') press('Backspace');
    else if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') press('Enter');
    else if (e.data?.length === 1) press(e.data);
  }, true);
  /** What an on-screen keyboard types into a question: one character is a key of god-mode, except in literal mode; a whole word is text. */
  function typedInQuestion(q, e) {
    if (!/^insert(?:Text|CompositionText)$/.test(e.inputType) || !e.data || q.direct || q.raw()) return;
    const last = [...e.data].at(-1);
    if (god.state().literal ? e.data !== ' ' : e.inputType === 'insertText' && [...e.data].length > 1) return;
    if (e.cancelable) { e.preventDefault(); e.stopPropagation(); press(last); return; }
    const { value, selectionStart: a, selectionEnd: b } = q.input; // a character that is still being composed cannot be stopped: it is taken out again
    q.input.addEventListener('input', (ev) => { ev.stopImmediatePropagation(); q.input.value = value; q.input.setSelectionRange(a, b); press(last); }, { capture: true, once: true });
  }

  return {
    on: () => god.state().on,
    /** Runs fn while god-mode lets the key presses it makes through. */
    sending: send_,
    /** Literal mode is on in a search or a question. */
    literal: () => god.state().literal && asked() !== null,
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
      /** Whether god-mode reads this key while a question is open: a character, unless literal mode is on or one key is the answer. The other keys are the field's own. */
      asks(e) {
        const q = sending ? null : asked();
        if (!q || q.direct || q.raw()) return false;
        const st = god.state();
        if ([...e.key].length !== 1) return st.meta !== null && e.key !== 'Escape';
        return e.key === ' ' || !st.literal;
      },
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
