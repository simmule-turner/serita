// The commands on a table's formulas: recalculating it and reading or changing its #+TBLFM: lines.
// The calculation itself is core/tblfm.js; this module finds the lines and keeps the messages Org gives.

import { tableAt, editTable, fieldIndex, fieldInfo as placeInfo, inDataField, toLisp } from './table.js';
import { recalc, splitFormulas } from './tblfm.js';

const TBLFM = /^[ \t]*#\+TBLFM:/i;
const MAX_ITERATIONS = 10;

/** The table that `line` belongs to (a table line or one of its #+TBLFM: lines): { start, end, tblfm: [lines] }, or null. */
export function formulaLines(text, line) {
  const lines = text.split('\n');
  let at = line;
  while (at > 0 && TBLFM.test(lines[at] ?? '')) at--;
  const t = tableAt(text, at);
  if (!t) return null;
  const tblfm = [];
  for (let i = t.end; TBLFM.test(lines[i] ?? ''); i++) tblfm.push(i);
  return { start: t.start, end: t.end, tblfm };
}

/** The formulas of the table, each { lhs, rhs, flags, source, line }; `source` is the text as written. */
export function formulasOf(text, line) {
  const f = formulaLines(text, line);
  if (!f) return null;
  const lines = text.split('\n');
  const out = [];
  for (const n of f.tblfm) {
    for (const source of splitFormulas(lines[n])) {
      const eq = source.indexOf('=');
      if (eq < 0) continue;
      const rest = source.slice(eq + 1);
      const semi = rest.indexOf(';');
      out.push({ lhs: source.slice(0, eq).trim(), rhs: semi < 0 ? rest : rest.slice(0, semi), flags: semi < 0 ? '' : rest.slice(semi + 1), source, line: n });
    }
  }
  return out;
}

const dataRowNumber = (text, f, line) => {
  const lines = text.split('\n');
  if (/^\s*\|\s*-/.test(lines[line])) return 0; // a horizontal line has no row to do
  let n = 0;
  for (let i = f.start; i <= line && i < f.end; i++) if (!/^\s*\|\s*-/.test(lines[i])) n++;
  return n;
};

/** Org's table commands use the first #+TBLFM: line of a table. */
const applyAll = (text, f, opts) => {
  const r = recalc(text, f.tblfm[0], opts);
  return r.error ? r : { text: r.text };
};

/**
 * Recalculates the table at `line`. mode is 'row' (C-c *), 'all' (C-u C-c *), 'iterate' (C-u C-u C-c *) or 'line' (C-c C-c on a #+TBLFM: line, which applies only that line).
 * Returns { text, message? } or { text, error }.
 * @param {string} text @param {number} line @param {'row'|'all'|'iterate'|'line'} mode @param {object} [opts]
 */
export function recalculate(text, line, mode, opts = {}) {
  const r = recalculateRun(text, line, mode, opts);
  return opts.trace ? { ...r, trace: opts.trace } : r;
}

function recalculateRun(text, line, mode, opts) {
  const f = formulaLines(text, line);
  if (!f) return { text, error: 'Not in table' };
  if (mode === 'line') {
    const r = recalc(text, line, opts);
    return r.error ? r : { text: r.text };
  }
  if (f.tblfm.length === 0) return { text };
  if (mode === 'row') {
    if (/^\s*\|\s*[!^_$/]\s*\|/.test(text.split('\n')[line] ?? '')) return { text, message: 'Re-applying formulas... done' }; // a row marked ! ^ _ $ or / takes no formulas
    const r = applyAll(text, f, { ...opts, only: dataRowNumber(text, f, line) });
    return r.error ? r : { text: r.text, message: 'Re-applying formulas... done' };
  }
  if (mode === 'whole') return applyAll(text, f, opts);
  if (mode === 'all') {
    if (TBLFM.test(text.split('\n')[line] ?? '')) { const ls = text.split('\n'); ls[line] = ` ${ls[line]}`; return { text: ls.join('\n') }; }
    return applyAll(text, f, opts);
  }
  let cur = text;
  for (let i = 1; i <= MAX_ITERATIONS; i++) {
    const r = applyAll(cur, formulaLines(cur, f.start) ?? f, opts);
    if (r.error) return r;
    if (r.text === cur) return { text: cur, message: `Convergence after ${i} iterations` };
    cur = r.text;
  }
  return { text: cur, error: `No convergence after ${MAX_ITERATIONS} iterations` };
}

