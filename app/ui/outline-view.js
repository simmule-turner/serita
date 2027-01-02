// The Document view: headings as a foldable tree, with the text under each heading that is not folded.
// It only draws; the folds and the text come from the document, and taps go to `on`.

import { analyze, ellipsisLines, hiddenLines } from '../../core/outline.js';
import { orderedBullets, radioItems } from '../../core/lists.js';
import { tableView } from '../../core/table.js';
import { h, sign } from './dom.js';
import { coloredPieces, inlineNodes, emphasisOf } from './inline.js';
import { radioNames, radioBreaks } from '../../core/links.js';

/** A line's emphasis spans for the part of it that starts at `base` (the text after a checkbox). */
const shift = (list = [], base) => list.map((e) => ({ ...e, start: Math.max(0, e.start - base), end: e.end - base, inner: e.inner.map((x) => Math.max(0, x - base)) })).filter((e) => e.end > 0);

/** More rows than this are drawn in blocks of BLOCK rows. */
const LARGE = 1500;
const BLOCK = 40;

/** The start of a list item: its bullet, its counter and its checkbox, with the blanks after them. */
const ITEM = /^[ \t]*([-+*]|(?:\d+|[A-Za-z])[.)])(?:[ \t]+|$)(?:\[@(\d+|[A-Za-z])\][ \t]*)?(?:\[([ X-])\](?:[ \t]+|$))?/;
const RULE = /^[ \t]*-{5,}[ \t]*$/;
/** A date as Org writes it, or a statistics cookie. */
const MARKS = /([<[]\d{4}-\d\d-\d\d(?:[ \t][^<>\]\n]*)?[>\]](?:--[<[]\d{4}-\d\d-\d\d(?:[ \t][^<>\]\n]*)?[>\]])?)|\[(\d*)\/(\d*)\]|\[(\d*)%\]/g;

