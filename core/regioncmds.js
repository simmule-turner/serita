// M-; and M-q on a region (Emacs 30.1, conformance 0.1.140): comment-or-uncomment-region and fill-region, for Emacs Lisp, Org and plain text.
import { indentOf } from './lisp-indent.js';
import { columnOf, indentTo } from './plaintext.js';
import { fillParagraph } from './fill.js';
import { treeElement } from './orgtree.js';
import { toggleComment } from './headmotion.js';

const STYLES = {
  'emacs-lisp': { char: ';', comment: /^[ \t]*;/, strip: /^([ \t]*);+ ?/ },
  org: { char: '#', comment: /^[ \t]*#(?: |$)/, strip: /^([ \t]*)#(?: |$)/ },
};
export const hasCommentSyntax = (mode) => mode in STYLES;

const lineEnd = (t, p) => { const e = t.indexOf('\n', p); return e < 0 ? t.length : e; };
const lineStart = (t, p) => t.lastIndexOf('\n', p - 1) + 1;
const expand = (t) => t.split('\n').map((l) => { const w = /^[ \t]*/.exec(l)[0]; return ' '.repeat(columnOf(w)) + l.slice(w.length); }).join('\n');
const blank = (l) => /^[ \t]*$/.test(l);

/** The lines a region touches: its end at the start of a line leaves that line out. */
function span(text, beg, end) {
  if (beg > end) [beg, end] = [end, beg];
  if (end > beg && text[end - 1] === '\n') end--;
  return { beg, end, first: lineStart(text, beg) };
}
function eachLine(text, s, fn) {
  for (let ls = s.first; ls <= s.end; ls = lineEnd(text, ls) + 1) {
    fn(ls, lineEnd(text, ls));
    if (lineEnd(text, ls) >= text.length) break;
  }
}
const mapPos = (edits, p) => {
  let q = p;
  for (const { at, del, ins } of edits) {
    if (del) { if (p > at + del) q -= del; else if (p > at) q -= p - at; } else if (at < p) q += ins.length;
  }
  return q;
};
function apply(text, edits) {
  let t = text;
  for (const e of [...edits].sort((a, b) => b.at - a.at)) t = t.slice(0, e.at) + (e.ins ?? '') + t.slice(e.at + (e.del ?? 0));
  return t;
}

/** The non-blank lines of the region all start a comment. */
export function allComments(text, beg, end, mode) {
  const st = STYLES[mode];
  const s = span(text, beg, end);
  let any = false; let all = true;
  eachLine(text, s, (ls, le) => { const line = text.slice(ls, le); if (!blank(line)) { if (!st.comment.test(line)) all = false; any = true; } });
  return any && all;
}

/**
 * comment-region (conformance 0.1.141). In Lisp the comment start is N semicolons and a blank (two by default). It goes at the column of the least
 * indented non-blank line on every line, but on the first line at the start of the region when that is inside the line's text; a region that
 * ends inside a line breaks the line there and the rest is indented as Lisp. In Org the "# " goes at that column of whole lines.
 */
export function commentRegion(text, beg, end, point, mark, mode, n = 2) {
  const st = STYLES[mode];
  const start = mode === 'org' ? '# ' : `${';'.repeat(Math.max(1, n))} `;
  const s = span(text, beg, end);
  const rows = [];
  eachLine(text, s, (ls, le) => { const line = text.slice(ls, le); if (!blank(line)) rows.push({ ls, le, lead: /^[ \t]*/.exec(line)[0].length }); });
  const partial = mode !== 'org' && rows.length > 0 && s.beg > rows[0].ls + rows[0].lead;
  const cols = rows.filter((r, i) => !(partial && i === 0)).map((r) => columnOf(text.slice(r.ls, r.ls + r.lead)));
  const min = cols.length ? Math.min(...cols) : 0;
  const atMin = (r) => { let k = 0; while (k < r.lead && columnOf(text.slice(r.ls, r.ls + k + 1)) <= min) k++; return r.ls + k; };
  const edits = [];
  rows.forEach((r, i) => {
    let at = atMin(r);
    if (i === 0 && partial) { at = s.beg; while (text[at] === ' ' || text[at] === '\t') at++; }
    edits.push({ at, ins: start });
  });
  const last = rows[rows.length - 1];
  if (mode !== 'org' && last && s.end < last.le && s.end >= last.ls) edits.push({ at: s.end, ins: '\n', cut: true });
  let out = apply(text, edits);
  let pt = mapPos(edits, point); let mk = mapPos(edits, mark);
  const cut = edits.find((e) => e.cut);
  if (cut) {
    // the rest of the line moves down and is indented as the code around it is
    const nl = mapPos(edits, cut.at) + 1;
    const row = out.slice(0, nl).split('\n').length - 1;
    const col = indentOf(expand(out), row, { comments: true }) ?? 0;
    const old = /^[ \t]*/.exec(out.slice(nl))[0];
    const ws = indentTo(0, col);
    out = out.slice(0, nl) + ws + out.slice(nl + old.length);
    const adj = (p) => (p > nl ? p + ws.length - Math.min(old.length, p - nl) : p);
    pt = adj(pt); mk = adj(mk);
  }
  void st;
  return { text: out, pos: pt, mark: mk };
}

/**
 * uncomment-region: removes the comment start of every line of the region that has one. With a number N it takes off N semicolons (the blank too
 * when none are left) and fails when a comment has fewer; a negative number takes off the blank only.
 */
export function uncommentRegion(text, beg, end, point, mark, mode, n = null) {
  const st = STYLES[mode];
  const s = span(text, beg, end);
  const edits = [];
  let error = null;
  eachLine(text, s, (ls, le) => {
    const line = text.slice(ls, le);
    if (mode === 'emacs-lisp' && n !== null) {
      const m = /^([ \t]*)(;+)( ?)/.exec(line);
      if (!m) return;
      if (n < 0) { if (m[3]) edits.push({ at: ls + m[1].length + m[2].length, del: 1 }); return; }
      if (m[2].length < n) { error = 'Beginning of buffer'; return; }
      edits.push({ at: ls + m[1].length, del: n + (m[2].length === n ? m[3].length : 0) });
      return;
    }
    const m = st.strip.exec(line);
    if (m) edits.push({ at: ls + m[1].length, del: m[0].length - m[1].length });
  });
  if (error) return { error, text, pos: point, mark };
  return { text: apply(text, edits), pos: mapPos(edits, point), mark: mapPos(edits, mark) };
}

/**
 * M-; on an active region. arg is null, {list: 4 or 16} (C-u: uncomment, taking off that many semicolons) or {num: N}. A region that is all
 * comments is uncommented and any other is commented; N semicolons are used to comment, and N ≤ 0 uncomments.
 */
export function commentOrUncomment(text, point, mark, mode, arg = null) {
  let beg = Math.min(point, mark); const end = Math.max(point, mark);
  if (/^[ \t]*\n[^]/.test(text.slice(beg, end))) beg = text.indexOf('\n', beg) + 1; // a region that begins after the text of a line begins with the next one
  if (arg?.list) return uncommentRegion(text, beg, end, point, mark, mode, arg.list);
  if (arg?.num !== undefined && arg.num <= 0) return uncommentRegion(text, beg, end, point, mark, mode, arg.num < 0 ? -1 : null);
  if (allComments(text, beg, end, mode)) return uncommentRegion(text, beg, end, point, mark, mode, arg?.num ?? null);
  return commentRegion(text, beg, end, point, mark, mode, arg?.num ?? 2);
}

/** M-; on a heading in Org toggles COMMENT, and point keeps its place in the text. */
export function orgToggleComment(text, pos, todo = null) {
  const line = text.slice(0, pos).split('\n').length - 1;
  const kw = todo ?? /^\*+ +(TODO|DONE)(?: |$)/.exec(text.split('\n')[line])?.[1] ?? null;
  const r = toggleComment(text, line, kw);
  let i = 0;
  while (i < text.length && text[i] === r.text[i]) i++;
  const d = r.text.length - text.length;
  return { text: r.text, pos: pos > i ? Math.max(i, pos + d) : pos };
}

/** M-q with a region in Org: each paragraph and table that has text after the start of the region and begins before its end is filled as M-q does it (conformance 0.1.258 fill-region). */
function fillElements(text, lo, hi, point, how) {
  let t = text; let at = lo; let pos = null;
  const left = text.length - hi; // what is after the region stays as it is
  while (at < t.length - left || (at === lo && lo === hi)) {
    let x = treeElement(t, at);
    if (/^(?:root|section)$/.test(x.type)) break;
    while (/^(?:headline|item|plain-list|drawer|footnote-definition)$/.test(x.type) || (x.type === 'block' && x.children.length)) { // into what holds elements
      const kid = (x.type === 'headline' ? x.children.flatMap((k) => (k.type === 'section' ? k.children : [k])) : x.children).find((k) => k.end > at);
      if (!kid) break;
      x = kid;
    }
    const from = Math.max(at, x.begin);
    if ((x.parent?.type === 'item' && x.parent.children[0] === x ? x.parent.begin : from) >= t.length - left && !(lo === hi)) break;
    let end = x.end;
    const body = t.slice(from, end);
    if (/^(?:paragraph|table|table-row|comment)$/.test(x.type) && body.trim() !== '') {
      const r = fillParagraph(t, from, { ...how, plain: false });
      if (at === lo && from === lo) pos = r.pos;
      end += r.text.length - t.length; t = r.text;
      if (x.type === 'table-row') end = treeElement(t, Math.min(end, t.length) - 1).parent?.end ?? end;
    }
    if (end <= at) break;
    at = end;
  }
  const move = (p) => (p === lo ? pos ?? lo : t.length - left);
  return { text: t, pos: move(point), mark: move(point === lo ? hi : lo) };
}

/**
 * M-q on an active region (conformance 0.1.141): each paragraph of the lines it covers (blank lines separate them) is filled, up to where the
 * region ends. In Emacs Lisp only the paragraphs of comments are filled, code and docstrings stay. In Org a paragraph or item the region touches is
 * filled whole, as Org does.
 */
export function fillRegion(text, point, mark, { column = 70, justify = false, org = false, lisp = false } = {}) {
  const lo = Math.min(point, mark); const hi = Math.max(point, mark);
  if (org) return fillElements(text, lo, hi, point, { column, justify });
  const s = span(text, lo, hi);
  const lines = [];
  eachLine(text, s, (ls) => lines.push(ls));
  const rowOf = (ls) => text.slice(ls, lineEnd(text, ls));
  const groups = [];
  lines.forEach((ls, i) => {
    const row = rowOf(ls);
    if (blank(row)) return;
    const prev = i === 0 ? '' : rowOf(lines[i - 1]);
    const startsNew = i === 0 || blank(prev);
    if (startsNew) groups.push([ls]); else groups[groups.length - 1].push(ls);
  });
  let t = text;
  let delta = 0;
  for (const g of groups.reverse()) {
    const first = g[0];
    if (lisp && !/^[ \t]*;/.test(rowOf(first))) continue;
    const a = first;
    const b = Math.min(lineEnd(text, g[g.length - 1]), Math.max(s.end, a));
    const seg = text.slice(a, b);
    const filled = fillParagraph(`${seg}\n`, 0, { column, justify, plain: true }).text.replace(/[ \t\n]+$/, '');
    t = t.slice(0, a) + filled + t.slice(b);
    delta += filled.length - seg.length;
  }
  const move = (p) => (p >= s.end ? p + delta : p);
  return { text: t, pos: move(point), mark: move(mark) };
}

/** C-x TAB with a number: the lines that begin in the region move by n columns; blank lines stay. */
export function indentRigidly(text, point, mark, n) {
  const beg = Math.min(point, mark); const end = Math.max(point, mark);
  const edits = [];
  for (let ls = beg === 0 || text[beg - 1] === '\n' ? beg : text.indexOf('\n', beg) + 1; ls > 0 || (ls === 0 && beg === 0); ) {
    if (ls >= end) break;
    const e = text.indexOf('\n', ls) < 0 ? text.length : text.indexOf('\n', ls);
    const lead = /^[ \t]*/.exec(text.slice(ls, e))[0];
    if (ls + lead.length < e) edits.push({ ls, del: lead.length, put: ' '.repeat(Math.max(0, columnOf(lead) + n)) });
    if (e >= text.length) break;
    ls = e + 1;
  }
  const move = (p) => { let d = 0; for (const x of edits) { if (p > x.ls) d += p >= x.ls + x.del ? x.put.length - x.del : 0; } return p + d; };
  let out = text;
  for (const x of [...edits].reverse()) out = out.slice(0, x.ls) + x.put + out.slice(x.ls + x.del);
  return { text: out, pos: move(point), mark: move(mark) };
}
