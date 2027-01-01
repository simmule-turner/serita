// Smaller Org commands on the text: up and down in the element tree, the next link, narrowing to an element or a block, fixed-width lines,
// the ORDERED property, a list as headings, clock times moved together, and numbers. Written from the recorded answers of Emacs 30.1
// (conformance 0.1.276) and the Org manual; no Emacs source was read.
import { treeElement } from './orgtree.js';
import { blockAt } from './babel.js';
import { scanLine } from './links.js';
import { splitLines } from './parse.js';
import { analyze } from './outline.js';
import { toggleHeading, info } from './lists.js';
import { stampAt, shiftStamp } from './timestamp.js';
import { updateClockLine } from './clock.js';
import { propertiesOf, setProperty, deleteProperty } from './properties.js';

const lineStart = (text, p) => text.lastIndexOf('\n', p - 1) + 1;
const lineOf = (text, p) => text.slice(0, p).split('\n').length - 1;
const offsetOf = (text, line) => { let o = 0; for (let i = 0; i < line; i++) { const n = text.indexOf('\n', o); if (n < 0) return text.length; o = n + 1; } return o; };
const real = (e) => e && e.type !== 'root' && e.type !== 'section';
const AFFILIATED = /^[ \t]*#\+(?:caption|data|headers?|label|name|plot|resname|results?|source|srcname|tblname|attr_[-_a-z0-9]+)(?:\[.*\])?:/i;

/** C-c C-^: the beginning of the element around the one at `p`. */
export function upElement(text, p) {
  let e = treeElement(text, p).parent;
  while (e && e.type === 'section') e = e.parent;
  return real(e) ? { pos: e.begin } : { error: 'No surrounding element' };
}

/** C-c C-_: the first element inside the one at `p`; a list or a table begins where its first part does, so the cursor goes one character in. */
export function downElement(text, p) {
  const e = treeElement(text, p);
  let kid = real(e) ? e.children[0] : null;
  if (kid?.type === 'section') kid = kid.children[0];
  if (!kid || e.type === 'property-drawer') return e.type === 'property-drawer' && kid ? { pos: kid.begin } : { error: 'No inner element' };
  return { pos: kid.begin === e.begin ? e.begin + 1 : kid.begin };
}

/** C-c C-x C-n (dir 1) and C-c C-x C-p (dir -1): where the next link begins, or null. */
export function linkFrom(text, p, dir, radios = []) {
  const found = [];
  let o = 0;
  for (const l of text.split('\n')) { for (const x of scanLine(l, radios)) if (['bracket', 'angle', 'plain'].includes(x.kind)) found.push({ from: o + x.start, to: o + x.end }); o += l.length + 1; }
  const hit = dir > 0 ? found.find((x) => x.from > p) : found.findLast((x) => x.to <= p || (x.from < p && !(x.to > p)));
  return hit?.from ?? null;
}

/** C-x n e: the lines of the element at `p`; of a drawer, a block with text of its own or a footnote, the lines inside it. */
export function elementLines(text, p) {
  const e = treeElement(text, p);
  if (!real(e)) return null;
  const inside = e.ce !== undefined && !['item'].includes(e.type) && e.children.length ? { from: e.children[0].begin, to: e.ce } : { from: e.begin, to: e.end };
  return { from: lineOf(text, inside.from), to: lineOf(text, inside.to - 1) + 1 };
}

/** C-x n b: the lines of the block at `line`: a source block whole, any other one's contents. Null outside one. */
export function blockLines(text, line) {
  const src = blockAt(text, line);
  const lines = text.split('\n');
  if (src) return { from: src.begin, to: src.end + 1 };
  const p = offsetOf(text, line);
  let e = treeElement(text, p);
  if (e.type !== 'block') return null;
  const name = /^[ \t]*#\+begin_(\S+)/i.exec(lines[lineOf(text, e.begin)])?.[1];
  if (e.ce !== undefined) return e.children.length ? { from: lineOf(text, e.children[0].begin), to: lineOf(text, e.ce) } : null;
  return name ? { from: lineOf(text, e.begin), to: lineOf(text, e.end - 1) + 1 } : null;
}

const FIXED = /^([ \t]*):(?: |$)/;
const BLANK = /^[ \t]*$/;
const CANNOT = 'Cannot insert a fixed-width line here';
const PLAIN = new Set(['paragraph', 'headline', 'planning', 'keyword', 'comment', 'clock', 'horizontal-rule']);

