// Query replace as Emacs does it: the search string, the replacement, the answers y n ! . q ^ (and SPC, DEL, RET), the case of the
// replacement following the case of each match, and the escapes \& \N \# \\ in a regexp replacement. No DOM here.
// Written from the Emacs manual's description and from observed Emacs results; no Emacs source was read.

import { emacsRegexp, hasUpper } from './regexp.js';

const escapeLiteral = (s) => s.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');

/** The replacement text for one match: \& is the whole match, \N a group, \# the count so far, \\ a backslash. */
export function expand(template, match, count) {
  let out = '';
  for (let i = 0; i < template.length; i++) {
    const c = template[i];
    if (c !== '\\') { out += c; continue; }
    const d = template[++i];
    if (d === undefined) throw new Error('Trailing backslash in the replacement');
    if (d === '&') out += match[0];
    else if (/[0-9]/.test(d)) { if (Number(d) >= match.length) throw new Error('Invalid use of \\ in replacement text'); out += match[Number(d)] ?? ''; }
    else if (d === '#') out += String(count);
    else if (d === '\\') out += '\\';
    else throw new Error('Invalid use of \\ in replacement text');
  }
  return out;
}

/** Follows the case of the text that was found: all capitals give capitals; a capital at the start of each word capitalizes each word. */
export function followCase(replacement, found) {
  if (!/\p{L}/u.test(found)) return replacement;
  const multiLetter = (found.match(/\p{L}/gu) ?? []).length > 1;
  if (!/\p{Ll}/u.test(found) && multiLetter) return replacement.toUpperCase();
  const words = found.match(/\p{L}[\p{L}\p{N}]*/gu) ?? [];
  if (words.every((w) => /^\p{Lu}/u.test(w) && !/\p{Lu}/u.test(w.slice(1)))) return replacement.replace(/\p{L}[\p{L}\p{N}]*/gu, (w) => w[0].toUpperCase() + w.slice(1));
  return replacement;
}

/** Whether a regexp replacement has \?, which asks for the replacement at each match. */
export const asksEach = (template) => /^(?:[^\\]|\\[^?])*\\\?/.test(template);

/**
 * Starts a replace from `at`, up to `end` when there is one (a region). `words` takes whole words only (C-u), `back` goes backward (C-u -). `regexp` means from is an Emacs regexp and to may use \& \N \#.
 * Answers go to `answer(key)`: 'y' or ' ' replaces this match, 'n' or DEL skips it, '!' replaces all that are left, ',' replaces it and stays,
 * '.' replaces this one and stops, 'q' or RET stops, '^' goes back to the match before (a replaced one stays replaced), 'u' undoes the last replacement
 * and goes back to it, 'U' undoes them all (conformance 0.1.262 t00546 to t00695). `say` is what an answer has to say, `shown` what the match would become.
 * `edit(to, exact)` takes a new replacement, uses it on this match (`exact`: in the case it is written in) and goes on; `replaceWith(t, key)` answers `key` with `t` for this
 * match only; `cut()` deletes the match, and `resume(text)` asks about the same place again after the text was edited by hand (conformance 0.1.266 v1009, v1014).
 */
