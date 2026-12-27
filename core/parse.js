// Lossless line-based Org parser.
// Every line keeps its exact text and line ending, so serialize(parse(t)) === t.
// Structure (headline tree, line kinds) is derived from the text and never rewrites it.
import { indentColumns } from './flatindent.js';
import { withBullets } from './editsettings.js';

/**
 * @typedef {{ text: string, eol: string }} Line
 * @typedef {{ type: string, line: Line, children?: Node[], [k: string]: any }} Node
 * @typedef {{ type: 'root', children: Node[] }} Root
 * @typedef {{ todo?: { open: string[], done: string[] } }} ParseOptions
 */

export const DEFAULT_TODO = Object.freeze({ open: ['TODO'], done: ['DONE'] });

/**
 * Split text into lines. "\n" and "\r\n" end a line; the final line may have no ending.
 * @param {string} text
 * @returns {Line[]}
 */
export function splitLines(text) {
  const lines = [];
  let start = 0;
  while (start < text.length) {
    const nl = text.indexOf('\n', start);
    if (nl === -1) { lines.push({ text: text.slice(start), eol: '' }); break; }
    const crlf = nl > start && text[nl - 1] === '\r';
    lines.push({ text: text.slice(start, crlf ? nl - 1 : nl), eol: crlf ? '\r\n' : '\n' });
    start = nl + 1;
  }
  return lines;
}

