// The macro editing buffer: a keyboard macro written one key per line with the command each key runs after ";;", and read back.
// Written from the buffer text Emacs 30.1 gave in conformance 0.1.164 (header, "Command:", "Key:", "Macro:", repeated keys as "2*C-f"); no Emacs source was read.

export const HEADER = ';; Keyboard Macro Editor.  Press C-c C-c to finish; press C-x k RET to cancel.';

const typed = (c) => (c === ' ' ? 'SPC' : c === '\n' ? 'RET' : c === '\t' ? 'TAB' : c);
/**
 * The keys that give an answer kept in a step: a text is typed and ends with RET, { key, value } is one key, { keys } are those of a search or a query replace,
 * and { secret, value } (a passphrase) shows nothing.
 */
export const answerKeys = (a) => (typeof a === 'string' ? [...[...a].map(typed), 'RET'] : a.keys ?? (a.key !== undefined ? [a.key] : []));

/** One key (or key sequence) per entry: the units a macro's steps are written as. `step` is the index of the step the unit came from. */
export function unitsOf(steps) {
  const out = [];
  const add = (key, step) => out.push({ key, step });
  steps.forEach((s, i) => {
    if (s.k === 'chords') add(s.chords.join(' '), i);
    else if (s.k === 'nav') add(s.chord, i);
    else if (s.k === 'ins') for (const c of s.text) add(typed(c), i);
    else if (s.k === 'del') for (let n = 0; n < Math.abs(s.n); n++) add(s.n < 0 ? 'DEL' : '<deletechar>', i);
    else if (s.k === 'fn') add(s.name === 'newline' ? 'RET' : 'M-RET', i);
    else if (s.k === 'cmd') { add('M-x', i); for (const c of s.name) add(typed(c), i); add('RET', i); }
    for (const a of s.answers ?? []) for (const key of answerKeys(a)) add(key, i);
  });
  return out;
}

/** The text of the editing buffer. `commandFor(key)` names the command a key runs ('' for none). */
export function formatEdit(steps, commandFor, command = 'last-kbd-macro') {
  const units = unitsOf(steps);
  const lines = [];
  for (let i = 0; i < units.length;) {
    let n = 1;
    while (i + n < units.length && units[i + n].key === units[i].key) n++;
    const key = units[i].key;
    const name = commandFor(key);
    lines.push(`${n > 1 ? `${n}*` : ''}${key}${name ? `\t\t\t;; ${name}` : ''}`);
    i += n;
  }
  // Emacs writes each run of the same key as N*key on the Original keys line (conformance 0.1.183: "2*C-f 2*a C-f", "a 2*RET", "2*M-x y"); other keys one after the other
  const original = [];
  for (let i = 0; i < units.length;) {
    let n = 1;
    while (i + n < units.length && units[i + n].key === units[i].key) n++;
    original.push(n > 1 ? `${n}*${units[i].key}` : units[i].key);
    i += n;
  }
  return `${HEADER}\n;; Original keys: ${original.join(' ')}\n\nCommand: ${command}\nKey: none\n\nMacro:\n\n${lines.map((l) => `${l}\n`).join('')}`;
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
export const keyLine = (key, name) => `${key}${name ? `\t\t\t;; ${name}` : ''}\n`;

/** Reads the editing buffer: the command and key it names and the key tokens of the macro. Throws on a token that is not a key. */
export function parseEdit(text) {
  const out = { command: 'last-kbd-macro', key: 'none', tokens: [] };
  let inMacro = false;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/;;.*$/, '').trim();
    if (line === '') continue;
    if (!inMacro) {
      const m = /^(Command|Key):\s*(.*)$/.exec(line);
      if (m) out[m[1].toLowerCase()] = m[2].trim();
      else if (line === 'Macro:') inMacro = true;
      continue;
    }
    for (const word of line.split(/\s+/)) {
      const m = /^(\d+)\*(.+)$/.exec(word);
      const token = m ? m[2] : word;
      if (!KEY.test(token)) throw new Error(`Invalid key: ${token}`);
      for (let n = m ? Number(m[1]) : 1; n > 0; n--) out.tokens.push(token);
    }
  }
  return out;
}

const NAV = new Set(['<left>', '<right>', '<up>', '<down>']);