/** The plain strings among `nodes` with their dates colored and their cookies as a bar with the count. */
function dress(nodes) {
  return nodes.flatMap((n) => {
    if (typeof n !== 'string' || !/[<[]\d|\[[/%]/.test(n)) return [n];
    const out = [];
    let pos = 0;
    for (const m of n.matchAll(MARKS)) {
      if (m.index > pos) out.push(n.slice(pos, m.index));
      pos = m.index + m[0].length;
      if (m[1]) { out.push(h('span', { class: 'date' }, m[1])); continue; }
      const part = m[4] !== undefined ? Number(m[4]) / 100 : Number(m[3]) > 0 ? Number(m[2]) / Number(m[3]) : 0;
      out.push(h('span', { class: 'cookie' }, h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width: ${Math.round(Math.min(1, part) * 100)}%` })), m[0].slice(1, -1)));
    }
    if (pos < n.length) out.push(n.slice(pos));
    return out;
  });
}

/** A checkbox or radio button that shows what the file says: a tap asks for the change, and the view is drawn again from the new text. It never takes the focus, so a keyboard stays as it was. */
function tick(state, radio, label, onTap) {
  const input = h('input', { type: radio ? 'radio' : 'checkbox', class: 'box', 'aria-label': label.trim() || 'Item', onclick: (e) => { e.preventDefault(); onTap(); }, onpointerdown: (e) => e.preventDefault(), onmousedown: (e) => e.preventDefault() });
  input.checked = state === 'X';
  input.indeterminate = !radio && state === '-';
  return input;
}

/**
 * What the lines are part of: the item each line under a list item belongs to, how deep each item is, the items of radio lists, the lines of quotes,
 * and the lines that only say how others are drawn (the begin and end of a quote, the line that makes a list a radio list), which the Document view leaves out.
 */
function parts(nodes, items) {
  const owner = new Map(); const depth = new Map(); const quote = new Set(); const hidden = new Set();
  const itemOn = new Map(items.map((x) => [x.line, x]));
  for (const it of items) {
    depth.set(it, it.parent ? depth.get(it.parent) + 1 : 1);
    for (let l = it.line + 1; l < it.end; l++) if (!itemOn.has(l)) owner.set(l, it); // a deeper item comes later and takes its lines
  }
  nodes.forEach((n, line) => {
    if (n.type === 'block-begin' && n.name === 'quote') {
      hidden.add(line);
      for (let l = line + 1; l < nodes.length; l++) { if (nodes[l].type === 'block-end' && nodes[l].name === 'quote') { hidden.add(l); break; } quote.add(l); }
    }
  });
  const { items: radio, marks } = radioItems(nodes, items);
  for (const l of marks) hidden.add(l);
  return { owner, depth, radio, quote, hidden, numbers: orderedBullets(nodes, items) };
}

/** The width of a character of the Document view's text font, in pixels. */
function charWidth(root) {
  const probe = document.createElement('span');
  probe.className = 'ol-line';
  probe.style.cssText = 'position:absolute;visibility:hidden;padding:0;white-space:pre';
  probe.textContent = '0'.repeat(10);
  root.append(probe);
  const w = probe.getBoundingClientRect().width / 10;
  probe.remove();
  return w || 8;
}

/**
 * @param {HTMLElement} root
 * @param {{ text: string, folds: object, tables?: object,
 *   on: { cycle(line: number): void, todo(line: number): void, actions(line: number): void, checkbox(line: number): void, item(line: number): void, cell(line: number, col: number): void } }} o
 */
export function renderOutline(root, { text, folds, tables = null, narrow = null, source = new Map(), on }) {
  const { heads, items, drawers, blocks, foldables, nodes, todo } = analyze(text);
  if (blocks.some((b) => folds[b.line])) folds = Object.fromEntries(Object.entries(folds).filter(([n]) => !blocks.some((b) => b.line === Number(n)))); // a block folded in the Emacs view is open here, where its line has no arrow
  const hidden = hiddenLines(foldables, folds);
  const dots = ellipsisLines(foldables, folds);
  const itemAt = new Map([...items, ...drawers].map((x) => [x.line, x]));
  const headAt = new Map(heads.map((x) => [x.line, x]));
  const radios = on.link ? radioNames(text) : [];
  const broken = on.link ? radioBreaks(text, radios) : new Map();
  const spans = on.link ? emphasisOf(text) : new Map();
  const dressed = parts(nodes, items);
  const rows = [];
  root.style.setProperty('--ind', `${2 * charWidth(root)}px`); // two characters of the text font: one level of indent, for headings and text alike
  let level = 0;
  let tableEnd = 0;
  nodes.forEach((node, line) => {
    const hd = headAt.get(line);
    if (hd) level = hd.level;
    if (hidden.has(line) || line < tableEnd || (narrow && (line < narrow.from || line >= narrow.to))) return; // narrowing leaves the lines outside the subtree out
    if (node.type === 'table-row' || node.type === 'table-rule') {
      const v = tableView(text, line);
      tableEnd = v.end;
      const under = dressed.owner.get(line); // a table in a list item starts where the text of the item does
      rows.push(drawTable(v, on, tables, `calc(${edge(level, under ? 37 : 13)}${under ? ` + ${dressed.depth.get(under)} * var(--item)` : ''})`));
      return;
    }
    if (hd) {
      const folded = dots.has(line) ? h('span', { class: 'dots' }, on.drag ? '' : '…') : null; // over the grip, each at a place of its own (app.css), so nothing moves when a heading is folded; beside the title when there is no grip
      const hasContent = hd.end > hd.line + 1;
      const isDone = hd.todo !== null && todo.done.includes(hd.todo);
      rows.push(h('div', { class: 'ol-head', 'data-line': String(line), style: `padding-left: calc(var(--ind) * ${hd.level - 1})` },
        h('button', { class: 'chev', 'aria-label': folds[line] ? 'Show' : 'Hide', onclick: () => on.cycle(line) }, hasContent ? (folds[line] ? '▸' : '▾') : ''),
        h('span', { class: 'gap' }),
        hd.todo === null ? null : h('button', { class: `st ${isDone ? 'done' : 'todo'}`, onclick: () => on.todo(line) }, h('span', {}, hd.todo)),
        h('span', { class: 'htext' }, h('span', { class: 'hflow' }, // the tags are on the first line at the right, and the title wraps around them; where there is too little room to share they go under it (app.css)
          hd.tags.length ? h('span', { class: 'tags' }, ...hd.tags.map((t) => h('span', { class: 'tag' }, t))) : null,
          titleOf(line, hd, node, on, radios), on.drag ? null : folded)),
        on.drag ? h('span', { class: 'grip', role: 'button', 'aria-label': 'Drag to move' }, folded, h('span', { class: 'gmark' })) : null));
      return;
    }
    const raw = node.line.text;
    if (dressed.hidden.has(line)) return;
    const src = source.get(line); // how the Emacs view draws a line of a block: its class, and the colors of its code
    const it = itemAt.get(line);
    const chev = it && it.end > it.line + 1 ? h('button', { class: 'ichev', 'aria-label': folds[line] ? 'Show' : 'Hide', onclick: () => on.cycle(line) }, folds[line] ? '▸' : '▾') : null;
    const isItem = node.type === 'list-item';
    const owner = isItem ? it : dressed.owner.get(line); // the list item the line belongs to
    // What stands before the text of the line and is drawn some other way, or is only its place: the bullet and the checkbox of an item, and the blanks before a line under one
    const lead = isItem ? ITEM.exec(raw) : null;
    const skip = lead ? lead[0].length : owner && !src ? /^[ \t]*/.exec(raw)[0].length : 0;
    const plainLine = node.type === 'text' || isItem;
    const rich = (str, from) => (on.link && plainLine ? inlineNodes(str, (c) => on.link(line, c), from, from === 0 ? (spans.get(line) ?? []) : shift(spans.get(line), from), radios, (broken.get(line) ?? []).map((p) => ({ ...p, start: p.start - from, end: p.end - from })).filter((p) => p.start >= 0), on.image ? (o) => on.image(line, o) : null) : [str]);
    const tap = isItem && on.item ? { onclick: (e) => { if (!e.target.closest('button, a, input')) on.item(line); } } : on.edit && raw.trim() !== '' ? { onclick: (e) => { if (!e.target.closest('button, a, input, [role=link]')) on.edit(line); } } : {};
    const room = chev || owner ? 37 : 13; // before the first heading the arrow needs the room
    const inset = owner ? ` + ${dressed.depth.get(owner) - 1} * var(--item)` : '';
    const props = (cls) => ({ class: `ol-line${cls}`, 'data-line': String(line), 'data-skip': skip ? String(skip) : null, style: `--pad: calc(${edge(level, room)}${inset})`, ...tap });
    if (RULE.test(raw) && node.type === 'text') { rows.push(h('div', props(' rule'), h('hr'))); return; }
    if (lead) {
      const box = lead[3];
      const text = raw.slice(skip);
      const term = /^(.*?)[ \t]+::(?:[ \t]+|$)/.exec(text);
      const mark = box !== undefined ? tick(box, dressed.radio.has(line), text, () => on.checkbox(line)) : h('span', { class: 'bullet', 'aria-hidden': 'true' }, dressed.numbers.get(line) ?? (/^[-+*]$/.test(lead[1]) ? sign(dressed.depth.get(owner) % 2 ? '•' : '◦') : lead[1]));
      rows.push(h('div', props(`${chev ? ' folds' : ''} li${src ? ` ${src.line}` : ''}`), chev, mark, h('span', { class: 'itext' },
        ...(term && !/^\d/.test(lead[1]) ? [h('b', { class: 'term' }, ...dress(rich(term[1], skip))), h('span', { class: 'def' }, ...dress(rich(text.slice(term[0].length), skip + term[0].length)))] : dress(rich(text, skip))),
        dots.has(line) ? h('span', { class: 'dots' }) : null)));
      return;
    }
    rows.push(h('div', props(`${chev ? ' folds' : ''}${src ? ` ${src.line}` : raw.trim() === '' ? ' blank' : ''}${owner ? ' cont' : ''}${dressed.quote.has(line) ? ' quote' : ''}`), chev,
      ...(raw === '' ? [' '] : src?.spans?.length ? coloredPieces(raw, src.spans) : src ? [raw] : dress(rich(raw.slice(skip), skip))), dots.has(line) ? h('span', { class: 'dots' }) : null));
  });
  // A large file is drawn in blocks of rows: the browser skips the layout and painting of a block that is off screen (content-visibility in app.css), which is most of
  // the time a 50,000-line file took. A small file is drawn as plain rows, so what the page measures right after a redraw is always real.
  if (rows.length <= LARGE) { root.replaceChildren(...rows); return; }
  const chunks = [];
  for (let i = 0; i < rows.length; i += BLOCK) chunks.push(h('div', { class: 'ol-block' }, ...rows.slice(i, i + BLOCK)));
  root.replaceChildren(...chunks);
}

/**
 * A heading's title. With no link in it the title is one button that opens the heading's actions. With links it is a row of text buttons and links in the order they
 * are written, because a link cannot sit inside a button: a screen reader reaches each one, and a tap on the text, or on the gap after it, still opens the actions.
 */
/** Where the lines under a heading of `level` begin: at its title, which stands 32px into its row (app.css). Before the first heading that is `room`. */
function edge(level, room) { return level === 0 ? `${room}px` : `32px + var(--ind) * ${level - 1}`; }

function titleOf(line, hd, node, on, radios) {
  const lead = hd.priority ? h('span', { class: 'pri', 'aria-label': `Priority ${hd.priority}` }, String(hd.priority)) : null;
  // text wraps around the tags only when it is not in a button element, so these are spans that act as buttons
  const asButton = { role: 'button', tabindex: '0', onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); on.actions(line); } } };
  const whole = (...body) => h('span', { class: 'title', ...asButton, onclick: () => on.actions(line) }, lead, ...body);
  if (!on.link) return whole(...dress([hd.title]));
  const pieces = inlineNodes(hd.title, (c) => on.link(line, c), Math.max(0, node.line.text.indexOf(hd.title, hd.level)), undefined, radios, [], on.image ? (o) => on.image(line, o) : null);
  const isLink = (n) => n instanceof Element && n.getAttribute('role') === 'link';
  if (!pieces.some(isLink)) return whole(...dress(pieces));
  const row = [];
  let run = lead === null ? [] : [lead];
  // a space at the edge of a button is dropped by the browser, so the spaces around a run of text stay outside its button
  const flush = () => {
    if (run.length > 0) {
      const before = typeof run[0] === 'string' ? /^\s*/.exec(run[0])[0] : '';
      if (before) run[0] = run[0].slice(before.length);
      const after = typeof run.at(-1) === 'string' ? /\s*$/.exec(run.at(-1))[0] : '';
      if (after) run[run.length - 1] = run.at(-1).slice(0, run.at(-1).length - after.length);
      const body = run.filter((x) => x !== '');
      if (before) row.push(before);
      if (body.length > 0) row.push(h('span', { class: 'tpart', ...asButton }, ...body));
      if (after) row.push(after);
    }
    run = [];
  };
  for (const n of dress(pieces)) { if (isLink(n)) { flush(); row.push(n); } else run.push(n); }
  flush();
  return h('span', { class: 'title', onclick: (e) => { if (!e.target.closest('[role=link]')) on.actions(line); } }, ...row); // a text button's click reaches here too
}

/** A table as a grid. A tap on a cell goes to `on.cell(line, column)`, and one on a column that shows only … to `on.expand`; a width cookie shortens what the grid shows, not the text. */
function drawTable(v, on, tables, pad) {
  const shut = tables?.shrunk?.(v.rows[0].line) ?? new Set(); // C-c TAB: a column cut to its width cookie, or to a … without one
  const clip = (c, j) => (shut.has(j) ? (v.limit[j] === null ? '…' : [...c].length > v.limit[j] ? `${[...c].slice(0, v.limit[j]).join('')}…` : c) : !tables?.wrap && v.limit[j] !== null && [...c].length > v.limit[j] ? `${[...c].slice(0, Math.max(0, v.limit[j] - 1)).join('')}…` : c);
  const trs = v.rows.map((r, i) => {
    if (r.rule && tables?.numbers) return h('tr', { class: 'rule nums' }, h('td', { class: 'num' }, `I*${v.rows.slice(0, i + 1).filter((x) => x.rule).length}`), ...Array.from({ length: v.n }, (_, j) => h('td', { class: 'num' }, `$${j + 1}`)));
    if (r.rule) return h('tr', { class: 'rule' }, h('td', { colspan: String(Math.max(1, v.n)) }));
    const no = v.rows.slice(0, i + 1).filter((x) => !x.rule).length;
    return h('tr', { 'data-line': String(r.line), class: r.cookies ? 'cookies' : v.rows.slice(i + 1).some((x) => x.rule) && !v.rows.slice(0, i).some((x) => x.rule) ? 'head' : '' },
      tables?.numbers ? h('td', { class: 'num' }, String(no)) : null,
      ...r.cells.map((c, j) => h('td', { class: `${v.align[j] === 'r' ? 'r' : v.align[j] === 'c' ? 'c' : ''}${shut.has(j) ? ' shut' : ''}`.trim(), style: tables?.wrap && !shut.has(j) && v.limit[j] !== null ? `max-width: ${v.limit[j] + 2}ch` : undefined },
        h('button', { class: /^:?=/.test(c) ? 'cell formula' : 'cell', 'aria-label': shut.has(j) && v.limit[j] === null ? `Expand column ${j + 1}` : `Cell ${j + 1}, ${c || 'empty'}`, onclick: () => (shut.has(j) && v.limit[j] === null && on.expand ? on.expand : on.cell)(r.line, j) }, (clip(c, j) === c && /[*/_+=~]/.test(c) ? inlineNodes(c, null) : clip(c, j)) || ' '))));
  });
  return h('div', { class: `ol-table${tables?.wrap ? ' wrap' : ''}${tables?.zebra ? ' zebra' : ''}`, style: [pad ? `padding-left: ${pad}` : '', tables && tables.fraction < 1 ? `max-width: ${Math.round(tables.fraction * 100)}%` : ''].filter(Boolean).join(';') || undefined }, h('table', {}, h('tbody', {}, ...trs)));
}
