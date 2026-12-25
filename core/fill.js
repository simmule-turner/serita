// M-q (org-fill-paragraph): the paragraph at point, or the one a list item holds, is joined and wrapped at the fill column.
// Pure function over the text and the offset of point; returns { text, pos }. The text is unchanged when point is not in a paragraph.
import { isOn } from './editsettings.js';
import { parseNodes } from './parse.js';
import { treeElement } from './orgtree.js';
import { align } from './table.js';

const ADAPTIVE = /^[-–!|#%;>*·•‣⁃◦ \t]*/;
/** The width of a string in columns, a tab going to the next multiple of eight. */
const colLen = (str) => { let c = 0; for (const ch of str) c = ch === '\t' ? (Math.floor(c / 8) + 1) * 8 : c + 1; return c; };
/** A word; a timestamp with its spaces is one, since a line is not broken in it (conformance 0.1.259). */
const WORD = /(?:[<[]\d{4}-\d\d-\d\d[^>\]\n]*[>\]]|\S)+/g;
const SENTENCE_END = /[.?!…‽][\]"'”’)}»›]*$/;

/** The lines [from, to) of the paragraph for point's line, with the indentation of its first line and of the rest. */
function paragraphLines(rows, types, row) {
  let r = row;
  while (r < rows.length && types[r] === 'blank') r++; // on blank lines the paragraph after them is filled
  if (r >= rows.length) return null;
  const isItem = types[r] === 'list-item';
  const isComment = types[r] === 'comment-line';
  if (types[r] !== 'text' && !isItem && !isComment) {
    return null;
  }
  let from = r;
  let hang = '';
  let first = '';
  if (isItem) {
    const m = /^([ \t]*(?:[-+*]|\d+[.)])[ \t]+(?:\[[ X-]\][ \t]+)?)/.exec(rows[r]);
    first = m[1];
    hang = ' '.repeat(/^[ \t]*(?:[-+*]|\d+[.)])[ \t]+/.exec(rows[r])[0].length); // the box is not part of the hang
  } else if (isComment) {
    while (from > 0 && types[from - 1] === 'comment-line') from--;
    first = /^[ \t]*#[ \t]*/.exec(rows[from])[0];
    hang = first;
  } else {
    while (from > 0 && types[from - 1] === 'text') from--;
    // adaptive fill (Emacs 30.1, conformance 0.1.139): the first line keeps its own prefix of -, >, ; and the like, the lines after it take
    // the prefix of the second line, or the first line's prefix written as spaces when the paragraph is one line
    first = ADAPTIVE.exec(rows[from])[0];
    let to2 = r + 1;
    while (to2 < rows.length && types[to2] === 'text') to2++;
    hang = to2 - from > 1 ? ADAPTIVE.exec(rows[from + 1])[0] : first.replace(/[^ \t]/g, ' ');
  }
  let to = r + 1;
  while (to < rows.length && (types[to] === (isComment ? 'comment-line' : 'text')) && (!isItem || /^[ \t]*/.exec(rows[to])[0].length >= hang.length)) to++;
  return { from, to, first, hang, isItem, firstRow: isItem ? r : from };
}