/** C-c :, on the line of `p`, or on the lines of `region` ([from, to] offsets): `: ` goes before the text, or off it when every line has it. */
export function toggleFixedWidth(text, p, region = null) {
  const lines = splitLines(text);
  const at = lineOf(text, p);
  if (!region) {
    const t = lines[at]?.text ?? '';
    const m = FIXED.exec(t);
    const list = BLANK.test(t) ? treeElement(text, p) : null;
    const ind = list?.type === 'plain-list' ? ' '.repeat(info(lines[lineOf(text, list.children.at(-1).begin)].text).bulletEnd) : /^[ \t]*/.exec(t)[0]; // a blank line under a list goes with its last item
    if (!m && !BLANK.test(t) && ((info(t) && !/^\*+ /.test(t)) || AFFILIATED.test(t) || !PLAIN.has(treeElement(text, p).type))) return { error: CANNOT };
    const next = m ? m[1] + t.slice(m[0].length) : `${ind}: ${t.slice(ind.length)}`;
    lines[at] = { text: next, eol: lines[at]?.eol ?? '' };
    return { text: lines.map((l) => l.text + l.eol).join(''), pos: lineStart(text, p) + (m ? m[1].length : ind.length + 2) };
  }
  const first = lineOf(text, region[0]);
  const last = region[1] > region[0] && region[1] === lineStart(text, region[1]) ? lineOf(text, region[1]) - 1 : lineOf(text, region[1]);
  const own = [];
  for (let i = first; i <= last && i < lines.length; i++) own.push(i);
  while (own.length && BLANK.test(lines[own.at(-1)].text)) own.pop(); // blank lines at the end stay as they are
  const full = own.filter((i) => !BLANK.test(lines[i].text));
  const off = full.length > 0 && full.every((i) => FIXED.test(lines[i].text));
  const col = full.length ? Math.min(...full.map((i) => /^[ \t]*/.exec(lines[i].text)[0].length)) : 0;
  for (const i of own) {
    const t = lines[i].text;
    const m = FIXED.exec(t);
    if (off) { if (m) lines[i] = { ...lines[i], text: m[1] + t.slice(m[0].length) }; } else if (!m) lines[i] = { ...lines[i], text: `${t.slice(0, col).padEnd(col)}: ${t.slice(col)}` };
  }
  const end = lines.slice(0, lineOf(text, region[1])).reduce((n, l) => n + l.text.length + l.eol.length, 0);
  return { text: lines.map((l) => l.text + l.eol).join(''), pos: p === region[1] ? end + (p - lineStart(text, p)) : region[0] };
}

/** C-c C-x o: gives the entry at `line` the property ORDERED with the value t, or takes it off. */
export function toggleOrdered(text, line) {
  const own = propertiesOf(text, line).find(([n]) => n.toUpperCase() === 'ORDERED')?.[1];
  const on = own === undefined || own === '' || own === 'nil';
  const r = on ? setProperty(text, line, 'ORDERED', 't') : deleteProperty(text, line, 'ORDERED');
  return { ...r, said: on ? 'Subtasks must be completed in sequence' : 'Subtasks can be completed in arbitrary order' };
}

