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
  const stateOf = (input) => { if (!states.has(input)) states.set(input, { mark: null, lastKill: false, wasKill: false, yank: null, wasYank: false, undo: [], undoAt: null, active: false, prefix: false, typing: false, arg: null, quote: null }); return states.get(input); };

  const put = (input, text, at) => {
    if ('search' in input.dataset) text = text.replaceAll('\n', '␊'); // the field has one line, and a line break shows as this
    const changed = text !== input.value;
    input.value = text;
    input.setSelectionRange(at, at);
    if (changed) input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const type = (input, s) => { const p = input.selectionStart ?? input.value.length; put(input, input.value.slice(0, p) + s + input.value.slice(input.selectionEnd ?? p), p + s.length); };
  /** Keeps the text as it is before a key, for undo; letters typed in a row are one step. */
  const keep = (st, input) => { if (st.undo.at(-1)?.text !== input.value) st.undo.push({ text: input.value, at: input.selectionStart ?? input.value.length }); };
  const REPEATS = new Set(['C-f', 'C-b', 'M-f', 'M-b', 'C-d', 'M-d', 'M-DEL', 'C-t', 'M-t']);
  const BACK = { 'C-f': 'C-b', 'C-b': 'C-f', 'M-f': 'M-b', 'M-b': 'M-f', 'M-d': 'M-DEL', 'M-DEL': 'M-d' };

  /** The keys that wait for another one, and undo; null when the key is not one of these. */
  function first(e, input, st, chord) {
    const say1 = (text) => { say(text); return true; };
    const plain = !e.ctrlKey && !e.altKey && !e.metaKey && [...e.key].length === 1 ? e.key : null;
    if (st.quote !== null) { // C-q: the next key as it is, or up to three octal digits that RET or another key ends
      if (plain && /^[0-7]$/.test(plain)) { st.quote += plain; if (st.quote.length === 3) { const code = parseInt(st.quote, 8); st.quote = null; type(input, String.fromCodePoint(code)); } return true; }
      const digits = st.quote;
      st.quote = null;
      if (digits !== '') { type(input, String.fromCodePoint(parseInt(digits, 8))); return e.key === 'Enter' ? true : null; }
      if (e.ctrlKey && /^[a-z@[\\\]^_]$/i.test(e.key)) type(input, String.fromCharCode(e.key.toUpperCase().charCodeAt(0) & 31));
      else if (plain) type(input, plain);
      else if (e.key === 'Tab') type(input, '\t');
      return true;
    }
    // C-x is a prefix in the field when nothing is selected (with a selection it cuts, as anywhere on a keyboard): C-x h takes the whole answer, C-x C-x swaps cursor and mark. A search keeps C-x as cut
    if (st.prefix) {
      st.prefix = false;
      const end = input.value.length; const p = input.selectionStart ?? end;
      if (chord === null && plain === 'h') { st.mark = end; st.active = true; input.setSelectionRange(0, 0); return say1('Mark set'); }
      if (chord === 'C-x') {
        if (st.mark === null) { beep(); return say1('No mark set in this buffer'); }
        const to = Math.min(st.mark, end); st.mark = p; st.active = true; input.setSelectionRange(to, to); return say1('');
      }
      beep();
      return say1(`C-x ${chord ?? plain ?? e.key} is undefined`);
    }
    if (chord === 'C-x' && !('search' in input.dataset) && input.selectionStart === input.selectionEnd) { st.prefix = true; return say1('C-x-'); }
    if (chord === 'C-q') { st.quote = ''; return say1('C-q-'); }
    if (chord === 'C-u') { st.arg = st.arg === null ? { n: 4, digits: '', sign: 1 } : { ...st.arg, n: st.arg.digits === '' ? st.arg.n * 4 : st.arg.n }; return say1(`C-u ${st.arg.digits}-`); }
    if (st.arg !== null && plain && (/^[0-9]$/.test(plain) || (plain === '-' && st.arg.digits === ''))) {
      if (plain === '-') st.arg = { n: 1, digits: '', sign: -1 }; else { const digits = st.arg.digits + plain; st.arg = { n: Number(digits), digits, sign: st.arg.sign }; }
      return say1(`C-u ${st.arg.sign < 0 ? '-' : ''}${st.arg.digits}-`);
    }
    if (chord === 'C-/' || chord === 'C-_') return undo(input, st);
    return null;
  }
  function undo(input, st) {
    if (st.undoAt === null) { keep(st, input); st.undoAt = st.undo.length - 1; }
    if (st.undoAt === 0) { say('No further undo information'); beep(); return true; }
    st.undoAt--;
    const u = st.undo[st.undoAt];
    st.undoing = true;
    put(input, u.text, u.at);
    return true;
  }

  function handle(e, input) {
    if (MODIFIERS.has(e.key) || !enabled()) return false;
    const st = stateOf(input);
    const chord = chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey || e.metaKey, shift: e.shiftKey });
    const letter = !e.ctrlKey && !e.altKey && !e.metaKey && [...e.key].length === 1;
    const chain = st.undoAt !== null;
    st.undoing = false;
    if (!chain && !(letter && st.typing)) keep(st, input);
    const waited = first(e, input, st, chord);
    if (chain && !st.undoing) { st.undoAt = null; }
    if (waited !== null) { st.typing = false; return waited; }
    if (chain) keep(st, input); // another key ends the undoing, and what was undone can be undone again
    st.typing = letter;
    const n = st.arg === null ? null : st.arg.n * st.arg.sign;
    st.arg = null;
    if (n !== null && letter) { if (n > 0) type(input, e.key.repeat(n)); return true; }
    if (n !== null && REPEATS.has(chord) && (n > 0 || BACK[chord])) { const key = n > 0 ? chord : BACK[chord]; for (let i = 0; i < Math.abs(n); i++) if (!once(e, input, key)) return false; return true; }
    return once(e, input, chord);
  }
  /** Whether the field is in the middle of C-q or C-u, so the next key belongs to it. */
  handle.waiting = (input) => { const st = states.get(input); return !!st && enabled() && (st.quote !== null || st.arg !== null || st.prefix); };
  /** Whether C-q waits for the character to type. */
  handle.quoting = (input) => enabled() && (states.get(input)?.quote ?? null) !== null;
  /** Whether C-x waits for its second key, and whether C-u waits for more of its number. */
  handle.prefixed = (input) => enabled() && !!states.get(input)?.prefix;
  handle.counting = (input) => enabled() && (states.get(input)?.arg ?? null) !== null;
  /** The C-u typed in the field, for a command that runs outside it: null, { list: n } or { num: n }. It is used up. */
  handle.takeArg = (input) => { const st = states.get(input); const a = st?.arg ?? null; if (a) st.arg = null; return a === null ? null : a.digits === '' && a.sign > 0 ? { list: a.n } : { num: a.n * a.sign }; };
  return handle;

  /** One editing key. */
  function once(e, input, chord) {
    const st = stateOf(input);
    st.wasKill = st.lastKill;
    st.wasYank = st.yank !== null && st.yank.live;
    st.lastKill = false;
    if (st.yank) st.yank.live = false;
    const active = st.active;
    if (!/^(?:[CM]-[abef]|M-[<>])$/.test(chord ?? '')) st.active = false; // moving keeps the region
    if (!chord) return false;
    const text = input.value;
    const p = input.selectionStart ?? text.length;
    const set = (t, at) => put(input, t, at);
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
      case 'C-SPC': st.mark = p; st.active = true; say('Mark set'); return true;
      case 'DEL': { // an active region goes as a whole
        const r = active ? region() : null;
        if (!r || r[0] === r[1]) return false;
        st.mark = null;
        set(text.slice(0, r[0]) + text.slice(r[1]), r[0]);
        return true;
      }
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
  }
}
