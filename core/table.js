// Org tables: reading, aligning and editing them. Pure functions on text; a position is a 0-based line and a column
// within that line. Each edit returns { text, line, col } and, when Emacs would signal a user error, also `error`
// (the text may still have changed, as aligning happens first). Written from the Org manual's description of tables
// and checked against answers from Emacs (test/fixtures/emacs-tables.json).

import { maySplit } from './editsettings.js';
import { splitLines } from './parse.js';
import { analyze } from './outline.js';
import { scanEmphasis } from './emphasis.js';
import { settingsText } from './setupfile.js';
export { sortFunctions } from './sortfn.js';

/** Display columns of a string: East Asian wide characters and emoji take two, combining marks none, a zero width space one, as Emacs counts them. */
export function stringWidth(s) {
  let w = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (c === 9) { w += 8 - (w % 8); continue; } // a tab runs to the next multiple of 8 columns
    if ((c >= 0x300 && c <= 0x36f) || c === 0xad || (c >= 0x200c && c <= 0x200f) || (c >= 0xfe00 && c <= 0xfe0f) || (c >= 0x20d0 && c <= 0x20ff)) continue;
    const wide = (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf && c !== 0x303f) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff)
      || (c >= 0xfe30 && c <= 0xfe6f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) || (c >= 0x1f300 && c <= 0x1f64f) || (c >= 0x1f680 && c <= 0x1f6ff)
      || (c >= 0x1f900 && c <= 0x1f9ff) || (c >= 0x20000 && c <= 0x3fffd);
    w += wide ? 2 : 1;
  }
  return w;
}

/** org-table-number-regexp: what makes a field a number when a column is aligned. */
/** The width of a field as Org lays it out: a link counts as the text shown for it, [[target][description]] as description. */
const LINK = /\[\[((?:[^\][\\]|\\.)+)\](?:\[([\s\S]+?)\])?\]/g;
export function cellWidth(c) {
  if (!c.includes('[[')) return stringWidth(c);
  const links = [...c.matchAll(LINK)].map((m) => ({ start: m.index, end: m.index + m[0].length, shown: m[2] ?? m[1] }));
  // a link inside ~code~ or =verbatim= text is no link and counts as typed (conformance 0.1.242)
  const literal = scanEmphasis(c).filter((x) => (x.kind === 'code' || x.kind === 'verbatim') && !links.some((l) => x.start > l.start && x.start < l.end));
  let out = '', at = 0;
  for (const l of links) { if (literal.some((x) => l.start > x.start && l.start < x.end)) continue; out += c.slice(at, l.start) + l.shown; at = l.end; }
  return stringWidth(out + c.slice(at));
}
const NUMBER = /^([<>]?[-+^.0-9]*[0-9][-+^.0-9eEdDx()%:]*|0[xX][0-9a-fA-F]+|nan|[-+]?inf)$/i;
/** org-table-number-fraction: the share of numbers that right-aligns a column. */
const NUMBER_FRACTION = () => tableSettings().fraction ?? 0.5;
const COOKIE = /^<([lrc])?([0-9]+)?>$/;

const isRuleLine = (s) => /^[ \t]*\|-/.test(s);
const isRowLine = (s) => /^[ \t]*\|/.test(s);

/** The cells of a row line, trimmed, and the line's indentation. */
function readRow(s) {
  const indent = /^[ \t]*/.exec(s)[0];
  if (isRuleLine(s)) return { indent, rule: true, raw: [], cells: [] };
  let body = s.slice(indent.length + 1).replace(/[ \t]+$/, '');
  if (body === '') return { indent, rule: false, raw: [], cells: [] }; // a bar alone holds no field
  if (body.endsWith('|')) body = body.slice(0, -1);
  const raw = body.split('|');
  return { indent, rule: false, raw, cells: raw.map((c) => c.trim()) };
}

/** Whether line i holds part of a table. Quote, center and special blocks hold tables like any text; in the literal blocks a bar is just a character. */
const LITERAL_BLOCK = new Set(['comment', 'example', 'export', 'src', 'verse']);
function isTableLine(nodes, i) {
  const n = nodes[i];
  if (n?.type === 'table-row' || n?.type === 'table-rule') return true;
  if (n?.type !== 'block-line' || !isRowLine(n.line.text)) return false;
  while (nodes[i].type === 'block-line') i--;
  return !LITERAL_BLOCK.has(nodes[i].name.toLowerCase());
}

/** The lines [start, end) of the table that line `line` is in, or null. */
export function tableAt(text, line) {
  const { nodes } = analyze(text);
  const is = (i) => isTableLine(nodes, i);
  if (!is(line)) return null;
  let start = line;
  let end = line + 1;
  while (start > 0 && is(start - 1)) start--;
  while (is(end)) end++;
  return { start, end };
}

/** The 0-based index of the field the column is in; -1 before the first bar. A bar belongs to the field on its left. */
function fieldAt(s, col, plusDivides = true) {
  let n = 0;
  const rule = plusDivides && /^\s*\|[-+]*\|?\s*$/.test(s); // on a rule the + signs divide the columns too
  for (let i = 0; i < Math.min(col, s.length); i++) if (s[i] === '|' || (rule && s[i] === '+')) n++;
  return n - 1;
}

// org-table-copy-increment and org-table-tab-jumps-over-hlines, as the init file or the settings give them.
let tableSettings = () => ({ increment: true, jump: true });
export const tableSettingsFrom = (get) => { tableSettings = get; };

/** Where a column is in a row line, as Org's data-field check sees it: before the first bar, after a last bar with nothing behind it, or inside a field. */
const place = (s, col) => {
  const c = Math.min(col, s.length);
  if (c <= s.indexOf('|')) return 'before';
  const last = s.lastIndexOf('|');
  return c > last && s.slice(last + 1).trim() === '' ? 'end' : 'in';
};
const NOT_FIELD = 'Not in table data field';

const barAt = (s, k) => { let at = -1; for (let i = 0; i <= k; i++) at = s.indexOf('|', at + 1); return at; };
/** Where the cursor goes when moving into field k of an aligned line: two columns after its bar. */
const fieldStart = (s, k) => { const b = barAt(s, k); return b < 0 ? s.length : Math.min(b + 2, s.length); };