export const TAGS = /(?:^|[ \t]+)(:[\p{L}\p{N}_@#%]+(?::[\p{L}\p{N}_@#%]+)*:)[ \t]*$/u;
const PRIORITY = /^\[#([A-Z0-9])\](?: +|$)/;

/**
 * Break a headline's text after the stars into its parts.
 * @param {string} rest
 * @param {{ open: string[], done: string[] }} kw
 */
function headlineParts(rest, kw) {
  let s = rest;
  let todo = null;
  const first = /^(\S+)(?: +|$)/.exec(s);
  if (first && (kw.open.includes(first[1]) || kw.done.includes(first[1]))) {
    todo = first[1];
    s = s.slice(first[0].length);
  }
  let priority = null;
  const p = PRIORITY.exec(s);
  if (p) { priority = p[1]; s = s.slice(p[0].length); }
  let comment = false;
  const c = /^COMMENT(?: +|$)/.exec(s);
  if (c) { comment = true; s = s.slice(c[0].length); }
  let tags = [];
  const t = TAGS.exec(s);
  if (t) {
    tags = t[1].slice(1, -1).split(':');
    s = s.slice(0, t.index);
  }
  return { todo, priority, comment, title: s.replace(/[ \t]+$/, ''), tags };
}

const BLOCK_BEGIN = /^[ \t]*#\+begin_(\S+)/i;
const blockEnd = (name) => new RegExp(`^[ \\t]*#\\+end_${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ \\t]*$`, 'i');

/**
 * Classify one line that is not inside a block.
 * @param {string} s
 * @returns {{ type: string, [k: string]: any }}
 */
function classify(s) {
  let m;
  if ((m = /^(\*+) (.*)$/.exec(s))) return { type: 'headline', level: m[1].length, rest: m[2] };
  if (/^[ \t]*$/.test(s)) return { type: 'blank' };
  if ((m = /^[ \t]*#\+([^\s:]+):(?: (.*))?$/.exec(s))) return { type: 'keyword', key: m[1], value: m[2] ?? '' };
  if (/^[ \t]*#( |$)/.test(s)) return { type: 'comment' };
  if (/^[ \t]*:END:[ \t]*$/i.test(s)) return { type: 'drawer-end' };
  if ((m = /^[ \t]*:([\p{L}\p{N}_-]+):[ \t]*$/u.exec(s))) return { type: 'drawer-begin', name: m[1] };
  if (/^[ \t]*:( |$)/.test(s)) return { type: 'fixed-width' };
  if (/^[ \t]*\|-/.test(s)) return { type: 'table-rule' };
  if (/^[ \t]*\|/.test(s)) return { type: 'table-row' };
  if (/^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(s)) return { type: 'planning' };
  if ((m = ITEM_LINE().exec(s))) return { type: 'list-item', indent: indentColumns(s) };
  return { type: 'text' };
}

const ITEM_LINE = withBullets((b) => new RegExp(`^([ \\t]*)(?:${b})(?: |$)`), '[-+]|\\*(?=[ \\t])');
const MARKER = /#\+(?:begin|end)_/i;
const STARS = /^\*+ /;
const same = (x, y) => x === y || (x.text === y.text && x.eol === y.eol);
const sameWords = (a, b) => a === b || (a.open.join('\0') === b.open.join('\0') && a.done.join('\0') === b.done.join('\0'));

/** One line's node, outside any block. */
function lineNode(line, kw) {
  const c = classify(line.text);
  if (c.type !== 'headline') return Object.freeze({ ...c, line });
  const { rest, level } = c;
  return Object.freeze({ type: 'headline', level, line, ...headlineParts(rest, kw) });
}

/** The blocks whose text is not read as Org. */
const LITERAL = new Set(['comment', 'example', 'export', 'src', 'verse']);

/**
 * Every line as one node, in line order, with no nesting. A headline node has no children here; `parse` nests them.
 * With the result for an earlier text as `prev`, the lines that did not change keep their nodes and only the changed
 * lines are classified again. That holds while no block begins or ends in the changed lines and the TODO words are the
 * same; otherwise the whole text is read again.
 * @param {string} text
 * @param {ParseOptions} [options]
 * @param {{ lines: Line[], nodes: Node[], kw: any }} [prev]
 * @returns {{ lines: Line[], nodes: Node[], kw: any }}
 */
export function parseNodes(text, options = {}, prev = null) {
  const kw = options.todo ?? DEFAULT_TODO;
  const lines = splitLines(text);
  if (prev && sameWords(prev.kw, kw)) {
    const old = prev.lines;
    const most = Math.min(lines.length, old.length);
    let head = 0;
    while (head < most && same(lines[head], old[head])) head++;
    let tail = 0;
    while (tail < most - head && same(lines[lines.length - 1 - tail], old[old.length - 1 - tail])) tail++;
    if (head === lines.length && head === old.length) return prev;
    const touched = (ls, to) => { for (let i = head; i < to; i++) if (MARKER.test(ls[i].text)) return true; return false; };
    // a line that becomes or stops being a heading can close or open a block around it
    const stars = (ls, to) => { let n = 0; for (let i = head; i < to; i++) if (STARS.test(ls[i].text)) n++; return n; };
    const headsMoved = stars(lines, lines.length - tail) !== stars(old, old.length - tail) && MARKER.test(text);
    if (!headsMoved && !touched(lines, lines.length - tail) && !touched(old, old.length - tail)) {
      const before = head > 0 ? prev.nodes[head - 1].type : '';
      const inBlock = before === 'block-line' || (before === 'block-begin' && LITERAL.has(prev.nodes[head - 1].name)); // no line of a literal block is anything else
      const changed = lines.slice(head, lines.length - tail);
      const mid = changed.map((l) => (inBlock ? Object.freeze({ type: 'block-line', line: l }) : lineNode(l, kw)));
      return { kw, lines: [...old.slice(0, head), ...changed, ...old.slice(old.length - tail)], nodes: [...prev.nodes.slice(0, head), ...mid, ...prev.nodes.slice(prev.nodes.length - tail)] };
    }
  }

  // Where each block name ends, so a "#+begin_x" only opens a block when an end exists.
  const ends = new Map();
  lines.forEach((l, i) => {
    const m = /^[ \t]*#\+end_(\S+?)[ \t]*$/i.exec(l.text);
    if (m) {
      const k = m[1].toLowerCase();
      if (!ends.has(k)) ends.set(k, []);
      ends.get(k).push(i);
    }
  });
  // A line that starts with stars is a heading wherever it is, as in Org: a block does not go past one (Org writes such a line in a block with a comma).
  const nextHead = new Array(lines.length + 1).fill(lines.length);
  for (let i = lines.length - 1; i >= 0; i--) nextHead[i] = STARS.test(lines[i].text) ? i : nextHead[i + 1];
  const nodes = [];
  const closing = new Map(); // the lines that end the blocks that are open
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (closing.has(i)) { nodes.push(Object.freeze({ type: 'block-end', name: closing.get(i), line })); continue; }
    const b = BLOCK_BEGIN.exec(line.text);
    if (b) {
      const name = b[1].toLowerCase();
      const j = (ends.get(name) ?? []).find((k) => k > i && blockEnd(b[1]).test(lines[k].text));
      if (j !== undefined && j < nextHead[i]) {
        nodes.push(Object.freeze({ type: 'block-begin', name, line }));
        if (!LITERAL.has(name)) { closing.set(j, name); continue; } // a quote, center or special block holds lists, tables and text like any part of the file
        for (let k = i + 1; k < j; k++) nodes.push(Object.freeze({ type: 'block-line', line: lines[k] }));
        nodes.push(Object.freeze({ type: 'block-end', name, line: lines[j] }));
        i = j;
        continue;
      }
    }
    nodes.push(lineNode(line, kw));
  }
  return { kw, lines, nodes };
}

/**
 * @param {string} text
 * @param {ParseOptions} [options]
 * @returns {{ root: Root, options: ParseOptions }}
 */
export function parse(text, options = {}) {
  /** @type {Root} */
  const root = { type: 'root', children: [] };
  /** @type {Node[]} */
  const stack = [];
  const parent = () => (stack.length ? stack[stack.length - 1] : root);
  for (const n of parseNodes(text, options).nodes) {
    if (n.type === 'headline') {
      const node = { ...n, children: [] };
      while (stack.length && stack[stack.length - 1].level >= n.level) stack.pop();
      parent().children.push(node);
      stack.push(node);
    } else parent().children.push(n);
  }
  return { root: deepFreeze(root), options: Object.freeze({ ...options }) };
}

function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}
