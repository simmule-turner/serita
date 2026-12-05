// M-; and M-q on a region (Emacs 30.1, conformance 0.1.140): comment-or-uncomment-region and fill-region, for Emacs Lisp, Org and plain text.
import { indentOf } from './lisp-indent.js';
import { columnOf, indentTo } from './plaintext.js';
import { fillParagraph } from './fill.js';

const STYLES = {
  'emacs-lisp': { start: ';; ', comment: /^[ \t]*;/, strip: /^([ \t]*);+[ \t]*/ },
  org: { start: '# ', comment: /^[ \t]*#(?: |$)/, strip: /^([ \t]*)#(?: |$)/ },
};
export const hasCommentSyntax = (mode) => mode in STYLES;

const lineStart = (t, p) => t.lastIndexOf('\n', p - 1) + 1;
const lineEnd = (t, p) => { const e = t.indexOf('\n', p); return e < 0 ? t.length : e; };
const expand = (t) => t.split('\n').map((l) => { const w = /^[ \t]*/.exec(l)[0]; return ' '.repeat(columnOf(w)) + l.slice(w.length); }).join('\n');

/** The lines a region touches: its end at the start of a line leaves that line out. */
function span(text, beg, end) {
  if (beg > end) [beg, end] = [end, beg];
  if (end > beg && text[end - 1] === '\n') end--;
  return { beg, end, first: lineStart(text, beg) };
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
  let any = false;
  for (let ls = s.first; ls <= s.end; ls = lineEnd(text, ls) + 1) {
    const line = text.slice(ls, lineEnd(text, ls));
    if (!/^[ \t]*$/.test(line)) { if (!st.comment.test(line)) return false; any = true; }
    if (lineEnd(text, ls) >= text.length) break;
  }
  return any;
}

/** comment-region: the comment start goes after the indentation of each non-blank line (at the start of the region on its first line); a region that ends inside a line breaks it there. */
export function commentRegion(text, beg, end, point, mark, mode) {
  const st = STYLES[mode];
  const s = span(text, beg, end);
  const edits = [];
  for (let ls = s.first; ls <= s.end; ls = lineEnd(text, ls) + 1) {
    const le = lineEnd(text, ls);
    const line = text.slice(ls, le);
    if (!/^[ \t]*$/.test(line)) {
      const nb = ls + /^[ \t]*/.exec(line)[0].length;
      edits.push({ at: ls === s.first ? Math.max(s.beg, nb) : nb, ins: st.start });
      if (s.end < le && s.end >= ls && le >= s.end) edits.push({ at: s.end, ins: '\n', cut: true });
    }
    if (le >= text.length) break;
  }
  let out = apply(text, edits);
  let pt = mapPos(edits, point); let mk = mapPos(edits, mark);
  const cut = edits.find((e) => e.cut);
  if (cut && mode === 'emacs-lisp') {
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
  return { text: out, pos: pt, mark: mk };
}

/** uncomment-region: removes the comment start of every line of the region that has one. */
export function uncommentRegion(text, beg, end, point, mark, mode) {
  const st = STYLES[mode];
  const s = span(text, beg, end);
  const edits = [];
  for (let ls = s.first; ls <= s.end; ls = lineEnd(text, ls) + 1) {
    const le = lineEnd(text, ls);
    const m = st.strip.exec(text.slice(ls, le));
    if (m) edits.push({ at: ls + m[1].length, del: m[0].length - m[1].length });
    if (le >= text.length) break;
  }
  return { text: apply(text, edits), pos: mapPos(edits, point), mark: mapPos(edits, mark) };
}

/** M-; on an active region: C-u uncomments; otherwise a region that is all comments is uncommented and any other is commented. */
export function commentOrUncomment(text, point, mark, mode, { uncomment = false } = {}) {
  const beg = Math.min(point, mark); const end = Math.max(point, mark);
  if (uncomment || allComments(text, beg, end, mode)) return uncommentRegion(text, beg, end, point, mark, mode);
  return commentRegion(text, beg, end, point, mark, mode);
}

/** M-q on an active region of plain text or Lisp: each paragraph (blank lines separate them) is filled. */
export function fillRegion(text, point, mark, { column = 70, justify = false } = {}) {
  const s = span(text, point, mark);
  const lines = [];
  for (let ls = s.first; ls <= Math.max(s.end, s.first); ls = lineEnd(text, ls) + 1) { lines.push(ls); if (lineEnd(text, ls) >= text.length) break; }
  const starts = [];
  lines.forEach((ls, i) => { if (!/^[ \t]*$/.test(text.slice(ls, lineEnd(text, ls))) && (i === 0 || /^[ \t]*$/.test(text.slice(lines[i - 1], lineEnd(text, lines[i - 1]))))) starts.push(ls); });
  let t = text;
  let delta = 0;
  for (const ls of starts.reverse()) { const r = fillParagraph(t, ls, { column, justify, plain: true }); delta += r.text.length - t.length; t = r.text; }
  const move = (p) => (p >= s.end ? p + delta : p);
  return { text: t, pos: move(point), mark: move(mark) };
}