/** The parts of the table at `line` that its shrunk columns (0-based) leave out: a Map from a line to [from, to, sign]. A width cookie such as <5> keeps that many characters. */
export function shrunkRanges(text, line, columns) {
  const t = load(text, line);
  const out = new Map();
  if (!t) return out;
  const keep = new Map([...columns].map((j) => [j, Math.max(0, ...t.rows.map((r) => Number(/^<[lrc]?(\d+)>$/.exec(r.cells[j] ?? '')?.[1] ?? 0)))]));
  for (let i = t.start; i < t.end; i++) {
    const s = t.lines[i];
    const rule = t.rows[i - t.start].rule;
    const bars = [];
    for (let k = 0; k < s.length; k++) if (s[k] === '|' || (rule && s[k] === '+')) bars.push(k);
    const cuts = [];
    for (const j of [...columns].sort((a, b) => a - b)) {
      if (bars[j + 1] === undefined) continue;
      const w = keep.get(j);
      const from = Math.min(bars[j] + 1 + (w ? w + 1 : 0), bars[j + 1]);
      if (from < bars[j + 1]) cuts.push([from, bars[j + 1], rule ? '-' : '…']);
    }
    if (cuts.length) out.set(i, cuts);
  }
  return out;
}
/** The shrunk columns (0-based) after a command on column j of n that moves columns about, so each stays with its own text. */
export function movedColumns(cols, what, j, n) {
  const to = {
    'column-left': (k) => (k >= j ? k + 1 : k), 'column-right': (k) => (k > j ? k + 1 : k), 'column-delete': (k) => (k === j ? -1 : k > j ? k - 1 : k),
    'column-back': (k) => (j === 0 ? k : k === j ? j - 1 : k === j - 1 ? j : k), 'column-on': (k) => (j === n - 1 ? k : k === j ? j + 1 : k === j + 1 ? j : k),
  }[what];
  return to ? new Set([...cols].map(to).filter((k) => k >= 0)) : cols;
}
/** The column at a place of a table (0-based), or -1 outside its fields; the columns that have a width cookie; and how many there are. */
export function columnsAt(text, line, col) {
  const t = load(text, line);
  if (!t) return null;
  const n = columnInfo(t.rows).n;
  const s = t.lines[line];
  return { start: t.start, n, at: place(s, col) === 'in' ? fieldAt(s, col) : -1, wide: [...Array(n).keys()].filter((j) => t.rows.some((r) => /^<[lrc]?\d+>$/.test(r.cells[j] ?? ''))) };
}
/** A move between fields with the table's layout left as it was: `r` is where the aligned table puts the cursor. */
export function unaligned(text, r) {
  if (r.error || r.line === undefined || r.text.split('\n').length !== text.split('\n').length) return r;
  const j = Math.max(0, fieldAt(linesOf(r.text)[r.line], r.col));
  return { ...r, text, col: fieldStart(linesOf(text)[r.line], j) };
}

/** How each column is aligned and how wide it is. `rows` are readRow results. */
function columnInfo(rows) {
  const data = rows.filter((r) => !r.rule);
  const n = Math.max(0, ...data.map((r) => r.cells.length));
  const width = [];
  const align = [];
  for (let j = 0; j < n; j++) {
    let w = 1;
    let letter = null;
    let numbers = 0;
    let fields = 0;
    for (const r of data) {
      const c = r.cells[j] ?? '';
      w = Math.max(w, cellWidth(c));
      const k = COOKIE.exec(c);
      if (k && (k[1] || k[2]) && !letter && k[1]) letter = k[1];
      if (c === '') continue;
      fields++;
      if (NUMBER.test(c)) numbers++;
    }
    width.push(w);
    align.push(letter ?? (fields > 0 && numbers / fields >= NUMBER_FRACTION() ? 'r' : 'l'));
  }
  return { n, width, align };
}

function pad(c, w, a) {
  const gap = w - cellWidth(c);
  if (gap <= 0) return c;
  if (a === 'r') return ' '.repeat(gap) + c;
  if (a === 'c') return ' '.repeat(Math.floor(gap / 2)) + c + ' '.repeat(gap - Math.floor(gap / 2));
  return c + ' '.repeat(gap);
}

/** The aligned lines of a table, and where each cell's text starts in them. */
function layout(rows, indent) {
  const { n, width, align } = columnInfo(rows);
  if (n === 0) return { lines: rows.map((r) => (r.rule ? `${indent}|---|` : `${indent}||`)), starts: rows.map(() => []), n };
  const starts = [];
  const lines = rows.map((r) => {
    if (r.rule) { starts.push([]); return `${indent}|${width.map((w) => '-'.repeat(w + 2)).join('+')}|`; }
    const at = [];
    let pos = indent.length + 1;
    const parts = width.map((w, j) => {
      const c = r.cells[j] ?? '';
      const lead = align[j] === 'r' ? Math.max(0, w - cellWidth(c)) : align[j] === 'c' ? Math.floor(Math.max(0, w - cellWidth(c)) / 2) : 0;
      at.push(pos + 1 + lead);
      pos += w + 3;
      return ` ${pad(c, w, align[j])} `;
    });
    starts.push(at);
    return `${indent}|${parts.join('|')}|`;
  });
  return { lines, starts, n };
}

/** Replaces lines [start, end) with `next`. The last line keeps its line ending, as the lines it replaces had. */
function splice(text, start, end, next) {
  const ls = splitLines(text);
  const lastEol = ls[end - 1]?.eol ?? '';
  ls.splice(start, end - start, ...next.map((t, i) => ({ text: t, eol: i === next.length - 1 ? lastEol : '\n' })));
  return ls.map((l, i) => l.text + (l.eol === '' && i < ls.length - 1 ? '\n' : l.eol)).join('');
}

// The Document view reads every table of a file in turn, each against the same text: the lines of the last text are kept (frozen, so nobody changes them).
let linesText = null;
let linesCache = [];
const linesOf = (text) => {
  if (text !== linesText) { linesCache = Object.freeze(splitLines(text).map((l) => l.text)); linesText = text; }
  return linesCache;
};

/** The table at `line`, read: { lines, start, end, rows, indent }. */
function load(text, line) {
  const t = tableAt(text, line);
  if (!t) return null;
  const lines = linesOf(text);
  const rows = lines.slice(t.start, t.end).map(readRow);
  return { ...t, lines, rows, indent: rows[0].indent };
}

const NOT_IN_TABLE = { error: 'Not in table' };
const here = (text, line, col) => ({ text, line, col });

