// The macro editing buffer: a keyboard macro written one command per line with the command each key runs after ";;", and read back.
// Written from the buffer text Emacs 30.1 gave in conformance 0.1.164, 0.1.177, 0.1.183 and 0.1.266 (header, "Command:", "Key:", "Macro:", repeated keys as "2*C-f", words outside Org, the ways a key can be written); no Emacs source was read.

export const HEADER = ';; Keyboard Macro Editor.  Press C-c C-c to finish; press C-x k RET to cancel.';

const typed = (c) => (c === ' ' ? 'SPC' : c === '\n' ? 'RET' : c === '\t' ? 'TAB' : c);
const SPECIAL = new Set(['SPC', 'RET', 'TAB', 'DEL', 'ESC', 'LFD', 'NUL']);
/** A key that types itself. */
const isLetter = (k) => [...k].length === 1;

/**
 * One key (or key sequence) per entry: the units a macro's steps are written as. `step` is the index of the step the unit came from.
 * A step { k: 'keys', keys } holds what was typed at a question.
 */
export function unitsOf(steps) {
  const out = [];
  const add = (key, step) => out.push({ key, step });
  steps.forEach((s, i) => {
    if (s.k === 'chords') add(s.chords.join(' '), i);
    else if (s.k === 'keys') for (const key of s.keys) add(key, i);
    else if (s.k === 'nav') add(s.chord, i);
    else if (s.k === 'ins') for (const c of s.text) add(typed(c), i);
    else if (s.k === 'del') for (let n = 0; n < Math.abs(s.n); n++) add(s.n < 0 ? 'DEL' : '<deletechar>', i);
    else if (s.k === 'fn') add(s.name === 'newline' ? 'RET' : 'M-RET', i);
    else if (s.k === 'cmd') { add('M-x', i); for (const c of s.name) add(typed(c), i); add('RET', i); }
  });
  return out;
}

const PREFIX = new Set(['C-x', 'C-c', 'C-h', 'M-s', 'M-s h', 'M-g']);
/** A word that would be read as something else than its letters is written letter by letter. */
const readsAsWord = (w) => !SPECIAL.has(w) && !/^(?:\d+\*.|[CMSsHA]-.|<.+>$|\^.$|REM$|;;)/.test(w);

/**
 * The commands of a macro as they are written: { text, keys, n, name }. A number after C-u belongs to the command it is for. With `words` (outside Org) the letters typed one after
 * the other are one word and M-x with its name is <<name>>; in Org each letter runs Org's own command and has a line of its own.
 */
function commandsOf(steps, commandFor, words) {
  const keys = [];
  for (const { key } of unitsOf(steps)) { if (PREFIX.has(keys.at(-1))) keys.push(`${keys.pop()} ${key}`); else keys.push(key); } // a key typed in two parts, as M-s w in a search
  const out = [];
  for (let i = 0; i < keys.length;) {
    let lead = '';
    while (keys[i] === 'C-u') {
      lead += 'C-u ';
      i++;
      let digits = '';
      while (/^(?:\d|-)$/.test(keys[i] ?? '') && (keys[i] !== '-' || digits === '')) digits += keys[i++];
      if (digits) lead += `${digits} `;
    }
    if (i >= keys.length) { out.push({ text: lead.trim(), name: commandFor('C-u') }); break; }
    const key = keys[i];
    if (words && key === 'M-x') {
      const end = keys.indexOf('RET', i);
      const name = keys.slice(i + 1, end < 0 ? i + 1 : end);
      if (name.length && name.every(isLetter) && commandFor(`<<${name.join('')}>>`)) { out.push({ text: `${lead}<<${name.join('')}>>`, name: name.join('') }); i = end + 1; continue; }
    }
    if (words && !lead && isLetter(key)) {
      let n = 1;
      while (i + n < keys.length && isLetter(keys[i + n])) n++;
      const word = keys.slice(i, i + n).join('');
      if (n > 1 && !readsAsWord(word)) { for (const c of keys.slice(i, i + n)) out.push({ text: c, name: commandFor(c) }); i += n; continue; }
      if (n > 1) { out.push({ text: word, name: `${commandFor(key)} * ${n}` }); i += n; continue; }
    }
    let n = 1;
    if (!lead) while (keys[i + n] === key) n++;
    out.push({ text: `${lead}${n > 1 ? `${n}*` : ''}${key}`, name: commandFor(key) });
    i += n;
  }
  return out;
}