/** C-c C-*: the whole list at `line` becomes headings below the one it is under. */
export function listToSubtree(text, line) {
  const e0 = treeElement(text, offsetOf(text, line));
  let list = null;
  for (let e = e0; e; e = e.parent) if (e.type === 'plain-list') list = e;
  if (!list) return { error: 'Not in a list' };
  const from = lineOf(text, list.begin);
  let to = lineOf(text, list.ce - 1) + 1;
  const a = analyze(text);
  const lines = splitLines(text);
  const base = [...a.heads].reverse().find((h) => h.line < from)?.level ?? 0;
  const out = [];
  const shift = (own, cut) => own.map((l) => (BLANK.test(l.text) ? { ...l, text: '' } : { ...l, text: l.text.slice(Math.min(cut, /^[ \t]*/.exec(l.text)[0].length)) }));
  const put = (l, level) => {
    for (const it of l.children) {
      const n = lineOf(text, it.begin);
      const m = info(lines[n].text);
      const t = lines[n].text;
      const box = m.box === null ? '' : `${m.box === 'X' ? a.todo.done[0] : a.todo.open[0]} `;
      const rest = t.slice(m.textStart ?? m.bulletEnd).replace(/^\[@[^\]]*\][ \t]*/, '');
      const term = m.ordered ? null : /^(.*)[ \t]+::(?:[ \t]+|$)/.exec(rest);
      out.push({ text: `${'*'.repeat(level)} ${box}${term ? ` ${term[1]} ${rest.slice(term[0].length)}` : rest}`, eol: lines[n].eol || '\n' });
      const end = lineOf(text, it.ce - 1) + 1;
      const kids = []; (function find(e) { for (const k of e.children) if (k.type === 'plain-list') kids.push(k); else if (k.type !== 'item') find(k); }(it));
      let i = n + 1;
      for (const k of kids) { const b = lineOf(text, k.begin); out.push(...shift(lines.slice(i, b), m.bulletEnd)); put(k, level + 1); i = lineOf(text, k.ce - 1) + 1; }
      out.push(...shift(lines.slice(i, end), m.bulletEnd));
      const nextAt = it === l.children.at(-1) ? null : lineOf(text, l.children[l.children.indexOf(it) + 1].begin);
      if (nextAt !== null) out.push(...lines.slice(end, nextAt));
    }
  };
  put(list, base + 1);
  lines.splice(from, to - from, ...out);
  return { text: lines.map((l) => l.text + l.eol).join(''), pos: lines.slice(0, from + out.length).reduce((n, l) => n + l.text.length + l.eol.length, 0) };
}

const CLOCK = /^[ \t]*CLOCK:/;
/** C-S-up (dir 1) and C-S-down (dir -1) on a clock line: the time at `p` moves, and the other one of the line moves by as much. */
export function shiftClock(text, p, dir, count = null) {
  const ls = lineStart(text, p);
  const line = text.slice(ls, text.indexOf('\n', ls) < 0 ? text.length : text.indexOf('\n', ls));
  const s = CLOCK.test(line) ? stampAt(text, p) : null;
  if (!s || p === s.start || p === s.start + s.closeAt) return { error: 'Not at a clock log' };
  const r = shiftStamp(text, p, dir, count === null ? {} : { count, step: 1 });
  const ms = (x) => Date.UTC(x.y, x.m - 1, x.d, x.h, x.mi);
  const by = ms(stampAt(r.text, s.start + 1)) - ms(s);
  const others = [...line.matchAll(/\[\d{4}-[^\]]*\]/g)].map((m) => ls + m.index).filter((o) => o !== s.start);
  let t = r.text;
  const grown = r.text.length - text.length;
  for (const o of others) {
    const at = o > s.start ? o + grown : o;
    const x = stampAt(t, at + 1);
    const d = new Date(ms(x) + by);
    const two = (n) => String(n).padStart(2, '0');
    const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
    t = `${t.slice(0, x.start)}[${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())} ${day}${x.hasTime ? ` ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` : ''}]${t.slice(x.end)}`;
  }
  const done = updateClockLine(t, lineOf(t, ls));
  return { text: done?.text ?? t, pos: p };
}

/** C-M-S-right and C-M-S-left: the number at `p` (or ending there) goes up by `n`; the cursor goes to its end. */
export function changeNumber(text, p, n) {
  const ls = lineStart(text, p);
  const line = text.slice(ls, text.indexOf('\n', ls) < 0 ? text.length : text.indexOf('\n', ls));
  const m = [...line.matchAll(/-?\d+(?:\.\d+)?/g)].find((x) => p - ls >= x.index && p - ls <= x.index + x[0].length);
  if (!m) return { error: 'Not on a number' };
  const places = m[0].includes('.');
  const v = Number((Number(m[0]) + n).toPrecision(15));
  const out = places && Number.isInteger(v) ? `${v}.0` : String(v);
  const from = ls + m.index;
  return { text: text.slice(0, from) + out + text.slice(from + m[0].length), pos: from + out.length };
}

/** C-c C-x v: the lines of text[from, to) that `hidden` (a set of line numbers) leaves in view, each link as it is shown by `show`. */
export function visibleText(text, from, to, hidden, show = (s) => s) {
  const out = [];
  const a = lineOf(text, from), b = lineOf(text, to);
  const lines = text.split('\n');
  for (let i = a; i <= b; i++) {
    if (hidden.has(i)) continue;
    const s = offsetOf(text, i);
    out.push({ i, t: lines[i].slice(i === a ? from - s : 0, i === b ? to - s : undefined) });
  }
  return show(out.map((x) => x.t).join('\n'));
}