export function fillParagraph(text, p, { column = 70, justify = false, plain = false } = {}) {
  const trailing = text.endsWith('\n');
  const rows = text.split('\n');
  if (trailing) rows.pop();
  const types = plain ? rows.map((r) => (r.trim() === '' ? 'blank' : 'text')) : parseNodes(text).nodes.map((n) => n.type); // outside Org only blank lines end a paragraph
  if (!plain) {
    // a quote, center or special block holds paragraphs; a comment is filled with its # prefix; a properties drawer is left as it is (Emacs 30.1, conformance 0.1.224)
    let open = null;
    for (let i = 0; i < rows.length; i++) {
      const b = /^[ \t]*#\+BEGIN_(\S+)/i.exec(rows[i]);
      if (b) open = b[1].toUpperCase();
      else if (/^[ \t]*#\+END_/i.test(rows[i])) open = null;
      else if (open && types[i] === 'block-line' && !['SRC', 'EXAMPLE', 'EXPORT', 'COMMENT', 'VERSE'].includes(open)) types[i] = rows[i].trim() === '' ? 'blank' : 'text';
    }
    let prop = false;
    for (let i = 0; i < rows.length; i++) { if (/^[ \t]*:PROPERTIES:[ \t]*$/i.test(rows[i])) prop = true; else if (/^[ \t]*:END:/i.test(rows[i])) prop = false; else if (prop) types[i] = 'drawer-line'; }
    for (let i = 0; i < rows.length; i++) if (types[i] === 'comment') types[i] = 'comment-line';
  }
  const starts = [];
  let at = 0;
  for (const r of rows) { starts.push(at); at += r.length + 1; }
  let row = 0;
  while (row + 1 < rows.length && starts[row + 1] <= p) row++;
  if (!plain) {
    // in a source block M-q indents the code under the block by org-edit-src-content-indentation (Emacs 30.1, conformance 0.1.224)
    let b = -1;
    for (let i = row; i >= 0; i--) { if (/^[ \t]*#\+END_SRC\b/i.test(rows[i]) && i !== row) break; if (/^[ \t]*#\+BEGIN_SRC\b/i.test(rows[i])) { b = i; break; } }
    let e = -1;
    if (b >= 0) for (let i = b + 1; i < rows.length; i++) if (/^[ \t]*#\+END_SRC\b/i.test(rows[i])) { e = i; break; }
    if (b >= 0 && e > b && row <= e) {
      const body = rows.slice(b + 1, e);
      const margin = /^[ \t]*/.exec(rows[b])[0];
      const common = Math.min(...body.filter((x) => x.trim()).map((x) => /^[ \t]*/.exec(x)[0].length), Infinity);
      const out = body.map((x) => (x.trim() ? `${margin}  ${x.slice(common === Infinity ? 0 : common)}` : x));
      const nr = [...rows.slice(0, b + 1), ...out, ...rows.slice(e)];
      const col = p - starts[row]; const more = row > b && row < e && col > 0 ? out[row - b - 1].length - rows[row].length : 0;
      return { text: nr.join('\n') + (trailing ? '\n' : ''), pos: nr.slice(0, row).reduce((n, x) => n + x.length + 1, 0) + Math.max(0, col + more) };
    }
  }
  let par;
  if (plain) par = paragraphLines(rows, types, row);
  else {
    // on blank lines the paragraph after them is filled; a table is aligned
    let r = row;
    while (r < rows.length && rows[r].trim() === '') r++;
    if (r >= rows.length || (trailing && p === text.length)) return { text, pos: p };
    let x = treeElement(text, starts[r] + rows[r].length);
    while (x.type === 'item' && x.children.length) x = x.children[0];
    const lineOf = (o) => { let k = r; while (k > 0 && starts[k] > o) k--; while (k + 1 < rows.length && starts[k + 1] <= o) k++; return k; };
    if (x.type === 'table' || x.type === 'table-row') {
      const first = lineOf(x.type === 'table' ? x.children[0].begin : x.begin);
      const t = align(text, first, Math.max(0, p - starts[r]));
      if (t.text === text || r !== first) return { text: t.text, pos: p + t.text.length - text.length - (r < first ? t.text.length - text.length : 0) };
      return { text: t.text, pos: t.text.split('\n').slice(0, t.line).reduce((n, l) => n + l.length + 1, 0) + t.col };
    }
    if (x.type === 'comment') par = paragraphLines(rows, types, r);
    else if (x.type === 'paragraph') {
      const from = lineOf(x.begin);
      let to = from + 1; while (to < rows.length && starts[to] < x.end && rows[to].trim() !== '') to++;
      const lead = rows[from].slice(0, x.begin - starts[from]);
      const hard = (k) => /\\\\[ \t]*$/.test(rows[k]); // a line that ends in \\ is not joined with the next one
      let top = from; for (let k = from; k < Math.min(r, to); k++) if (hard(k)) top = k + 1;
      for (let k = top; k < to; k++) if (hard(k)) { to = k + 1; break; }
      if (top > from) { const own = ADAPTIVE.exec(rows[top])[0]; par = { from: top, to, first: own, hang: own, isItem: false }; } else {
      const bullet = /^[ \t]*(?:[-+*]|\d+[.)])[ \t]+/.exec(lead);
      if (bullet) par = { from, to, first: /^[ \t]*(?:[-+*]|\d+[.)])[ \t]+(?:\[[ X-]\][ \t]+)?/.exec(lead)[0], hang: ' '.repeat(bullet[0].length), isItem: true }; // the box is not part of the hang
      else {
        // adaptive fill (Emacs 30.1, conformance 0.1.139): the first line keeps its own prefix of -, >, ; and the like, the lines after it take
        // the prefix of the second line, or the first line's prefix written as spaces when the paragraph is one line
        const first = lead || ADAPTIVE.exec(rows[from])[0];
        par = { from, to, first, hang: to - from > 1 ? ADAPTIVE.exec(rows[from + 1])[0] : lead ? '' : first.replace(/[^ \t]/g, ' '), isItem: false };
      }
      }
    } else par = null;
  }
  if (!par) return { text, pos: p };
  const { from, to, first, hang, isItem } = par;
  // the lines after the first lose their blanks and, once, the fill prefix without its trailing blanks (conformance 0.1.141)
  const lit = hang.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const strip = new RegExp(`^[ \\t]*(?:${lit})?`);
  // words with the gap that follows each: a sentence end followed by a line break or two or more spaces keeps a double space
  const words = [];
  const gapDouble = [];
  for (let i = from; i < to; i++) {
    const body = i === from ? rows[i].slice(first.length) : rows[i].replace(isItem ? /^[ \t]*/ : strip, '');
    const parts = plain ? body.split(/[ \t]+/).filter(Boolean) : body.match(WORD) ?? [];
    for (const w of parts) words.push(w);
    // a gap of two spaces after a sentence end inside this line
    let k = 0;
    const re = plain ? /\S+([ \t]*)/g : new RegExp(`${WORD.source}([ \\t]*)`, 'g');
    let m;
    while ((m = re.exec(body))) { gapDouble[words.length - parts.length + k] = isOn('sentence-end-double-space', true) && SENTENCE_END.test(m[0].trimEnd()) && (m[1].length >= 2 || m.index + m[0].length >= body.length); k++; }
  }
  // the offset of point among the non-blank characters of the paragraph
  const parStart = starts[from];
  const parEnd = starts[to - 1] + rows[to - 1].length;
  const before = (p < parStart ? '' : text.slice(parStart, Math.min(p, parEnd))).replace(/\s/g, '');
  const keep = p < parStart ? 0 : before.length;
  // greedy wrap
  const lines = [];
  let cur = first;
  let curWords = [];
  words.forEach((w, i) => {
    const gap = curWords.length ? (gapDouble[i - 1] ? '  ' : ' ') : '';
    if (curWords.length && colLen(cur + gap + w) > column && !(isItem && !lines.length && curWords[curWords.length - 1].w === '::')) { // no break after the :: of a description (conformance 0.1.225)
      // a break is not made after a period followed by one space (conformance 0.1.141): that word goes down to the next line
      const carry = [];
      while (curWords.length > 1 && /\.$/.test(curWords[curWords.length - 1].w) && !curWords[curWords.length - 1].double) carry.unshift(curWords.pop());
      lines.push({ prefix: lines.length ? hang : first, words: curWords });
      curWords = carry; cur = hang;
      carry.forEach((x, k) => { cur += (k ? (carry[k - 1].double ? '  ' : ' ') : '') + x.w; });
    }
    cur += (curWords.length ? (gapDouble[i - 1] ? '  ' : ' ') : '') + w;
    curWords.push({ w, double: !!gapDouble[i] });
  });
  if (curWords.length) lines.push({ prefix: lines.length ? hang : first, words: curWords });
  const out = lines.map((l, idx) => {
    // the box of a checkbox item is a word of the first line when it is justified (conformance 0.1.225)
    const bx = justify && idx === 0 ? /^([ \t]*)([-+*][ \t]+)?(\d+[.)][ \t]+)?(\[[ X-]\][ \t]+)?$/.exec(l.prefix) : null; // a numbered bullet is one too, and so is a plain one before a box
    if (bx && bx[4]) { // with a box the bullet stays in front and the box is the first word, an empty one two words: [ and ] (conformance 0.1.227)
      const box = bx[4].trim();
      l = { ...l, prefix: bx[1] + (bx[2] ?? '') + (bx[3] ?? ''), words: [...(box === '[ ]' ? ['[', ']'] : [box]).map((w) => ({ w, double: false })), ...l.words] };
    } else if (bx && bx[3]) l = { ...l, prefix: bx[1], words: [...[bx[2], bx[3]].filter(Boolean).map((w) => ({ w: w.trim(), double: false })), ...l.words] };
    let s = l.prefix;
    l.words.forEach((x, k) => { s += (k ? (l.words[k - 1].double ? '  ' : ' ') : '') + x.w; });
    if (justify && idx < lines.length - 1 && l.words.length > 1 && column > colLen(s)) { // a line that is too long to start with is left as it is
      const gaps = l.words.length - 1;
      let extra = column - colLen(s);
      const add = new Array(gaps).fill(0);
      // Emacs 30.1 (conformance 0.1.140) spreads the extra blanks evenly, one in each stretch of gaps, the first one nearer the middle.
      const base = Math.floor(extra / gaps); const rem = extra % gaps;
      for (let k = 0; k < gaps; k++) add[k] = base;
      for (let k = 0; k < rem; k++) add[Math.ceil(((k + 0.5) * gaps) / rem) - 1]++;
      s = l.prefix;
      l.words.forEach((x, k) => { s += (k ? (l.words[k - 1].double ? '  ' : ' ') + ' '.repeat(add[k - 1]) : '') + x.w; });
    }
    return s;
  });
  const newRows = [...rows.slice(0, from), ...out, ...rows.slice(to)];
  const newText = newRows.join('\n') + (trailing ? '\n' : '');
  // put point after the same number of non-blank characters
  const nStart = newRows.slice(0, from).reduce((n, r) => n + r.length + 1, 0);
  let pos = nStart;
  let seen = 0;
  const block = out.join('\n');
  if (keep > 0 || p >= parStart) {
    for (let i = 0; i < block.length && seen < keep; i++) { pos = nStart + i + 1; if (!/\s/.test(block[i])) seen++; }
    if (seen < keep) pos = nStart + block.length;
    // the leading prefix does not count as the paragraph's own characters
    if (keep === 0) pos = plain ? nStart + (/^[ \t]*/.exec(block)[0].length || 0) : p;
    // point just before a word stays before it
    else if (p > parStart && p <= parEnd && (text[p - 1] === '\n' || (/\s/.test(text[p - 1]) && text[p] !== undefined && /\S/.test(text[p])))) { let k = pos - nStart; while (k < block.length && /\s/.test(block[k])) k++; pos = nStart + k; }
  } else pos = p;
  if (p < parStart || p > parEnd + 1) pos = p < parStart ? p : p + (newText.length - text.length);
  return { text: newText, pos };
}
