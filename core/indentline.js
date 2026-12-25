// TAB on a line that is not a heading, list item or table row: Org re-indents it (org-indent-line). Pure: text in, the new line out.
// A line that continues an element takes the indentation of the line above it; the first line of an element takes the indentation of
// its parent's contents (a list item's text, a block's body, otherwise column 0, as org-adapt-indentation is nil).

import { withBullets } from './editsettings.js';
import { columnOf, indentTo } from './plaintext.js';

const HEADING = /^\*+( |$)/;
const ITEM = withBullets((b) => new RegExp(`^([ \\t]*)(${b})([ \\t]+|$)`));
const BEGIN = /^[ \t]*#\+begin_(\S+)/i;
const END = /^[ \t]*#\+end_(\S+)/i;
const PROPERTY = /^([ \t]*):([^\s:]+):([ \t]+)(\S.*)$/;
const DRAWER = /^[ \t]*:([^\s:]+):[ \t]*$/;
const blank = (l) => /^[ \t]*$/.test(l);
const indentOf = (l) => columnOf(/^[ \t]*/.exec(l)[0]);
const blanksOf = (l) => /^[ \t]*/.exec(l)[0].length;
/** Blanks up to a column, tabs first, as Emacs writes them. */
export const spaces = (n) => indentTo(0, n);
const isItem = (l) => { const m = ITEM().exec(l); return !!m && !(m[2] === '*' && m[1] === ''); };
const boundary = (l) => HEADING.test(l) || /^[ \t]*#(\+| |$)/.test(l) || /^[ \t]*:END:[ \t]*$/i.test(l) || /^[ \t]*\|/.test(l) || /^[ \t]*-{5,}[ \t]*$/.test(l) || DRAWER.test(l);

/** The innermost block or drawer line `n` is inside: {name, line, indent} or null. */
function enclosing(lines, n) {
  const open = [];
  for (let i = 0; i < n; i++) {
    const l = lines[i];
    let m;
    if ((m = BEGIN.exec(l))) open.push({ name: m[1].toLowerCase(), line: i, indent: indentOf(l) });
    else if ((m = END.exec(l))) { const k = open.map((o) => o.name).lastIndexOf(m[1].toLowerCase()); if (k >= 0) open.length = k; }
    else if (/^[ \t]*:END:[ \t]*$/i.test(l)) { const k = open.map((o) => o.name).lastIndexOf(':drawer'); if (k >= 0) open.length = k; }
    else if ((m = DRAWER.exec(l)) && !/^end$/i.test(m[1])) open.push({ name: ':drawer', title: m[1], line: i, indent: indentOf(l) });
  }
  return open.length ? open[open.length - 1] : null;
}

/** The list item whose text line `n` belongs to, or null. */
function itemParent(lines, n, within, past = false) {
  const cur = indentOf(lines[n]);
  let lowest = Infinity;
  let blanks = 0;
  for (let i = n - 1; i >= within; i--) {
    const l = lines[i];
    if (blank(l)) { if (++blanks >= 2) return null; continue; }
    blanks = 0;
    if (HEADING.test(l) || (!past && (BEGIN.test(l) || END.test(l)))) return null;
    const ind = indentOf(l);
    if (isItem(l) && ind < cur && lowest > ind) return { line: i, indent: ind, width: ITEM().exec(l)[0].length - ind };
    lowest = Math.min(lowest, ind);
  }
  return null;
}

/** org-adapt-indentation: the text right under a headline, and with `t` or `headline-data` the planning line, is indented under the headline's stars plus one. */
function adaptIndent(lines, n, adapt) {
  if (adapt !== 't' && adapt !== 'headline-data') return null;
  const PLANNING = /^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/;
  const planning = PLANNING.test(lines[n]);
  if (!planning && adapt !== 't') return adapt === 'headline-data' && /^[ \t]/.test(lines[n]) && /^\*+[ \t]/.test(lines[n - 1] ?? '') ? 'keep' : null; // headline-data leaves text under a headline alone
  if (/^[ \t]*:[^\s:]+:[ \t]*$/.test(lines[n])) return null; // drawers keep their place
  let k = n - 1;
  if (!planning && k >= 0 && PLANNING.test(lines[k])) k--;
  const m = k >= 0 ? /^(\*+)[ \t]/.exec(lines[k]) : null;
  return m ? m[1].length + 1 : null;
}