/** Aligns the table; the cursor goes to the start of its field's text, or stays at the end of the line when it was after the last bar. */
export function align(text, line, col) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  const old = t.lines[line];
  const rowIdx = line - t.start;
  const { lines, starts } = layout(t.rows, t.indent);
  let next = splice(text, t.start, t.end, lines);
  if (lines[lines.length - 1] !== t.lines[t.end - 1] && t.end === t.lines.length && !text.endsWith('\n')) next += '\n'; // a last row that aligning changes gets the line end the file lacked (conformance 0.1.242)
  const seps = (str) => [...str].flatMap((ch, k) => (ch === '|' ? [k] : []));
  const f = fieldAt(old, col, false); // C-c C-c counts only the bars, even on a rule (conformance 0.1.238)
  let c;
  if (f < 0) c = Math.min(col, t.indent.length);
  else if (t.rows[rowIdx].rule) { const b = seps(lines[rowIdx]); c = f + 1 < b.length ? b[f] + 1 : lines[rowIdx].length; }
  else if (f >= (t.rows[rowIdx].cells.length || 1) && col > old.lastIndexOf('|')) c = lines[rowIdx].length;
  else { // the cursor goes just after the bar and the space that follows it, whatever the padding of a right-aligned field
    const bars = [...lines[rowIdx]].flatMap((ch, k) => (ch === '|' ? [k] : []));
    c = Math.min((bars[Math.min(f, bars.length - 1)] ?? 0) + 2, lines[rowIdx].length);
  }
  return here(next, line, c);
}

/** What #+STARTUP says about aligning tables when a file opens: true for align, false for noalign, null when it says nothing (the last one wins). */
export function startupAlign(text) {
  let on = null;
  for (const m of settingsText(text).matchAll(/^#\+STARTUP:[ \t]*(.*)$/gim)) {
    for (const w of m[1].trim().toLowerCase().split(/\s+/)) { if (w === 'align') on = true; else if (w === 'noalign') on = false; }
  }
  return on;
}

/** The text with every table aligned, as org-startup-align-all-tables does on opening a file. */
export function alignAll(text) {
  const { nodes } = analyze(text);
  const is = (i) => isTableLine(nodes, i);
  let out = text;
  for (let i = 0; i < nodes.length; i++) if (is(i) && !is(i - 1)) out = align(out, i, 0).text; // aligning keeps the number of lines
  return out;
}

const emptyRow = (n) => `|${' |'.repeat(Math.max(n, 1))}`;

const TBLFM_LINE = /^[ \t]*#\+TBLFM:/i;
/** The number Org gives data row `idx` of the table: rules are not counted. */
const rowNumber = (rows, idx) => rows.slice(0, idx + 1).filter((r) => !r.rule).length;

/**
 * The row and column numbers in the #+TBLFM: lines that follow the table, after rows or columns moved (conformance 0.1.258): `row` and `col` give the
 * new number of an old one, or null for one that is gone. What a remote() names belongs to another table.
 */
function fixFormulas(text, start, { row = null, col = null }) {
  const t = tableAt(text, start);
  if (!t) return text;
  const lines = splitLines(text);
  const to = (sign, fn) => (all, n) => { if (n === undefined) return all; const k = fn(Number(n)); return `${sign}${k ?? 'INVALID'}`; };
  let changed = false;
  for (let i = t.end; TBLFM_LINE.test(lines[i]?.text ?? ''); i++) {
    let s = lines[i].text;
    if (col) { // the formulas of a column that is gone go with it
      const m = /^([ \t]*#\+TBLFM:[ \t]*)(.*)$/i.exec(s);
      const parts = m[2].split('::');
      const keep = parts.filter((p) => { const l = /^\s*(?:@[^$=]*)?\$(\d+)\s*=/.exec(p); return !l || col(Number(l[1])) !== null; });
      if (keep.length !== parts.length) s = m[1] + keep.join('::').trim();
    }
    if (row) s = s.replace(/remote\([^)]*\)|@(\d+)/g, to('@', row));
    if (col) s = s.replace(/remote\([^)]*\)|\$(\d+)/g, to('$', col));
    if (s !== lines[i].text) { lines[i] = { ...lines[i], text: s }; changed = true; }
  }
  return changed ? lines.map((l) => l.text + l.eol).join('') : text;
}
/** The formulas after a new row was added as data row `n`. */
const rowAdded = (text, start, n) => fixFormulas(text, start, { row: (k) => (k >= n ? k + 1 : k) });
const fixed = (r, text) => ({ ...r, text });

/** Goes to field k of line `to`, in text that is already aligned. */
export const goField = (text, to, k) => { const s = linesOf(text)[to]; return here(text, to, fieldStart(s, k)); };

/** TAB: aligns, then moves to the next field; at the end of the table adds a row. */
export function nextField(text, line, col) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  const idx = t.rows[line - t.start].rule ? -1 : fieldAt(t.lines[line], col);
  const { lines, n } = layout(t.rows, t.indent);
  let out = splice(text, t.start, t.end, lines);
  if (t.rows[line - t.start].rule && !tableSettings().jump && line + 1 < t.end && t.rows[line + 1 - t.start].rule) {
    const add = [...lines.slice(0, line - t.start + 1), emptyRow(n), ...lines.slice(line - t.start + 1)];
    return goField(splice(text, t.start, t.end, layout(add.map(readRow), t.indent).lines), line + 1, 0);
  }
  if (t.rows[line - t.start].rule) { for (let i = line + 1; i < t.end; i++) if (!t.rows[i - t.start].rule) return goField(out, i, 0); }
  else if (idx + 1 < n) return goField(out, line, idx + 1);
  // with the jump over rules off, the row after a rule-bounded one is a new row where the cursor is
  const nextRule = line + 1 < t.end && t.rows[line + 1 - t.start].rule;
  if (nextRule && !tableSettings().jump) {
    const add = [...lines.slice(0, line - t.start + 1), emptyRow(n), ...lines.slice(line - t.start + 1)];
    return goField(splice(text, t.start, t.end, layout(add.map(readRow), t.indent).lines), line + 1, 0);
  }
  for (let i = line + 1; i < t.end; i++) if (!t.rows[i - t.start].rule) return goField(out, i, 0);
  const add = [...lines, emptyRow(n)];
  out = splice(text.endsWith('\n') || t.end < t.lines.length ? text : `${text}\n`, t.start, t.end, layout(add.map(readRow), t.indent).lines);
  return goField(out, t.end, 0);
}

/** S-TAB: aligns, then moves to the previous field. */
export function previousField(text, line, col) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  const idx = t.rows[line - t.start].rule ? 0 : fieldAt(t.lines[line], col);
  const { lines, n } = layout(t.rows, t.indent);
  const out = splice(text, t.start, t.end, lines);
  const stay = here(out, line, col);
  if (idx > 0) return goField(out, line, Math.min(idx, n) - 1);
  for (let i = line - 1; i >= t.start; i--) if (!t.rows[i - t.start].rule) return goField(out, i, n - 1);
  return { ...stay, error: 'Beginning of table' };
}