/** The keys of a macro on one line, as the messages about macros show them: "C-s f 2*o RET !". */
export const keysText = (steps, commandFor = () => '', words = false) => commandsOf(steps, commandFor, words).map((c) => c.text).join(' ');

/** The names of the commands stand in one column. */
const line = (text, name) => `${text}${name ? `${'\t'.repeat(Math.max(1, 3 - Math.floor(text.length / 8)))};; ${name}` : ''}`;

/** The text of the editing buffer. `commandFor(key)` names the command a key runs ('' for none). */
export function formatEdit(steps, commandFor, command = 'last-kbd-macro', { words = false } = {}) {
  return `${HEADER}\n;; Original keys: ${keysText(steps, commandFor, words)}\n\nCommand: ${command}\nKey: none\n\nMacro:\n\n${commandsOf(steps, commandFor, words).map((c) => `${line(c.text, c.name)}\n`).join('')}`;
}

const KEY = /^(?:[CMSsHA]-)*(?:<[^<>\s]+>|RET|SPC|TAB|DEL|ESC|LFD|NUL|[^\s])$/;

/** A key or key sequence as typed in a question ("C-c a", "M-f"): its keys, or an error for a word that is not a key. */
export function parseKeys(text) {
  const keys = text.trim().split(/\s+/).filter(Boolean);
  if (keys.length === 0) throw new Error('No key given');
  for (const k of keys) if (!KEY.test(k)) throw new Error(`Invalid key: ${k}`);
  return keys;
}

/** The line C-c C-q adds to the editing buffer for a key (or key sequence): the key, then the command it runs after ";;". */
export const keyLine = (key, name) => `${line(key, name)}\n`;

const SAME = { LFD: 'C-j', NUL: 'C-SPC', '<return>': 'RET', '<tab>': 'TAB', '<backspace>': 'DEL', '<escape>': 'ESC', '<delete>': '<deletechar>', 'C-<right>': 'M-f', 'C-<left>': 'M-b' };
/** The keys a word stands for: one key as it is written, or else the letters of the word. */
function keysOfWord(word) {
  if (SAME[word]) return [SAME[word]];
  const run = /^<<(.+)>>$/.exec(word);
  if (run) return ['M-x', ...run[1], 'RET'];
  if (SPECIAL.has(word) || /^<[^<>\s]+>$/.test(word)) return [word];
  const control = /^\^(.)$/.exec(word);
  if (control) return [`C-${control[1].toLowerCase()}`];
  const held = /^((?:[CMSsHA]-)+)(.+)$/.exec(word);
  if (held) {
    if (KEY.test(word)) return [word];
    throw new Error(`${held[1]} must prefix a single character, not ${held[2]}`);
  }
  return [...word];
}

/** Reads the editing buffer: the command and key it names and the key tokens of the macro. Throws on a token that is not a key. */
export function parseEdit(text) {
  const out = { command: 'last-kbd-macro', key: 'none', tokens: [] };
  let inMacro = false;
  for (const raw of text.split('\n')) {
    const l = raw.replace(/(^|\s);;.*$/, '').trim();
    if (l === '') continue;
    if (!inMacro) {
      const m = /^(Command|Key):\s*(.*)$/.exec(l);
      if (m) out[m[1].toLowerCase()] = m[2].trim();
      else if (l === 'Macro:') inMacro = true;
      continue;
    }
    let meta = false; // ESC before a key is M-
    for (const word of l.split(/\s+/)) {
      if (word === 'REM') break;
      const m = /^(\d+)\*(.+)$/.exec(word);
      let keys = keysOfWord(m ? m[2] : word);
      if (meta) { keys = [keys[0].startsWith('C-') ? `C-M-${keys[0].slice(2)}` : `M-${keys[0]}`, ...keys.slice(1)]; meta = false; }
      if (!m && keys.length === 1 && keys[0] === 'ESC') { meta = true; continue; }
      for (let n = m ? Number(m[1]) : 1; n > 0; n--) out.tokens.push(...keys);
    }
    if (meta) out.tokens.push('ESC');
  }
  return out;
}