/** A blank line goes under the text above it: in line with a paragraph, or with the text of a list item (conformance 0.1.257 tab). */
function blankIndent(lines, n) {
  let k = n - 1;
  while (k >= 0 && blank(lines[k])) k--;
  const none = blank(lines[n]) && lines[n] !== '' ? 0 : null;
  const box = enclosing(lines, n);
  if (k < 0 || n - k > 2 || (box && (k <= box.line || !/^(?::drawer|quote|center)$/.test(box.name)))) return none;
  if (boundary(lines[k])) { const it = HEADING.test(lines[k]) ? null : itemParent(lines, k, box ? box.line + 1 : 0, true); return it ? it.indent + it.width : none; } // after a block or a table: the text of the item they are in
  if (isItem(lines[k])) return ITEM().exec(lines[k])[0].length;
  return indentOf(lines[k]);
}

/**
 * What TAB does to line `n` (0-based) of `text`: {indent} the line's new indentation, {align} the new text of a property line, or null when it stays.
 * Lines of a source block are left to the language's own indentation rules (app/ui/babel.js).
 */
export function tabLine(text, n, { adapt = 'nil' } = {}) {
  const lines = text.split('\n');
  const line = lines[n];
  if (line === undefined || HEADING.test(line) || isItem(line)) return null;
  if (blank(line)) { const indent = blankIndent(lines, n); return indent === null ? null : { indent }; }
  const box = enclosing(lines, n);
  if (box && box.name === 'src') return null;
  if (box && box.name === ':drawer' && /^properties$/i.test(box.title)) {
    const m = PROPERTY.exec(line);
    if (!m) return null;
    const key = `:${m[2]}:`;
    return { align: `${m[1]}${key.padEnd(10)} ${m[4]}` };
  }
  const base = box ? box.indent : 0;
  const here = BEGIN.exec(line) || END.exec(line);
  if (/^[ \t]*:END:[ \t]*$/i.test(line) && box && box.name === ':drawer') return { indent: box.indent };
  if (END.exec(line) && box) return { indent: box.indent };
  const verbatim = box && ['example', 'export', 'comment', 'verse'].includes(box.name) || box && box.name === ':drawer';
  const prev = lines[n - 1];
  const first = box && n === box.line + 1;
  if (verbatim) return { indent: first ? box.indent : indentOf(prev) };
  const item = itemParent(lines, n, box ? box.line + 1 : 0);
  if (item) return { indent: item.indent + item.width };
  const startsElement = here || boundary(line);
  const inList = prev !== undefined && !blank(prev) && (isItem(prev) || itemParent(lines, n - 1, box ? box.line + 1 : 0));
  if (n === 0 || (box && first) || blank(prev) || startsElement || boundary(prev) || inList) {
    const lead = box ? null : adaptIndent(lines, n, adapt);
    if (lead === 'keep') return null;
    return { indent: lead ?? base };
  }
  return { indent: indentOf(prev) };
}

/** Applies it: the text, the caret and whether anything changed. The caret goes to the indentation when it was inside it and keeps its place in the text otherwise. */
export function tab(text, pos, opts = {}) {
  const lines = text.split('\n');
  let n = 0;
  let start = 0;
  while (start + lines[n].length < pos) { start += lines[n].length + 1; n++; }
  const r = tabLine(text, n, opts);
  if (!r) return null;
  const old = indentOf(lines[n]);
  const was = blanksOf(lines[n]);
  const col = pos - start;
  if (r.align !== undefined) {
    if (r.align === lines[n]) return { text, pos };
    lines[n] = r.align;
    return { text: lines.join('\n'), pos };
  }
  if (r.indent === old) return { text, pos: col < was ? start + was : pos };
  const ws = spaces(r.indent);
  lines[n] = ws + lines[n].slice(was);
  return { text: lines.join('\n'), pos: start + (col <= was ? ws.length : col + (ws.length - was)) };
}

/** TAB with a region: every line it touches is indented as TAB would do it, one after the other (conformance 0.1.258 indent-region). */
export function tabRegion(text, from, to, opts = {}) {
  const row = (p) => text.slice(0, p).split('\n').length - 1;
  let out = text;
  for (let n = row(from); n <= row(to); n++) {
    const rows = out.split('\n');
    if (blank(rows[n])) continue;
    const s = rows.slice(0, n).reduce((k, l) => k + l.length + 1, 0);
    out = tab(out, s, opts)?.text ?? out;
  }
  return out;
}

/** The indentation a new line has when it comes in above line `n` (or after the last one): under the text it would belong to. */
export function newLineIndent(text, n, opts = {}) {
  const lines = text.split('\n');
  lines.splice(n, 0, '');
  return tabLine(lines.join('\n'), n, opts)?.indent ?? 0;
}