/** RET in a field: aligns and goes to the same field of the next row, adding a row when the next line is not a row. */
export function nextRow(text, line, col) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  const idx = Math.max(0, t.rows[line - t.start].rule ? 0 : fieldAt(t.lines[line], col));
  const { lines, n } = layout(t.rows, t.indent);
  const nextIsRow = line + 1 < t.end && !t.rows[line + 1 - t.start].rule;
  if (nextIsRow) return goField(splice(text, t.start, t.end, lines), line + 1, Math.min(idx, n - 1));
  const add = [...lines.slice(0, line - t.start + 1), emptyRow(n), ...lines.slice(line - t.start + 1)];
  const base = text.endsWith('\n') || line + 1 < t.lines.length ? text : `${text}\n`; // a row added at the end of the file ends in a newline
  const g = goField(splice(base, t.start, t.end, layout(add.map(readRow), t.indent).lines), line + 1, Math.min(idx, n - 1));
  return fixed(g, rowAdded(g.text, t.start, rowNumber(t.rows, line - t.start) + 1));
}

const LAST_NUMBER = /^(.*?)([-+]?\d+(?:\.\d+)?)([^0-9]*)$/;
/** S-RET adds one to the last number of a field it copies (org-table-copy-increment); a date counts its year up and a time its hours. */
const increment = (v, prev = null) => {
  if (!tableSettings().increment) return v;
  // under a number that came from a number the step is the same again: 10 over 9 makes 11, 9 over 10 makes 8
  const a = LAST_NUMBER.exec(v);
  const b = prev === null ? null : LAST_NUMBER.exec(prev);
  if (typeof tableSettings().increment !== 'number' && a && b && /^[-+]?\d+(?:\.\d+)?$/.test(v.trim()) && /^[-+]?\d+(?:\.\d+)?$/.test(prev.trim())) {
    const x = Number(a[2]);
    const next = `${Math.round((x + (x - Number(b[2]))) * 1e10) / 1e10}`;
    return /\./.test(a[2] + b[2]) && !next.includes('.') ? `${next}.0` : next; // a number with a decimal point keeps one
  }
  const by = tableSettings().increment;
  if (typeof by === 'number' && /^[-+]?\d+$/.test(v.trim())) return String(Number(v) + by); // org-table-copy-increment as a number
  const date = /^(\d{4})(-\d\d-\d\d)$/.exec(v);
  if (date) return `${Number(date[1]) + 1}${date[2]}`;
  const time = /^(\d+)(:\d\d(?::\d\d)?)$/.exec(v);
  if (time) return `${Number(time[1]) + 1}${time[2]}`;
  const m = LAST_NUMBER.exec(v);
  return m ? `${m[1]}${Number(m[2]) + 1}${m[3]}` : v;
};

/** Sets cell j of a row line, keeping the other cells. */
const setCell = (row, j, value, n) => { const cells = [...row.cells]; while (cells.length < n) cells.push(''); cells[j] = value; return `${row.indent}|${cells.map((c) => ` ${c} `).join('|')}|`; };

/** The character typed at `pos` (just before it) is the first one after TAB, S-TAB or RET moved to its field: it takes the place of what the field held (org-table-auto-blank-field). */
export function replacedField(text, pos) {
  const ch = text.slice(pos - 1, pos);
  const was = text.slice(0, pos - 1) + text.slice(pos);
  const { line, col } = { line: was.slice(0, pos - 1).split('\n').length - 1, col: pos - 1 - (was.lastIndexOf('\n', pos - 2) + 1) };
  const b = blankField(was, line, col);
  if (b.error || b.text.length !== was.length) return null;
  const at = b.text.split('\n').slice(0, b.line).reduce((n, l) => n + l.length + 1, 0) + b.col;
  return { text: typedInField(b.text.slice(0, at) + ch + b.text.slice(at), at + 1), pos: at + 1 };
}
/** S-RET: fills an empty field from above, or copies a field down to the next row; numbers count up. */
export function copyDown(text, line, col, count = 1) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  if (t.rows[line - t.start].rule || place(t.lines[line], col) !== 'in') return { ...here(text, line, col), error: NOT_FIELD };
  const j = Math.max(0, fieldAt(t.lines[line], col));
  const n = columnInfo(t.rows).n;
  const row = t.rows[line - t.start];
  const redo = (lines, to) => { const out = splice(text, t.start, t.end, layout(lines.map(readRow), t.indent).lines); return goField(out, to, j); };
  const lines = t.lines.slice(t.start, t.end);
  if ((row.cells[j] ?? '') === '') {
    let seen = 0;
    for (let i = line - 1; i >= t.start; i--) {
      const r = t.rows[i - t.start];
      if (!r.rule && (r.cells[j] ?? '') !== '' && ++seen === count) { lines[line - t.start] = setCell(row, j, increment(r.cells[j]), n); return redo(lines, line); }
    }
    return { ...here(text, line, col), error: 'No non-empty field found' };
  }
  const above = line - 1 >= t.start && !t.rows[line - 1 - t.start].rule ? t.rows[line - 1 - t.start].cells[j] ?? null : null;
  const value = increment(row.cells[j], above);
  const below = line + 1 < t.end && !t.rows[line + 1 - t.start].rule;
  if (below) lines[line + 1 - t.start] = setCell(t.rows[line + 1 - t.start], j, value, n);
  else lines.splice(line + 1 - t.start, 0, setCell(readRow(emptyRow(n)), j, value, n));
  const g = redo(lines, line + 1);
  return below ? g : fixed(g, rowAdded(g.text, t.start, rowNumber(t.rows, line - t.start) + 1));
}