/** The answers that begin at token i, in the form the old ones have, and the token after them; null when the keys there do not have it. */
function readAnswers(old, tokens, i) {
  const answers = [];
  let at = i;
  for (const a of old) {
    if (typeof a === 'string') {
      let text = '';
      while (tokens[at] === 'SPC' || (tokens[at] ?? '').length === 1) { text += tokens[at] === 'SPC' ? ' ' : tokens[at]; at++; }
      if (tokens[at++] !== 'RET') return null;
      answers.push(text);
    } else if (a.keys) {
      let n = a.keys.length;
      if (a.keys.some((k, m) => tokens[at + m] !== k)) { // another text in a search that RET ends
        n = tokens.indexOf('RET', at) - at + 1;
        const own = (k) => [...k].length === 1 || ['RET', 'SPC', 'DEL', 'C-s', 'C-r', 'C-w'].includes(k) || a.keys.includes(k);
        if (a.keys.at(-1) !== 'RET' || n < 1 || !tokens.slice(at, at + n).every(own)) return null;
      }
      answers.push({ keys: tokens.slice(at, at + n) });
      at += n;
    } else if (a.key !== undefined) {
      const t = tokens[at++];
      if (t === a.key) answers.push({ ...a });
      else if (a.value === a.key && t?.length === 1) answers.push({ key: t, value: t });
      else return null;
    } else answers.push({ ...a });
  }
  return { answers, next: at };
}

/**
 * The steps of a macro from its key tokens. `press(chord)` follows a key through the key table ('prefix', 'run' or 'none') and `reset()` forgets a half-typed sequence.
 * `before` is the steps the macro had: the keys after one that asked a question are read as its answers where they have the same form. Otherwise they are steps of their own,
 * and a question that opens while the macro plays takes them.
 */
export function stepsOf(tokens, { press, reset }, before = []) {
  const steps = [];
  const plain = (c) => (c === 'SPC' ? ' ' : c === 'TAB' ? '\t' : c.length === 1 ? c : null);
  const ins = (text) => { const last = steps.at(-1); if (last?.k === 'ins') last.text += text; else steps.push({ k: 'ins', text }); };
  let seq = [];
  // The step of `before` with the same key, from the one after the last that was found
  const sig = (s) => (s.k === 'chords' ? (s.chords.join(' ') === 'M-x' && typeof s.answers?.[0] === 'string' ? `M-x ${s.answers[0]}` : s.chords.join(' ')) : s.k === 'cmd' ? `M-x ${s.name}` : null);
  let from = 0;
  let i = 0;
  const push = (s) => {
    steps.push(s);
    const key = sig(s);
    const at = before.findIndex((b, j) => j >= from && sig(b) === key);
    if (at < 0) return;
    from = at + 1;
    const old = before[at].k === 'chords' && s.k === 'cmd' ? before[at].answers.slice(1) : before[at].answers ?? [];
    const read = old.length ? readAnswers(old, tokens, i + 1) : null;
    if (read) { s.answers = read.answers; i = read.next - 1; }
  };
  const flush = () => { if (seq.length > 0) push({ k: 'chords', chords: seq }); seq = []; reset(); };
  for (i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (seq.length === 0 && t === 'M-x') {
      const end = tokens.indexOf('RET', i + 1);
      const name = tokens.slice(i + 1, end < 0 ? i + 1 : end).map(plain);
      if (end > 0 && name.length > 0 && name.every((c) => c !== null)) { i = end; push({ k: 'cmd', name: name.join('') }); continue; }
    }
    if (seq.length === 0 && (t === 'DEL' || t === '<deletechar>' || t === 'RET' || t === 'M-RET' || NAV.has(t))) { // the keys the editor handles itself
      if (t === 'DEL') steps.push({ k: 'del', n: -1 });
      else if (t === '<deletechar>') steps.push({ k: 'del', n: 1 });
      else if (t === 'RET') steps.push({ k: 'fn', name: 'newline' });
      else if (t === 'M-RET') steps.push({ k: 'fn', name: 'item-newline' });
      else steps.push({ k: 'nav', chord: t });
      continue;
    }
    const r = press(t);
    if (r === 'prefix') { seq.push(t); continue; }
    if (r === 'run') { seq.push(t); flush(); continue; }
    if (seq.length > 0) { seq.push(t); flush(); continue; }
    if (plain(t) !== null && t !== 'TAB') ins(plain(t));
    else steps.push({ k: 'chords', chords: [t] });
  }
  flush();
  return steps;
}

/** The steps of a macro one key at a time, for step-editing: typed text by letter, repeated deletions apart. */
export const singleSteps = (steps) => steps.flatMap((s) => (s.k === 'ins' ? [...s.text].map((c) => ({ ...s, text: c })) : s.k === 'del' ? Array.from({ length: Math.abs(s.n) }, () => ({ ...s, n: Math.sign(s.n) })) : [s]));

/** The reverse: letters typed in a row are one step again. */
export function joinSteps(steps) {
  const out = [];
  for (const s of steps) { const last = out.at(-1); if (s.k === 'ins' && last?.k === 'ins' && !last.answers && !s.answers) last.text += s.text; else out.push({ ...s }); }
  return out;
}
