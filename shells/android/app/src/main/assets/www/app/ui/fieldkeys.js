// Emacs's editing keys in a one-line field (the minibuffer): in Emacs the minibuffer has no keys of its own for these, so the global
// ones work there. The editing itself is core/wordedit.js, the same as in the Text view, and the kill ring is shared with it.
import { chordOf } from './keys.js';
import { deleteChar, killLines, killWord, transposeChars, transposeWords, caseWords } from '../../core/wordedit.js';
import { forwardWord, backwardWord } from '../../core/motion.js';

const MODIFIERS = new Set(['Control', 'Alt', 'Meta', 'Shift', 'AltGraph', 'CapsLock']);
const NO_REGION = 'The mark is not set now, so there is no region';

/**
 * @param {{ killRing: { kill: Function, get: Function, size: Function }, enabled: () => boolean, say: (text: string) => void, beep: () => void }} deps
 * @returns {(e: KeyboardEvent, input: HTMLInputElement) => boolean} true when the key was an editing key and has been dealt with
 */
export function createFieldKeys({ killRing, enabled, say, beep }) {
  const states = new WeakMap();
  const stateOf = (input) => { if (!states.has(input)) states.set(input, { mark: null, lastKill: false, wasKill: false, yank: null, wasYank: false }); return states.get(input); };

  return function handle(e, input) {
    if (MODIFIERS.has(e.key) || !enabled()) return false;
    const chord = chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey || e.metaKey, shift: e.shiftKey });
    const st = stateOf(input);
    st.wasKill = st.lastKill;
    st.wasYank = st.yank !== null && st.yank.live;
    st.lastKill = false;
    if (st.yank) st.yank.live = false;
    if (!chord) return false;
    const text = input.value;
    const p = input.selectionStart ?? text.length;
    const set = (t, at) => {
      const changed = t !== input.value;
      input.value = t;
      input.setSelectionRange(at, at);
      if (changed) input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const fail = (message) => { say(message); beep(); return true; };
    const edit = (r, { kill = false } = {}) => {
      if (r.error) { if (r.pos !== undefined) input.setSelectionRange(r.pos, r.pos); return fail(r.error); }
      if (kill) { killRing.kill(r.killed, { append: st.wasKill, before: r.before }); st.lastKill = true; }
      if (st.mark !== null && r.text !== text) st.mark = Math.min(st.mark, r.text.length);
      set(r.text, r.pos);
      return true;
    };
    const region = () => (st.mark === null ? null : [Math.min(st.mark, p), Math.max(st.mark, p)]);
    switch (chord) {
      case 'C-a': set(text, 0); return true;
      case 'C-e': set(text, text.length); return true;
      case 'M-<': set(text, 0); return true;
      case 'M->': set(text, text.length); return true;
      case 'C-f': if (p >= text.length) return fail('End of buffer'); set(text, p + 1); return true;
      case 'C-b': if (p <= 0) return fail('Beginning of buffer'); set(text, p - 1); return true;
      case 'M-f': set(text, forwardWord(text, p)); return true;
      case 'M-b': set(text, backwardWord(text, p)); return true;
      case 'C-d': return edit(deleteChar(text, p));
      case 'M-d': return edit(killWord(text, p), { kill: true });
      case 'M-DEL': return edit(killWord(text, p, -1), { kill: true });
      case 'C-k': return edit(killLines(text, p), { kill: true });
      case 'C-t': return edit(transposeChars(text, p));
      case 'M-t': return edit(transposeWords(text, p));
      case 'M-u': return edit(caseWords(text, p, 1, 'up'));
      case 'M-l': return edit(caseWords(text, p, 1, 'down'));
      case 'M-c': return edit(caseWords(text, p, 1, 'cap'));
      case 'C-SPC': st.mark = p; say('Mark set'); return true;
      case 'C-w': {
        const r = region();
        if (!r) return fail(NO_REGION);
        killRing.kill(text.slice(r[0], r[1]), { append: st.wasKill });
        st.lastKill = true;
        st.mark = null;
        set(text.slice(0, r[0]) + text.slice(r[1]), r[0]);
        return true;
      }
      case 'M-w': {
        const r = region();
        if (!r) return fail(NO_REGION);
        killRing.kill(text.slice(r[0], r[1]));
        st.mark = null;
        say('Copied');
        return true;
      }
      case 'C-y': {
        const s = killRing.get(0);
        if (s === undefined) return fail('Kill ring is empty');
        st.yank = { from: p, to: p + s.length, k: 0, live: true };
        st.mark = p;
        set(text.slice(0, p) + s + text.slice(p), p + s.length);
        return true;
      }
      case 'M-y': {
        if (!st.wasYank) return fail('Previous command was not a yank');
        const k = (st.yank.k + 1) % killRing.size();
        const s = killRing.get(k);
        st.yank = { from: st.yank.from, to: st.yank.from + s.length, k, live: true };
        set(text.slice(0, st.yank.from) + s + text.slice(p), st.yank.to);
        return true;
      }
      default: return false;
    }
  };
}