/** M-RET: splits the field at the cursor and moves the rest into the same field of the row below. */
export function splitField(text, line, col) {
  const t = load(text, line);
  if (!t || t.rows[line - t.start].rule || col <= t.lines[line].indexOf('|') || col > t.lines[line].lastIndexOf('|')) return { ...here(text, line, col), error: 'Not in table data field' };
  const j = Math.max(0, fieldAt(t.lines[line], col));
  const n = columnInfo(t.rows).n;
  const row = t.rows[line - t.start];
  const s = t.lines[line];
  const raw = row.raw[j] ?? '';
  const lead = raw.length - raw.trimStart().length;
  const o = !maySplit('table') ? (row.cells[j] ?? '').length : Math.max(0, Math.min(col - (barAt(s, j) + 1) - lead, (row.cells[j] ?? '').length));
  const whole = row.cells[j] ?? '';
  const left = whole.slice(0, o).trimEnd();
  const rest = whole.slice(o).trimStart();
  const lines = t.lines.slice(t.start, t.end);
  lines[line - t.start] = setCell(row, j, left, n);
  const below = line + 1 < t.end && !t.rows[line + 1 - t.start].rule;
  if (below) { const r = t.rows[line + 1 - t.start]; lines[line + 1 - t.start] = setCell(r, j, [rest, r.cells[j] ?? ''].filter(Boolean).join(' '), n); }
  else lines.splice(line + 1 - t.start, 0, setCell(readRow(emptyRow(n)), j, rest, n));
  const g = goField(splice(text, t.start, t.end, layout(lines.map(readRow), t.indent).lines), line + 1, j);
  return below ? g : fixed(g, rowAdded(g.text, t.start, rowNumber(t.rows, line - t.start) + 1));
}

/** C-c -: a horizontal line below the row (above with `above`), as wide as the row's own fields. */
export function insertHline(text, line, col, above = false) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  let base = text;
  let c = col;
  let rows = t.rows;
  if (t.rows[line - t.start].rule) {
    if (/^\s*\|-*$/.test(t.lines[line])) { // the short form |- is widened by aligning
      const a = align(text, line, col);
      return here(splice(a.text, line + 1, line + 1, [load(a.text, line).lines[line]]), line, 1);
    }
    return here(splice(text, line + 1, line + 1, [t.lines[line]]), line, 1); // on a full rule, another like it below, without aligning
  }
  const raw = rows[line - t.start].raw;
  const rule = `${t.indent}|${(raw.length ? raw : ['']).map((r) => '-'.repeat(stringWidth(r))).join('+')}|`;
  const at = above ? line : line + 1;
  if (!above && at === t.lines.length && !text.endsWith('\n')) return here(`${text}${rule}\n`, t.start, t.indent.length + 2); // Org 9.7.11 does this: the rule lands on the last row's line
  return here(splice(base, at, at, [rule]), above ? line + 1 : line, c);
}

/** C-c RET: a horizontal line below the row, then to the row after it. */
export function hlineAndMove(text, line, col) {
  const r = insertHline(text, line, col, false);
  if (r.error) return r;
  const t = load(r.text, line);
  if (!t || r.text.split('\n')[line + 1] === undefined) return r; // the rule landed on the last row's line
  const idx = Math.max(0, fieldAt(linesOf(text)[line], col));
  const { lines, n } = layout(t.rows, t.indent);
  const at = line + 2;
  const hasRow = at < t.end && !t.rows[at - t.start].rule;
  if (hasRow) return goField(splice(r.text, t.start, t.end, lines), at, 0); // the first field of the row after the rule
  const add = [...lines.slice(0, at - t.start), emptyRow(n), ...lines.slice(at - t.start)];
  return goField(splice(r.text, t.start, t.end, layout(add.map(readRow), t.indent).lines), at, 0);
}

/** M-up and M-down: swaps the line with its neighbor in the table. */
export function moveRow(text, line, col, dir) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  const to = line + dir;
  if (to < t.start || to >= t.end) return { ...here(text, line, col), error: 'Cannot move row further' };
  const lines = t.lines.slice(t.start, t.end);
  const a = line - t.start;
  [lines[a], lines[to - t.start]] = [lines[to - t.start], lines[a]];
  const g = here(splice(text, t.start, t.end, lines), to, Math.min(col, lines[to - t.start].length));
  if (t.rows[a].rule || t.rows[to - t.start].rule) return g;
  const p = rowNumber(t.rows, a); const q = rowNumber(t.rows, to - t.start);
  return fixed(g, fixFormulas(g.text, t.start, { row: (k) => (k === p ? q : k === q ? p : k) }));
}

/** S-up, S-down, S-left and S-right in a table: the field changes places with the next one that way, over a horizontal line if there is one (conformance 0.1.258 s-*). */
export function moveCell(text, line, col, dx, dy) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  if (t.rows[line - t.start].rule || place(t.lines[line], col) !== 'in') return { ...here(text, line, col), error: NOT_FIELD };
  const j = Math.max(0, fieldAt(t.lines[line], col));
  const { n } = columnInfo(t.rows);
  const stuck = { ...here(text, line, col), error: 'Cannot move cell further' };
  let to = line;
  if (dy) { do to += dy; while (to >= t.start && to < t.end && t.rows[to - t.start].rule); if (to < t.start || to >= t.end) return stuck; }
  const k = j + dx;
  if (k < 0 || k >= n) return stuck;
  const lines = t.lines.slice(t.start, t.end);
  const own = t.rows[line - t.start].cells[j] ?? '';
  const other = t.rows[to - t.start].cells[k] ?? '';
  lines[line - t.start] = setCell(t.rows[line - t.start], j, other, n);
  lines[to - t.start] = setCell(readRow(lines[to - t.start]), k, own, n);
  return goField(splice(text, t.start, t.end, layout(lines.map(readRow), t.indent).lines), to, k);
}

/** M-S-up: deletes the row. */
export function deleteRow(text, line, col) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  const lines = t.lines.slice(t.start, t.end);
  const killed = `${lines.splice(line - t.start, 1)[0]}\n`;
  const lastLine = line === t.lines.length - 1;
  let out = splice(text, t.start, t.end, lines) + (lastLine && !text.endsWith('\n') && lines.length ? '\n' : ''); // the line before keeps its newline
  if (lines.length === 0) return { ...here(out, Math.min(line, Math.max(0, linesOf(out).length - 1)), 0), killed };
  if (!t.rows[line - t.start].rule) { const gone = rowNumber(t.rows, line - t.start); out = fixFormulas(out, t.start, { row: (k) => (k === gone ? null : k > gone ? k - 1 : k) }); }
  const to = Math.min(line, t.start + lines.length - 1);
  return { ...here(out, to, Math.min(col, linesOf(out)[to].length)), killed };
}

/** M-S-down: a new empty row above the row (below with `below`), then aligns. */
export function insertRow(text, line, col, below = false) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  const { n } = columnInfo(t.rows);
  const lines = t.lines.slice(t.start, t.end);
  const at = line - t.start + (below ? 1 : 0);
  const mark = t.rows[line - t.start].rule || t.rows[line - t.start].cells[0] !== '#' ? '' : '#'; // a row marked # makes another like it
  lines.splice(at, 0, mark ? emptyRow(n).replace('| |', `| ${mark} |`) : emptyRow(n));
  const base = text.endsWith('\n') || at + t.start < t.lines.length ? text : `${text}\n`; // a row added after the last line of the file ends in a newline
  const g = goField(splice(base, t.start, t.end, layout(lines.map(readRow), t.indent).lines), t.start + at, 0);
  return fixed(g, rowAdded(g.text, t.start, rowNumber(t.rows, at - 1) + 1));
}