const NAV = new Set(['<left>', '<right>', '<up>', '<down>']);

/**
 * The steps of a macro from its key tokens. `press(chord)` follows a key through the key table ('prefix', 'run' or 'none') and `reset()` forgets a half-typed sequence.
 * A question that opens while the macro plays takes the steps that come next. `before` is the steps the macro had: a key keeps the answers that are not in the text
 * (a passphrase, what was chosen in a sheet).
 */
export function stepsOf(tokens, { press, reset }, before = []) {
  const steps = [];
  const plain = (c) => (c === 'SPC' ? ' ' : c === 'TAB' ? '\t' : c.length === 1 ? c : null);
  const ins = (text) => { const last = steps.at(-1); if (last?.k === 'ins') last.text += text; else steps.push({ k: 'ins', text }); };
  let seq = [];
  const flush = () => { if (seq.length > 0) steps.push({ k: 'chords', chords: seq }); seq = []; reset(); };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (seq.length === 0 && t === 'M-x') {
      const end = tokens.indexOf('RET', i + 1);
      const name = tokens.slice(i + 1, end < 0 ? i + 1 : end);
      if (name.length > 0 && name.every((c) => c.length === 1)) { steps.push({ k: 'cmd', name: name.join('') }); i = end; continue; }
    }
    if (seq.length === 0 && (t === 'DEL' || t === '<deletechar>' || t === 'RET' || t === 'M-RET' || NAV.has(t))) { // the keys the editor handles itself
      if (t === 'DEL') steps.push({ k: 'del', n: -1 });
      else if (t === '<deletechar>') steps.push({ k: 'del', n: 1 });
      else if (t === 'RET') steps.push({ k: 'fn', name: 'newline' });
      else if (t === 'M-RET') steps.push({ k: 'fn', name: 'item-newline' });
      else steps.push({ k: 'nav', chord: t });
      continue;
    }
    if (seq.length === 0 && t !== 'TAB' && plain(t) !== null) { ins(plain(t)); continue; }
    const r = press(t);
    if (r === 'prefix') { seq.push(t); continue; }
    seq.push(t);
    flush();
  }
  flush();
  const sig = (s) => (s.k === 'chords' ? s.chords.join(' ') : s.k === 'cmd' ? `M-x ${s.name}` : null);
  let from = 0;
  for (const s of steps) {
    const key = sig(s);
    if (key === null) continue;
    const at = before.findIndex((b, j) => j >= from && sig(b) === key);
    if (at < 0) continue;
    if (before[at].answers) s.answers = [...before[at].answers];
    from = at + 1;
  }
  return steps;
}

/** The steps of a macro one key at a time, for step-editing: typed text by letter, repeated deletions apart, and the keys typed at a question. */
export const singleSteps = (steps) => steps.flatMap((s) => (s.k === 'ins' ? [...s.text].map((c) => ({ ...s, text: c })) : s.k === 'keys' ? s.keys.map((k) => ({ k: 'keys', keys: [k] }))
  : s.k === 'del' ? Array.from({ length: Math.abs(s.n) }, () => ({ ...s, n: Math.sign(s.n) })) : [s]));

/** The reverse: letters typed in a row are one step again, and so are the keys typed at a question. */
export function joinSteps(steps) {
  const out = [];
  for (const s of steps) {
    const last = out.at(-1);
    if (s.k === 'ins' && last?.k === 'ins') last.text += s.text;
    else if (s.k === 'keys' && last?.k === 'keys') last.keys.push(...s.keys);
    else out.push(s.k === 'keys' ? { k: 'keys', keys: [...s.keys] } : { ...s });
  }
  return out;
}
