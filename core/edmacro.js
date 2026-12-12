// The macro editing buffer: a keyboard macro written one key per line with the command each key runs after ";;", and read back.
// Written from the buffer text Emacs 30.1 gave in conformance 0.1.164 (header, "Command:", "Key:", "Macro:", repeated keys as "2*C-f"); no Emacs source was read.

export const HEADER = ';; Keyboard Macro Editor.  Press C-c C-c to finish; press C-x k RET to cancel.';

/** One key (or key sequence) per entry: the units a macro's steps are written as. `step` is the index of the step the unit came from. */
export function unitsOf(steps) {
  const out = [];
  const add = (key, step) => out.push({ key, step });
  const typed = (c) => (c === ' ' ? 'SPC' : c === '\n' ? 'RET' : c === '\t' ? 'TAB' : c);
  steps.forEach((s, i) => {
    if (s.k === 'chords') add(s.chords.join(' '), i);
    else if (s.k === 'nav') add(s.chord, i);
    else if (s.k === 'ins') for (const c of s.text) add(typed(c), i);
    else if (s.k === 'del') for (let n = 0; n < Math.abs(s.n); n++) add(s.n < 0 ? 'DEL' : '<deletechar>', i);
    else if (s.k === 'fn') add(s.name === 'newline' ? 'RET' : 'M-RET', i);
    else if (s.k === 'cmd') { add('M-x', i); for (const c of s.name) add(typed(c), i); add('RET', i); }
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
  const original = units.map((u) => u.key).join(' ');
  return `${HEADER}\n;; Original keys: ${original}\n\nCommand: ${command}\nKey: none\n\nMacro:\n\n${lines.map((l) => `${l}\n`).join('')}`;
}

const KEY = /^(?:[CMSsHA]-)*(?:<[^<>\s]+>|RET|SPC|TAB|DEL|ESC|LFD|NUL|[^\s])$/;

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

/**
 * The steps of a macro from its key tokens. `press(chord)` follows a key through the key table ('prefix', 'run' or 'none') and `reset()` forgets a half-typed sequence.
 * `before` is the steps the macro had: a key that asked a question keeps the answers it was recorded with.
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
      const name = tokens.slice(i + 1, end < 0 ? i + 1 : end).map(plain);
      if (end > 0 && name.length > 0 && name.every((c) => c !== null)) { steps.push({ k: 'cmd', name: name.join('') }); i = end; continue; }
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