/** Rewrites every row's cells with `fn(cells, row)`, rules unchanged, then aligns. */
function mapColumns(t, fn) {
  const { n } = columnInfo(t.rows);
  return t.rows.map((r, i) => (r.rule ? t.lines[i + t.start] : `${r.indent}|${fn([...r.cells, ...Array(Math.max(0, n - r.cells.length)).fill('')], r.cells.length).map((c) => ` ${c} `).join('|')}|`));
}

/** M-left and M-right: swaps the column with its neighbor. */
export function moveColumn(text, line, col, dir) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  if (place(t.lines[line], col) !== 'in') return { ...here(text, line, col), ...(afterRule(t, line) ? { line: line + 1 } : {}), error: NOT_FIELD };
  const idx = Math.max(0, fieldAt(t.lines[line], col));
  const { n } = columnInfo(t.rows);
  const to = idx + dir;
  if (to < 0 || to >= n) return { ...here(text, line, col), ...(afterRule(t, line) ? { line: line + 1 } : {}), error: `Cannot move column further ${dir < 0 ? 'left' : 'right'}` };
  const rows = mapColumns(t, (cells, had) => { if (had > Math.max(idx, to)) [cells[idx], cells[to]] = [cells[to], cells[idx]]; return cells; });
  const g = goField(splice(text, t.start, t.end, layout(rows.map(readRow), t.indent).lines), t.rows[line - t.start].rule ? dataLineAfter(t, line) : line, to);
  return fixed(g, fixFormulas(g.text, t.start, { col: (k) => (k === idx + 1 ? to + 1 : k === to + 1 ? idx + 1 : k) }));
}
/** On a horizontal line the column commands leave the cursor in the next row (conformance 0.1.258). */
const dataLineAfter = (t, line) => { for (let i = line + 1; i < t.end; i++) if (!t.rows[i - t.start].rule) return i; return line; };

/** Before the first bar of a rule line, the column commands fail with the cursor on the next line of the table, as Emacs leaves it (conformance 0.1.236). */
const afterRule = (t, line) => t.rows[line - t.start].rule && line + 1 < t.end;

/** M-S-left: deletes the column. */
export function deleteColumn(text, line, col) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  if (place(t.lines[line], col) === 'before') return { ...here(text, line, col), ...(afterRule(t, line) ? { line: line + 1 } : {}), error: NOT_FIELD };
  const idx = Math.min(Math.max(0, fieldAt(t.lines[line], col)), columnInfo(t.rows).n - 1); // after the last bar it is the last column
  const rows = mapColumns(t, (cells) => { cells.splice(idx, 1); return cells; });
  if (columnInfo(t.rows).n <= 1) return here(splice(text, t.start, t.end, rows.map(() => `${t.indent}||`)), line, t.indent.length + 1);
  const out = splice(text, t.start, t.end, layout(rows.map(readRow), t.indent).lines);
  const at = t.rows[line - t.start].rule ? dataLineAfter(t, line) : line;
  const s = linesOf(out)[at];
  return here(fixFormulas(out, t.start, { col: (k) => (k === idx + 1 ? null : k > idx + 1 ? k - 1 : k) }), at, idx < columnInfo(rows.map(readRow)).n ? fieldStart(s, idx) : s.length);
}

/** M-S-right: a new empty column to the left of the cursor's column. */
export function insertColumn(text, line, col) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  const idx = Math.max(0, fieldAt(t.lines[line], col));
  const rows = mapColumns(t, (cells) => { cells.splice(idx, 0, ''); return cells; });
  const out = splice(text, t.start, t.end, layout(rows.map(readRow), t.indent).lines);
  const g = goField(out, t.rows[line - t.start].rule ? dataLineAfter(t, line) : line, idx);
  return fixed(g, fixFormulas(g.text, t.start, { col: (k) => (k > idx ? k + 1 : k) }));
}

/** Alphabetic order as Emacs gives it here: letters compared without case and accents, punctuation and spaces ignored, ties kept in order. */
const COLLATE = new Intl.Collator('en', { sensitivity: 'base', ignorePunctuation: true });

/** The number a field starts with, or 0 (string-to-number). */
const toNumber = (s) => { const m = /^[ \t]*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(s); return m ? Number(m[0]) : 0; };
/** HH:MM or HH:MM:SS as seconds. */
const toSeconds = (s) => { const m = /^(\d+):(\d+)(?::(\d+))?$/.exec(s.trim()); return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0) : 0; };

const codepoints = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** What each name C-c ^ f accepts does, for the lists a prompt offers. */
export const SORT_KEY_HELP = [['upcase', 'ignore case: A and a are equal'], ['downcase', 'ignore case: A and a are equal'], ['capitalize', 'compare with a capital first letter'], ['identity', 'the text as written'], ['length', 'by the number of characters'], ['string-to-number', 'by the number a field starts with'], ['string-trim', 'ignore spaces around the text']];
export const SORT_COMPARE_HELP = [['', 'default: numbers by <, text by string<'], ['string<', 'A to Z, by character code'], ['string>', 'Z to A, by character code'], ['<', 'smaller numbers first'], ['>', 'larger numbers first'], ['<=', 'smaller or equal first'], ['>=', 'larger or equal first']];

/**
 * C-c ^: sorts the rows between horizontal lines around the cursor by its column.
 * `kind` is a (alphabetic), n (numeric) or t (time); a capital reverses. C-u changes nothing in Org 9.7.11's results, so there is no case-sensitive variant.
 */