/** What TAB, S-TAB, RET and C-c C-c first do in a table: a row marked # has its formulas applied again (org-table-maybe-recalculate-line). Returns { text, message? }. */
export function autoRecalc(text, line) {
  if (!/^\s*\|\s*#\s*\|/.test(text.split('\n')[line] ?? '')) return { text };
  const f = formulaLines(text, line);
  if (!f || f.tblfm.length === 0) return { text };
  const r = recalculate(text, line, 'row');
  return r.error ? { text } : r;
}

/** Recalculates every table that has a #+TBLFM: line (org-table-recalculate-buffer-tables), silently. */
export function recalculateBuffer(text, opts = {}) {
  let out = text;
  let count = 0;
  for (let i = 0; i < out.split('\n').length; i++) {
    const lines = out.split('\n');
    if (!TBLFM.test(lines[i]) || TBLFM.test(lines[i - 1] ?? '')) continue;
    const f = formulaLines(out, i);
    if (!f) continue;
    const r = applyAll(out, f, opts);
    if (r.error) return { text, error: r.error };
    out = r.text;
    count++;
  }
  return { text: out, count };
}

/** org-table-iterate-buffer-tables: recalculates every table over and over until the buffer stops changing. */
export function iterateBuffer(text, opts = {}) {
  let cur = text;
  for (let i = 1; i <= MAX_ITERATIONS; i++) {
    const next = recalculateBuffer(cur, opts).text;
    if (next === cur) return { text: cur, message: `Convergence after ${i} iterations` };
    cur = next;
  }
  return { text: cur, error: `No convergence after ${MAX_ITERATIONS} iterations` };
}

/**
 * Sets, replaces or (with an empty rhs) removes the formula for `lhs`, keeping it with the table's #+TBLFM: line; a table without one gets a line after it.
 * `rhs` is the expression with its flags, as typed after the `=`.
 */
export function setFormula(text, line, lhs, rhs) {
  const f = formulaLines(text, line);
  if (!f) return { text, error: 'Not in table' };
  const lines = text.split('\n');
  const body = rhs.trim();
  const keep = [];
  let found = false;
  const all = formulasOf(text, line);
  for (const x of all) {
    if (x.lhs === lhs) { found = true; if (body) keep.push(`${lhs}=${body}`); } else keep.push(x.source);
  }
  if (!found && body) keep.push(`${lhs}=${body}`);
  if (body) keep.sort((x, y) => formulaOrder(lhsOf(x), lhsOf(y)));
  const first = f.tblfm.length ? f.tblfm[0] : f.end;
  const removed = f.tblfm.length;
  const next = keep.length ? [`#+TBLFM: ${keep.join('::')}`] : [];
  lines.splice(first, removed, ...next);
  return { text: lines.join('\n') };
}

/** A formula as it is typed, with references such as B3 and B& (the field of column B in this row) as @3$2 and $2 (org-table-use-standard-references; conformance 0.1.261). Flags and strings stay. */
export function fromLetters(formula) {
  const semi = formula.search(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  const body = semi < 0 ? formula : formula.slice(0, semi);
  const column = (s) => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
  return body.replace(/"[^"]*"|(?<![\w$@#])([A-Za-z]{1,2})(\d+|&)(?![\w(])/g, (m, col, row) => (col === undefined ? m : `${row === '&' ? '' : `@${row}`}$${column(col)}`)) + (semi < 0 ? '' : formula.slice(semi));
}
/** What C-c ? says: the place of the field, and the formula that sets it, its own before its column's. */
export function fieldInfo(text, line, col) {
  const info = placeInfo(text, line, col);
  const at = /@(\d+)\$(\d+)/.exec(info ?? '');
  if (!at) return info;
  const list = formulasOf(text, line) ?? [];
  const f = list.find((x) => x.lhs === at[0]) ?? list.find((x) => x.lhs === `$${at[2]}`);
  return f ? `${info}, formula: ${f.source}` : info;
}
/** C-c C-c in a field that starts with =: the expression becomes the column's formula and that row is calculated. Null when the field does not start with =. */
export function evalFieldFormula(text, line, j) {
  const f = formulaLines(text, line);
  if (!f) return null;
  const cells = text.split('\n')[line].trim().replace(/^\||\|$/g, '').split('|');
  const m = /^=(?!=)(.*)$/.exec((cells[j] ?? '').trim());
  if (!m || !m[1].trim()) return null;
  return applyFormula(text, line, j, `$${j + 1}`, m[1].trim());
}

/** C-c =: keeps the formula with the table and calculates the field at the cursor alone (a column formula too; conformance 0.1.258 formula). */
export function applyFormula(text, line, j, lhs, typed) {
  const rhs = fromLetters(typed);
  const set = setFormula(text, line, lhs, rhs);
  if (set.error || !rhs.trim()) return set;
  const f = formulaLines(set.text, line);
  const lines = set.text.split('\n');
  const kept = lines[f.tblfm[0]];
  lines[f.tblfm[0]] = `#+TBLFM: ${isColumnLhs(lhs) ? `@${dataRowNumber(set.text, f, line)}$${j + 1}` : lhs}=${rhs.trim()}`;
  const r = recalc(lines.join('\n'), f.tblfm[0], {});
  if (r.error) return { text: set.text, error: r.error };
  const out = r.text.split('\n');
  out[f.tblfm[0]] = kept;
  return { text: out.join('\n') };
}

const lhsOf = (source) => source.slice(0, source.indexOf('=')).trim();
const isColumnLhs = (lhs) => /^\$[-+]?[\w<>#]+$/.test(lhs);
const isNamedLhs = (lhs) => /^\$[A-Za-z_]\w*$/.test(lhs);
const isRelativeLhs = (lhs) => /^@[-+I<>]/.test(lhs);

const lhsRank = (l) => (isRelativeLhs(l) ? 0 : isNamedLhs(l) ? 3 : isColumnLhs(l) ? 1 : 2);
/** The order Org keeps formulas in: row targets, columns, fields and names, each by their numbers. */
function formulaOrder(a, b) {
  if (lhsRank(a) !== lhsRank(b)) return lhsRank(a) - lhsRank(b);
  if (lhsRank(a) !== 0) {
    const x = (a.match(/\d+/g) ?? []).map(Number); const y = (b.match(/\d+/g) ?? []).map(Number);
    for (let k = 0; k < Math.max(x.length, y.length); k++) if ((x[k] ?? -1) !== (y[k] ?? -1)) return (x[k] ?? -1) - (y[k] ?? -1);
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The text C-c ' edits. Formulas come in the order: row targets (@>$2, @I$1), column formulas, single fields and ranges (@2$3), named fields. */
export function editorText(text, line) {
  const list = formulasOf(text, line) ?? [];
  const sorted = [...list].sort((a, b) => formulaOrder(a.lhs, b.lhs));
  const out = [];
  let headed = false;
  for (const f of sorted) {
    const r = lhsRank(f.lhs);
    const head = r === 0 || (r === 2 && !headed) ? '# Field and Range Formulas' : r === 1 ? '# Column Formulas' : r === 3 ? '# Named Field Formulas' : null;
    if (head && !out.includes(head)) { if (out.length) out.push(''); out.push(head); }
    headed = true;
    out.push(`${f.lhs} = ${f.source.slice(f.lhs.length + 1)}`);
  }
  return out.length ? `${out.join('\n')}\n` : '';
}

/**
 * Installs what C-c ' edited as the table's #+TBLFM: line. Blank lines, lines starting with # and lines without a left side, an = and a right side are skipped;
 * a left side given twice is an error.
 */
export function installFormulas(text, line, edited) {
  const f = formulaLines(text, line);
  if (!f) return { text, error: 'Not in table' };
  const items = [];
  const seen = new Set();
  for (const l of edited.split('\n')) {
    const m = /^\s*(@[-+I<>0-9$.]+|\$[-\w<>#]+)\s*=\s*(\S.*?)\s*$/.exec(l.replace(/^(\s*)([A-Za-z]{1,2}(?:\d+|&))(?=\s*=)/, (_, s, ref) => s + fromLetters(ref)));
    if (!m || l.trim().startsWith('#')) continue;
    if (seen.has(m[1])) return { text, error: `Double definition of formula for ${m[1]}` };
    seen.add(m[1]);
    items.push(`${m[1]}=${fromLetters(m[2])}`);
  }
  const lines = text.split('\n');
  const next = `#+TBLFM: ${items.join('::')}`;
  if (f.tblfm.length) lines.splice(f.tblfm[0], f.tblfm.length, next); else lines.splice(f.end, 0, next);
  return { text: lines.join('\n'), message: 'New formulas installed - press C-u C-c C-c to apply.' };
}

/** The formula debugger's substitution history of one field, as Org prints it. */
export function historyText(r) {
  return `Substitution history of formula\nOrig:   ${r.orig}\n$xyz->  ${r.xyz}\n@r$c->  ${r.rc}\n$1->    ${r.subst}\nResult: ${r.result}\nFormat: ${r.format}\nFinal:  ${r.final}\n`;
}

// ---- Rectangles and marks ---------------------------------------------------------------------------------------------------

/** The text of a table's cells in a rectangle: from the field at one corner to the field at the other, data rows only. Cells keep their spaces. */
function rectOf(text, a, b) {
  if (!inDataField(text, a.line, a.col) || !inDataField(text, b.line, b.col)) return null;
  const p = fieldIndex(text, a.line, a.col); const q = fieldIndex(text, b.line, b.col);
  if (!p || !q) return null;
  return { rows: [Math.min(p.row, q.row), Math.max(p.row, q.row)], cols: [Math.min(p.field, q.field), Math.max(p.field, q.field)] };
}

/**
 * org-table-copy-region and, with `cut`, org-table-cut-region: the cells in the rectangle between two positions.
 * @returns {{ clip: string[][], text: string } | null} the cells as text (null outside a table); `text` is the table with the cells emptied when cut
 */
export function copyRectangle(text, a, b, cut = false) {
  const r = rectOf(text, a, b);
  if (!r) return null;
  const last = Math.max(a.line, b.line) + 1; // the cursor goes to the line after the cells (conformance 0.1.258 copy-tree, cut-tree)
  const clip = [];
  const t = editTable(text, a.line, (rows) => {
    let row = 0;
    return rows.map((cells) => {
      if (cells === null) return null;
      row++;
      if (row < r.rows[0] || row > r.rows[1]) return cells;
      const raw = [];
      for (let j = r.cols[0]; j <= r.cols[1]; j++) raw.push(` ${cells[j] ?? ''} `);
      clip.push(raw);
      return cut ? cells.map((c, j) => (j >= r.cols[0] && j <= r.cols[1] ? '' : c)) : cells;
    });
  });
  return { clip, text: cut ? t.text : text, line: last };
}

/** org-table-paste-rectangle: the cells go in from the field at the cursor; rows and columns are added when they run past the table. */
export function pasteRectangle(text, line, col, clip) {
  if (!clip || !clip.length) return { text, error: 'First cut/copy a region to paste!' };
  const at = fieldIndex(text, line, col);
  if (!at || !inDataField(text, line, col)) return { text, error: 'Not in table data field' };
  const t = editTable(text, line, (rows) => {
    const out = rows.map((r) => (r === null ? null : [...r]));
    const dataAt = out.map((r, i) => (r === null ? -1 : i)).filter((i) => i >= 0);
    const width = Math.max(...dataAt.map((i) => out[i].length));
    clip.forEach((cells, k) => {
      let i = dataAt[at.row - 1 + k];
      if (i === undefined) { out.push(Array.from({ length: width }, () => '')); i = out.length - 1; }
      cells.forEach((c, j) => { while (out[i].length <= at.field + j) out[i].push(''); out[i][at.field + j] = c.trim(); });
    });
    return out;
  });
  let k = 0; let to = line;
  const rows = t.text.split('\n');
  for (let i = t.start; i <= line; i++) if (!/^\s*\|-/.test(rows[i])) { k++; to = i; }
  return { text: t.text, line: to, field: at.field };
}

const MARK_CYCLE = { '': '#', '#': '*', '*': '' };

/** org-table-rotate-recalc-marks: the mark in the first column of the row goes ' ' to '#' to '*' and back; a table with no marks column gets one. */
export function rotateMark(text, line, col = 0) {
  const at = fieldIndex(text, line, 0);
  if (!at) return { text, error: 'Not in table' };
  if (at.rule) return { text, line, col, error: 'Not at a table data line' };
  const marked = toLisp(text, line).some((r) => r !== 'hline' && ['#', '*', '!', '^', '_', '$', '/'].includes(r[0]));
  const r = editTable(text, line, (rows) => {
    let row = 0;
    return rows.map((cells) => {
      if (cells === null) return null;
      row++;
      const own = marked ? [...cells] : ['', ...cells];
      if (row === at.row) own[0] = MARK_CYCLE[own[0].trim()] ?? own[0];
      return own;
    });
  });
  const s = r.text.split('\n')[line];
  if (marked) return { text: r.text, line, col: Math.min(col, s.length) };
  // a new first column moves every column one on, in the formulas too, and the cursor stays in its field (conformance 0.1.257 recalc-mark)
  const field = col <= text.split('\n')[line].indexOf('|') ? 0 : (fieldIndex(text, line, col)?.field ?? 0) + 1;
  let bar = -1;
  for (let i = 0; i <= field; i++) bar = s.indexOf('|', bar + 1);
  return { text: shiftColumns(r.text, line, 1), line, col: bar < 0 || bar + 2 > s.length ? s.length : bar + 2 };
}

/** The column numbers from `from` on in the table's formulas, moved by `by`. */
export function shiftColumns(text, line, from, by = 1) {
  const t = formulaLines(text, line);
  if (!t) return text;
  const lines = text.split('\n');
  for (const n of t.tblfm) lines[n] = lines[n].replace(/\$(\d+)/g, (all, k) => (Number(k) >= from ? `$${Number(k) + by}` : all));
  return lines.join('\n');
}
