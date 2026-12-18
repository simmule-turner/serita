// The text `git diff` prints for one file, as `vc-diff` shows it. The hunks come from unifiedDiff; the header,
// the index line, the quoting of file names and the function name after each @@ follow what git printed for the probe cases.
import { unifiedDiff } from './udiff.js';
import { sha1 } from './babel.js';

/** The blob id git gives a text (40 hex digits). */
export const blobId = (text) => sha1(`blob ${new TextEncoder().encode(text).length}\0${text}`);

/** A file name as git prints it: in double quotes with octal escapes when it has a control, non-ASCII, quote or backslash character. */
export function quoteName(name) {
  if (!/[\x00-\x1f"\\\x7f-\uffff]/.test(name)) return name;
  const esc = { '\x07': '\\a', '\b': '\\b', '\t': '\\t', '\n': '\\n', '\v': '\\v', '\f': '\\f', '\r': '\\r', '"': '\\"', '\\': '\\\\' };
  let out = '';
  for (const byte of new TextEncoder().encode(name)) {
    const c = String.fromCharCode(byte);
    out += byte < 0x80 && byte >= 0x20 && byte !== 0x7f && !esc[c] ? c : esc[c] ?? `\\${byte.toString(8).padStart(3, '0')}`;
  }
  return `"${out}"`;
}

// ---- where a run of changed lines sits among equal lines ----------------------------------------------------------------------------------------
// A run of changes can often move up or down over equal lines. git moves each run as far up as it goes (joining runs it meets), then as far
// down; a run that can line up with a run on the other side goes back to the last such place, any other goes where its indentation scores best.
const indentOf = (l) => {
  let n = 0;
  for (const ch of l) {
    if (ch === ' ') n++; else if (ch === '\t') n += 8 - (n % 8); else if (!/\s/.test(ch) || ch === '\0') return n;
  }
  return -1;
};
const MAX_BLANKS = 20;
function measure(L, split) {
  const m = { endOfFile: split >= L.length, indent: split >= L.length ? -1 : indentOf(L[split]), preBlank: 0, preIndent: -1, postBlank: 0, postIndent: -1 };
  for (let i = split - 1; i >= 0; i--) { m.preIndent = indentOf(L[i]); if (m.preIndent !== -1) break; m.preBlank++; if (m.preBlank === MAX_BLANKS) { m.preIndent = 0; break; } }
  for (let i = split + 1; i < L.length; i++) { m.postIndent = indentOf(L[i]); if (m.postIndent !== -1) break; m.postBlank++; if (m.postBlank === MAX_BLANKS) { m.postIndent = 0; break; } }
  return m;
}
function addSplit(m, sc) {
  if (m.preIndent === -1 && m.preBlank === 0) sc.penalty += 1;
  if (m.endOfFile) sc.penalty += 21;
  const post = m.indent === -1 ? 1 + m.postBlank : 0;
  const blank = m.preBlank + post;
  sc.penalty += -30 * blank + 6 * post;
  const indent = m.indent !== -1 ? m.indent : m.postIndent;
  const any = blank !== 0;
  sc.indent += indent;
  if (indent === -1 || m.preIndent === -1 || indent === m.preIndent) return;
  if (indent > m.preIndent) sc.penalty += any ? 10 : -4;
  else if (m.postIndent !== -1 && m.postIndent > indent) sc.penalty += any ? 17 : 24;
  else sc.penalty += any ? 17 : 23;
}
const worse = (a, b) => 60 * Math.sign(a.indent - b.indent) + (a.penalty - b.penalty);

/** Settles every run of changes of one side. `other` is the change flags of the other side (read only). */
function settleSide(L, chg, other) {
  const n = L.length;
  const otherAt = new Set(); // the numbers of equal lines before a run of the other side
  for (let i = 0, u = 0; i < other.length; i++) { if (other[i]) otherAt.add(u); else u++; }
  for (let i = 0; i < n;) {
    if (!chg[i]) { i++; continue; }
    let s = i;
    let e = i;
    while (e < n && chg[e]) e++;
    let u = s - chg.slice(0, s).reduce((a, c) => a + c, 0);
    let size;
    let earliest;
    let matching;
    do {
      size = e - s;
      while (s > 0 && L[s - 1] === L[e - 1]) { chg[s - 1] = 1; chg[e - 1] = 0; s--; e--; u--; while (s > 0 && chg[s - 1]) s--; }
      earliest = e;
      matching = otherAt.has(u) ? e : -1;
      while (e < n && L[s] === L[e]) { chg[s] = 0; chg[e] = 1; s++; e++; u++; while (e < n && chg[e]) e++; if (otherAt.has(u)) matching = e; }
    } while (size !== e - s);
    const up = () => { chg[s - 1] = 1; chg[e - 1] = 0; s--; e--; };
    if (e !== earliest) {
      let best = e;
      if (matching !== -1) best = matching;
      else {
        let shift = Math.max(earliest, e - size - 1, e - 100);
        let bestScore = null;
        for (; shift <= e; shift++) {
          const sc = { penalty: 0, indent: 0 };
          addSplit(measure(L, shift), sc);
          addSplit(measure(L, shift - size), sc);
          if (bestScore === null || worse(sc, bestScore) <= 0) { bestScore = sc; best = shift; }
        }
      }
      while (e > best) up();
    }
    i = e;
  }
}

/** The equal-line pairs of git's choice of runs, from a longest common subsequence's pairs. */
function settle(aLines, bLines, pairs) {
  const ca = new Uint8Array(aLines.length).fill(1);
  const cb = new Uint8Array(bLines.length).fill(1);
  for (const [i, j] of pairs) { ca[i] = 0; cb[j] = 0; }
  settleSide(aLines, ca, cb);
  settleSide(bLines, cb, ca);
  const out = [];
  for (let i = 0, j = 0; i < aLines.length; i++) {
    if (ca[i]) continue;
    while (cb[j]) j++;
    out.push([i, j++]);
  }
  return out;
}

const FUNC = /^[A-Za-z_$]/;

/** Adds the nearest earlier line that starts a function (a letter, _ or $), cut to 80 bytes, after each @@ header. */
function withFunctionNames(body, oldText) {
  const old = oldText === '' ? [] : oldText.replace(/\n$/, '').split('\n');
  return body.split('\n').map((l) => {
    const m = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@$/.exec(l);
    if (!m) return l;
    const start = m[2] === '0' ? Number(m[1]) : Number(m[1]) - 1; // lines before the hunk
    for (let i = start - 1; i >= 0; i--) {
      if (!FUNC.test(old[i])) continue;
      let s = old[i].replace(/\s+$/, '');
      const bytes = new TextEncoder().encode(s);
      if (bytes.length > 80) { let n = 80; while (n > 0 && (bytes[n] & 0xc0) === 0x80) n--; s = new TextDecoder().decode(bytes.subarray(0, n)); }
      return `${l} ${s}`;
    }
    return l;
  }).join('\n');
}

/**
 * `git diff` of `path` from `oldText` to `newText`; a null text is a file that does not exist on that side. '' when they are equal.
 * The mode is always 100644 (the contents API does not give it).
 */
export function gitDiff(path, oldText, newText) {
  if (oldText === newText) return '';
  const q = quoteName(path);
  const tab = path.includes(' ') ? '\t' : '';
  const aName = oldText === null ? '/dev/null' : quoteName(`a/${path}`);
  const bName = newText === null ? '/dev/null' : quoteName(`b/${path}`);
  const id = (t) => (t === null ? '0000000' : blobId(t).slice(0, 7));
  const lines = [`diff --git ${quoteName(`a/${path}`)} ${quoteName(`b/${path}`)}`];
  if (oldText === null) lines.push('new file mode 100644');
  if (newText === null) lines.push('deleted file mode 100644');
  lines.push(oldText === null || newText === null ? `index ${id(oldText)}..${id(newText)}` : `index ${id(oldText)}..${id(newText)} 100644`);
  const body = unifiedDiff(oldText ?? '', newText ?? '', 3, settle);
  if (body === '') return `${lines.join('\n')}\n`;
  lines.push(`--- ${aName}${oldText === null ? '' : tab}`, `+++ ${bName}${newText === null ? '' : tab}`);
  return `${lines.join('\n')}\n${withFunctionNames(body, oldText ?? '')}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A commit time as a person reads it: { when: 'Dec 18, 17:12' (with the year when it is not this one), age: 'today' | 'yesterday' | '5 days ago' | '3 months ago' }, in local time. */
export function revisionTime(iso, now = new Date()) {
  const d = new Date(iso);
  const day = (x) => Math.floor(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 86400000);
  const days = day(now) - day(d);
  const two = (n) => String(n).padStart(2, '0');
  const when = `${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`}, ${two(d.getHours())}:${two(d.getMinutes())}`;
  const age = days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 60 ? `${days} days ago` : days < 730 ? `${Math.floor(days / 30)} months ago` : `${Math.floor(days / 365)} years ago`;
  return { when, age };
}