export function sortRows(text, line, col, kind, fn = null) {
  if (!/^[antfANTF]$/.test(kind)) return { ...here(text, line, col), error: `Invalid sorting type ‘${kind}’` };
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  if (t.rows[line - t.start].rule || place(t.lines[line], col) === 'end') return { ...here(text, line, col), error: NOT_FIELD };
  const idx = Math.max(0, fieldAt(t.lines[line], col));
  let from = line;
  let to = line;
  while (from - 1 >= t.start && !t.rows[from - 1 - t.start].rule) from--;
  while (to + 1 < t.end && !t.rows[to + 1 - t.start].rule) to++;
  const lower = kind.toLowerCase();
  const key = (i) => { const c = t.rows[i - t.start].cells[idx] ?? ''; return lower === 'n' ? toNumber(c) : lower === 't' ? toSeconds(c) : c; };
  const cmp = lower === 'a' ? COLLATE.compare : (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  let order;
  if (lower === 'f') {
    // sort-subr with the user's functions: a key's field text is positions in the buffer (1-based) from where its text starts to the end of the line
    const starts = [];
    let at = 1;
    for (const l of t.lines) { starts.push(at); at += l.length + 1; }
    const entries = [];
    for (let i = from; i <= to; i++) {
      const row = t.lines[i];
      const f = Math.min(fieldStart(row, idx), row.length);
      entries.push({ cell: (t.rows[i - t.start].cells[idx] ?? '').trim(), from: starts[i] + f, to: starts[i] + row.length, text: row.slice(f) });
    }
    try { order = fn.order(entries, kind === 'F').map((k) => from + k); } catch (e) { return { ...here(text, line, col), error: e.message }; } // an error in the user's function leaves the table as it was
  } else {
    order = Array.from({ length: to - from + 1 }, (_, k) => from + k).map((i) => ({ i, k: key(i) }));
    const sign = kind !== lower ? -1 : 1; // a capital reverses the order, and rows that compare equal keep theirs
    order.sort((a, b) => sign * cmp(a.k, b.k) || a.i - b.i);
    order = order.map((o) => o.i);
  }
  const lines = t.lines.slice(t.start, t.end);
  order.forEach((i, k) => { lines[from - t.start + k] = t.lines[i]; });
  return here(splice(text, t.start, t.end, lines), line, Math.min(col, lines[line - t.start].length));
}

/** C-c ?: where the cursor is, as Org words it. */
export function fieldInfo(text, line, col) {
  const t = load(text, line);
  if (!t) return null;
  let row = 0;
  for (let i = t.start; i <= line; i++) if (!t.rows[i - t.start].rule) row++;
  const c = fieldAt(t.lines[line], col) + 1; // before the first bar it is column 0, as Org counts
  let letters = '';
  for (let n = c; n > 0; n = Math.floor((n - 1) / 26)) letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return `line @${row}, col $${c}, ref @${row}$${c} or ${letters}${row}`;
}

/** An empty table of `columns` by `rows` lines, with a rule after the first, inserted before the line. */
export function createTable(text, line, columns = 5, rows = 2, col = 0) {
  const cell = `|${'   |'.repeat(columns)}`;
  const rule = `|${Array(columns).fill('---').join('+')}|`;
  const ls = splitLines(text);
  const at = Math.min(line, ls.length);
  const here0 = ls[at]?.text ?? '';
  const before = here0.slice(0, col);
  const after = here0.slice(col);
  if (before.trim() === '') {
    const add = (rows > 1 ? [cell, rule, ...Array(rows - 1).fill(cell)] : [cell]).map((x) => before + x);
    const out = ls.length === 0 ? `${add.join('\n')}\n` : splice(text, at, at, add);
    return tableAt(text, at) ? here(align(out, at, 0).text, at, 0) : here(out, at, 0); // inside a table the new rows join it and the table is aligned
  }
  // Org 9.7.11 observed: with text before the cursor the rule comes first and the row before it is not made
  const last = after === '' && ls[at].eol === ''; // at the end of a file without a final newline nothing is left for a line after it
  const add = [before, rule, ...Array(rows).fill(cell), ...(last ? [] : [after])];
  const out = splice(text, at, at + 1, add) + (last ? '\n' : '');
  return tableAt(out, at) ? align(out, at, before.length) : here(out, at, 0); // in a row its fields before the cursor and the new rows are one table
}

/** Splits delimited text into rows of fields. `sep` is 'guess', 'tab', 'comma', a number of spaces, or a regexp source. */
export function splitDelimited(lines, sep = 'guess') {
  const csv = (s) => {
    const out = [];
    let cur = '';
    let q = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { if (ch === '"' && s[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"' && cur === '') q = true;
      else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return out;
  };
  let how = sep;
  const every = (ch) => lines.every((l) => l === '' || l.includes(ch));
  if (sep === 'guess') how = every('\t') ? 'tab' : every(',') ? 'comma' : 1; // Org 9.7.11 observed: tab or comma when every line has one
  // Org 9.7.11 observed: a bar is a separator in every mode
  const bars = (f) => f.flatMap((c) => c.split('|')).map((c) => c.trim());
  return lines.map((l) => {
    if (how === 'tab') return bars(l.split('\t'));
    if (how === 'comma') return bars(csv(l));
    if (typeof how === 'number') return bars(l.trim().split(new RegExp(` {${how},}|\\t+`)));
    const parts = l.split(new RegExp(how));
    if (parts.length > 1 && parts[parts.length - 1] === '') parts.pop(); // a separator at the end of a line makes no empty field
    return bars(parts);
  });
}

/** Turns lines [from, to) into an aligned table. */
export function convertRegion(text, from, to, sep = 'guess') {
  const ls = linesOf(text);
  const part = ls.slice(from, to);
  const fields = splitDelimited(part.map((l) => l.trim() === '' ? '' : l), sep);
  const rows = fields.map((f, i) => (part[i].trim() === '' ? readRow('| |') : { indent: '', rule: false, raw: f, cells: f }));
  const lines = layout(rows, '').lines;
  return here(splice(text, from, to, lines), from, 0);
}

/**
 * org-table-import: the text goes in at the cursor and the lines it fills become a table.
 * @param {string} imported the file's text @param {number} offset where the cursor is @param {string | number} [sep] as for convertRegion
 */
export function importText(text, offset, imported, sep = 'guess') {
  if (imported === '') throw new Error('Nothing to import');
  const t = text.slice(0, offset) + imported + text.slice(offset);
  const from = text.slice(0, offset).split('\n').length - 1;
  const to = from + imported.replace(/\n$/, '').split('\n').length;
  return convertRegion(t, from, to, sep);
}

/** Whether the position is in a data field of a table row (not on a rule, before the first bar or after the last one). */
export function inDataField(text, line, col) {
  const t = load(text, line);
  return !!t && !t.rows[line - t.start].rule && place(t.lines[line], col) === 'in';
}

/** The table as rows of strings, with 'hline' for each rule (org-table-to-lisp). */
export function toLisp(text, line) {
  const t = load(text, line);
  return t ? t.rows.map((r) => (r.rule ? 'hline' : r.cells)) : null;
}

/** Rows become columns and columns rows; rules go. */
export function transpose(text, line) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, 0), ...NOT_IN_TABLE };
  const data = t.rows.filter((r) => !r.rule);
  const n = columnInfo(t.rows).n;
  const rows = Array.from({ length: n }, (_, j) => ({ indent: t.indent, rule: false, raw: [], cells: data.map((r) => r.cells[j] ?? '') }));
  const out = splice(text, t.start, t.end, layout(rows, t.indent).lines);
  return here(out, t.start, t.indent.length + 2);
}

/** Aligns lines of table text, for code that builds a table (capture). */
export function alignLines(lines) {
  const rows = lines.map(readRow);
  return layout(rows, rows[0]?.indent ?? '').lines;
}

/** What a view needs to draw the table at `line`: rows of cells (rules have none), each column's alignment and width cookie. */
export function tableView(text, line) {
  const t = load(text, line);
  if (!t) return null;
  const { n, align } = columnInfo(t.rows);
  const limit = Array.from({ length: n }, (_, j) => {
    for (const r of t.rows) { const k = r.rule ? null : COOKIE.exec(r.cells[j] ?? ''); if (k?.[2]) return Number(k[2]); }
    return null;
  });
  const rows = t.rows.map((r, i) => ({ line: t.start + i, rule: r.rule, cells: Array.from({ length: r.rule ? 0 : n }, (_, j) => r.cells[j] ?? ''), cookies: !r.rule && r.cells.some((c) => COOKIE.test(c)) && r.cells.every((c) => c === '' || COOKIE.test(c)) }));
  return { start: t.start, end: t.end, n, align, limit, rows };
}

/** The 0-based field the column of the line is in, and the number of the row among the table's data rows (1-based), or null outside a table. */
export function fieldIndex(text, line, col) {
  const t = load(text, line);
  if (!t) return null;
  let row = 0;
  for (let i = t.start; i <= line; i++) if (!t.rows[i - t.start].rule) row++;
  return { field: Math.max(fieldAt(t.lines[line], col), 0), row, rule: t.rows[line - t.start].rule };
}

/** The column within its line where field `j` of the row at `line` starts, so the row commands can be aimed at a tapped cell. */
export function cellCol(text, line, j) {
  const s = linesOf(text)[line] ?? '';
  return fieldStart(s, j);
}

/** Replaces the text of field `j` in the row at `line` and aligns the table. */
export function setField(text, line, j, value) {
  const t = load(text, line);
  if (!t || t.rows[line - t.start].rule) return { ...here(text, line, 0), ...NOT_IN_TABLE };
  if (value.includes('|')) return { ...here(text, line, cellCol(text, line, j)), error: 'A cell cannot contain |' };
  const n = columnInfo(t.rows).n;
  const lines = t.lines.slice(t.start, t.end);
  lines[line - t.start] = setCell(t.rows[line - t.start], j, value.replace(/\n/g, ' ').trim(), Math.max(n, j + 1));
  return goField(splice(text, t.start, t.end, layout(lines.map(readRow), t.indent).lines), line, j);
}

/** org-table-sum without a region: the numbers in the field's column, as Emacs prints them; null outside a table. */
export function sumColumn(text, line, col) {
  const t = load(text, line);
  if (!t || place(t.lines[line], col) !== 'in') return null;
  const j = Math.max(fieldAt(t.lines[line], col), 0);
  let sum = 0;
  let point = false;
  for (const r of t.rows) if (!r.rule && NUMBER.test((r.cells[j] ?? '').trim())) { sum += Number((r.cells[j]).trim()); point ||= r.cells[j].includes('.'); }
  const s = String(Math.round(sum * 1e10) / 1e10);
  return point && !s.includes('.') ? `${s}.0` : s; // one number with a decimal point makes the sum one too
}

/** org-table-blank-field: empties the field and re-aligns; the cursor stays at the field start. */
export function blankField(text, line, col) {
  const t = load(text, line);
  if (!t) return { ...here(text, line, col), ...NOT_IN_TABLE };
  if (t.rows[line - t.start].rule || place(t.lines[line], col) !== 'in') return { ...here(text, line, col), error: NOT_FIELD };
  const s = t.lines[line];
  const j = Math.max(fieldAt(s, col), 0);
  const from = barAt(s, j) + 1;
  const to = s.indexOf('|', from) < 0 ? s.length : s.indexOf('|', from);
  const next = `${s.slice(0, from)}${' '.repeat(stringWidth(s.slice(from, to)))}${s.slice(to)}`;
  return here(splice(text, line, line + 1, [next]), line, fieldStart(next, j));
}

/** Reads the table at `line` as rows of cell texts (null for a rule), lets `edit` return the new rows, and writes them back aligned. Returns null outside a table. */
export function editTable(text, line, edit) {
  const t = load(text, line);
  if (!t) return null;
  const next = edit(t.rows.map((r) => (r.rule ? null : [...r.cells])));
  const rows = next.map((c) => (c === null ? { indent: t.indent, rule: true, raw: [], cells: [] } : { indent: t.indent, rule: false, raw: c, cells: c }));
  return { text: splice(text, t.start, t.end, layout(rows, t.indent).lines), start: t.start, end: t.end };
}

/** A row's text around `pos`: the line's start, and the next bar after `pos` on it (-1 when there is none); null when `pos` is not after the first bar of a table line. */
function fieldEdge(text, pos) {
  const start = text.lastIndexOf('\n', pos - 1) + 1;
  const end = text.indexOf('\n', pos) < 0 ? text.length : text.indexOf('\n', pos);
  const first = /^[ \t]*\|/.exec(text.slice(start, end));
  if (!first || pos < start + first[0].length) return null;
  const bar = text.slice(pos, end).indexOf('|');
  return { start, bar: bar < 0 ? -1 : pos + bar };
}
/** A letter was typed just before `pos`: when the field ends in two blanks one of them goes, so the bars stay in line (conformance 0.1.258 type). */
export function typedInField(text, pos) {
  if (/[|\n]/.test(text[pos - 1] ?? '|')) return text;
  const f = fieldEdge(text, pos);
  if (!f || f.bar < 0 || text.slice(Math.max(pos, f.bar - 2), f.bar) !== '  ') return text;
  return text.slice(0, f.bar - 1) + text.slice(f.bar);
}
/** The character `gone` was deleted at `pos`: a blank before the next bar takes its place (conformance 0.1.258 delete-char, delete-back). */
export function deletedInField(text, pos, gone) {
  if (gone.length !== 1 || /[|\n]/.test(gone)) return text;
  const f = fieldEdge(text, pos);
  return !f || f.bar < 0 ? text : `${text.slice(0, f.bar)} ${text.slice(f.bar)}`;
}