export function startReplace(text, { from, to, regexp = false, at = 0, end = null, words = false, back = false }) {
  const fold = !hasUpper(from);
  const re = regexp ? emacsRegexp(from, fold) : new RegExp(escapeLiteral(from), `gmu${fold ? 'i' : ''}`);
  const whole = (m) => !words || !(/[\p{L}\p{N}]/u.test(s.text[m.index - 1] ?? ' ') || /[\p{L}\p{N}]/u.test(s.text[m.index + m[0].length] ?? ' '));
  const s = { text, match: null, count: 0, point: at, done: false, say: null, shown: '', to };
  let pos = back && end !== null ? end : at;
  let found = null;
  let was = null; // the text that the match shown had before it was replaced; null while it is not
  let seen = []; // the matches answered so far, the last one last: { from the start or, going backward, from the end; length; found; was }
  let empty = null; // where an empty match was answered last
  const left = end === null ? null : text.length - end; // what is after the region stays
  /** Backward: the last match that ends at or before `pos`, no further back than where the region starts. */
  const findBack = () => {
    found = null;
    const low = end === null ? 0 : at;
    re.lastIndex = low;
    for (let m = re.exec(s.text); m && m.index + m[0].length <= pos; m = re.exec(s.text)) { if (whole(m)) found = m; re.lastIndex = m.index + 1; }
  };
  const findOn = () => {
    re.lastIndex = pos;
    found = re.exec(s.text);
    while (found && !whole(found)) { re.lastIndex = found.index + 1; found = re.exec(s.text); }
    if (found && found[0] === '' && found.index === pos && empty === pos) { re.lastIndex = pos + 1; found = re.exec(s.text); }
    if (found && left !== null && found.index + found[0].length > s.text.length - left) found = null;
  };
  const turned = (exact = false) => { const r = regexp ? expand(s.to, found, s.count) : s.to; return fold && !exact ? followCase(r, found[0]) : r; };
  const place = (start, stop) => { s.match = { start, end: stop }; s.point = back ? start : stop; s.shown = s.to; if (was === null) try { s.shown = turned(); } catch { /* an escape that is wrong is reported when it is used */ } };
  const find = () => {
    was = null;
    if (back) findBack(); else findOn();
    if (!found) { s.match = null; s.done = true; return; }
    place(found.index, found.index + found[0].length);
  };
  const replace = (r) => {
    s.text = s.text.slice(0, s.match.start) + r + s.text.slice(s.match.end);
    if (was === null) { was = found[0]; s.count++; }
    s.match = { start: s.match.start, end: s.match.start + r.length };
    s.point = back ? s.match.start : s.match.end;
  };
  /** Leaves the match shown for the next one. */
  const next = () => {
    const size = s.match.end - s.match.start;
    seen.push({ at: back ? s.text.length - s.match.start : s.match.start, size, found, was });
    pos = back ? s.match.start : s.match.end;
    if (found[0] === '') { empty = back ? null : pos; if (back || size === 0) pos += back ? -1 : 1; }
    find();
  };
  const goBack = () => { const h = seen.pop(); found = h.found; was = h.was; const start = back ? s.text.length - h.at : h.at; place(start, start + h.size); };
  const undo = () => { const old = was; was = null; s.text = s.text.slice(0, s.match.start) + old + s.text.slice(s.match.end); s.count = Math.max(0, s.count - 1); place(s.match.start, s.match.start + old.length); };
  const go = (key, r) => {
    s.say = null;
    if (s.done) return;
    if (key === 'y' || key === ' ') { if (was === null) replace(r()); next(); }
    else if (key === 'n' || key === 'Backspace' || key === 'Delete') next();
    else if (key === ',') { if (was === null) replace(r()); }
    else if (key === '!') { while (!s.done) { if (was === null) replace(r()); next(); } }
    else if (key === '.') { if (was === null) replace(r()); s.match = null; s.done = true; }
    else if (key === 'q' || key === 'Enter') s.done = true;
    else if (key === '^') { if (seen.length) goBack(); else s.say = 'No previous match'; }
    else if (key === 'u' || key === 'U') {
      const hits = seen.filter((h) => h.was !== null).length + (was === null ? 0 : 1);
      if (!hits) { s.say = 'Nothing to undo'; return; }
      for (let n = key === 'u' ? 1 : hits; n > 0; n--) { while (was === null) goBack(); undo(); }
      s.say = `Undid ${key === 'u' ? 1 : hits} replacement${key === 'u' || hits === 1 ? '' : 's'}`;
    }
  };
  s.answer = (key) => go(key, turned);
  s.replaceWith = (t, key = 'y') => go(key, () => t);
  s.edit = (t, exact = false) => { s.to = t; if (s.done) return; replace(turned(exact)); next(); };
  s.cut = () => { const fresh = was === null; replace(''); if (fresh) s.count--; }; // it is dealt with, but it is no replacement
  s.resume = (t) => {
    const old = s.text;
    let same = 0; // where the text begins to differ
    while (same < old.length && same < t.length && old[same] === t[same]) same++;
    const grown = t.length - old.length;
    s.text = t;
    let { start, end: stop } = s.match;
    if (same < start) start = Math.max(0, start + grown);
    if (same <= stop) stop = Math.max(start, stop + grown); // what was typed at the match is a part of it
    if (was === null) { found = Object.assign([...found], { index: start, groups: found.groups }); found[0] = t.slice(start, stop); }
    place(start, stop);
  };
  find();
  return s;
}
