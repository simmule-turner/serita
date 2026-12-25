// God-mode: reads each key press as part of an Emacs key sequence, so Org's keys can be typed without a held Ctrl or Alt. No DOM here.
// A plain letter is Control; g puts Meta on the next key and G is Control and Meta; SPC switches literal mode, where keys carry no modifier.
import { chordOf } from '../app/ui/keys.js';

const NAMED = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter', 'Backspace']);

/** @returns the state of a god-mode session; `key` turns one key press into what it means. */
export function createGod() {
  const st = { on: false, literal: false, meta: null, armed: false };
  const clear = () => { st.literal = false; st.meta = null; st.armed = false; };
  return {
    state: () => ({ ...st }),
    set(on) { st.on = on; clear(); },
    cancel: clear,
    /** The sequence is over (or was never started): literal mode ends. */
    done() { st.literal = false; },
    /**
     * @param {string} k the key as the browser names it (a character, ArrowUp, Tab, Enter, Backspace, Escape)
     * @param {{ shift?: boolean, pending?: boolean, accepts?: (chord: string) => boolean }} o `pending` says a prefix such as C-c is already typed; `accepts` says whether a chord can come next, so a key that would not be bound with Control is taken as typed (C-c / t)
     * @returns {{ kind: 'off' | 'cancel' | 'literal' | 'meta' | 'chord' | 'none', chord?: string, on?: boolean, text?: string }}
     */
    key(k, { shift = false, pending = false, accepts = null } = {}) {
      if (k === 'Escape') {
        if (st.meta || st.literal || st.armed || pending) { clear(); return { kind: 'cancel' }; }
        st.on = false;
        return { kind: 'off' };
      }
      const armed = st.armed;
      st.armed = false;
      const meta = st.meta !== null;
      const ctrlMeta = st.meta === 'CM';
      if (NAMED.has(k)) {
        st.meta = null;
        const name = { Tab: 'Tab', Enter: 'Enter', Backspace: 'Backspace' }[k] ?? k;
        const chord = chordOf({ key: name, ctrl: ctrlMeta, meta, shift });
        return chord ? { kind: 'chord', chord } : { kind: 'none' };
      }
      if (k.length !== 1) return { kind: 'none' };
      if (k === ' ' && !meta) { st.literal = !st.literal; return { kind: 'literal', on: st.literal }; }
      if (!st.literal && !meta && (k === 'g' || k === 'G')) { st.meta = k === 'g' ? 'M' : 'CM'; return { kind: 'meta', text: k === 'g' ? 'M-' : 'C-M-' }; }
      st.meta = null;
      let ctrl;
      if (meta) ctrl = ctrlMeta;
      else if (st.literal) ctrl = false;
      else if (/[a-z]/.test(k)) ctrl = true;
      else if (/[A-Z]/.test(k)) ctrl = false;
      else ctrl = !pending; // a digit or punctuation: controlled at the start of a sequence, as typed after a prefix
      if (!meta && !st.literal && k === '/' && armed) return { kind: 'chord', chord: 'C-?' };
      if (!meta && !st.literal && k === 'f' && !pending) st.armed = true;
      if (st.literal && pending && !meta && /[^\w\s]/.test(k) && accepts?.(k) && accepts(`C-${k}`)) ctrl = true; // both C-c , and C-c C-, exist: SPC picks the second
      let chord = ctrl || meta ? chordOf({ key: k, ctrl, meta }) : k;
      if (accepts && pending && !meta && chord && !accepts(chord)) {
        const other = ctrl ? k : chordOf({ key: k, ctrl: true });
        if (other && accepts(other)) chord = other;
      }
      return chord ? { kind: 'chord', chord } : { kind: 'none' };
    },
  };
}

/**
 * The keys that can follow `pending` (a string such as "C-c C-x"): [{ chord, command, more }] in the order the keymap lists them.
 * `command` is set when the chord completes a binding, `more` when it continues into a longer one.
 */
export function nextKeys(bindings, pending) {
  const head = pending ? `${pending} ` : '';
  const out = new Map();
  for (const [seq, command] of Object.entries(bindings)) {
    if (!seq.startsWith(head) || seq === pending) continue;
    const rest = seq.slice(head.length).split(' ');
    const e = out.get(rest[0]) ?? { chord: rest[0], command: null, more: false };
    if (rest.length === 1) e.command = command; else e.more = true;
    out.set(rest[0], e);
  }
  return [...out.values()];
}
