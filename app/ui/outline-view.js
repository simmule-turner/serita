// The Outline view: headings as a foldable tree, with the text under each heading that is not folded.
// It only draws; the folds and the text come from the document, and taps go to `on`.

import { analyze, ellipsisLines, hiddenLines } from '../../core/outline.js';
import { tableView } from '../../core/table.js';
import { h } from './dom.js';
import { coloredPieces, inlineNodes, emphasisOf } from './inline.js';
import { radioNames, radioBreaks } from '../../core/links.js';

/** A line's emphasis spans for the part of it that starts at `base` (the text after a checkbox). */
const shift = (list = [], base) => list.map((e) => ({ ...e, start: Math.max(0, e.start - base), end: e.end - base, inner: e.inner.map((x) => Math.max(0, x - base)) })).filter((e) => e.end > 0);

/** More rows than this are drawn in blocks of BLOCK rows. */
const LARGE = 1500;
const BLOCK = 40;

const CHECKBOX = /^([ \t]*(?:[-+*]|\d+[.)])[ \t]+(?:\[@\d+\][ \t]+)?)\[([ X-])\](.*)$/s;

/** The width of a character of the Outline's text font, in pixels. */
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
  if (blocks.some((b) => folds[b.line])) folds = Object.fromEntries(Object.entries(folds).filter(([n]) => !blocks.some((b) => b.line === Number(n)))); // a block folded in the Text view is open here, where its line has no arrow
  const hidden = hiddenLines(foldables, folds);
  const dots = ellipsisLines(foldables, folds);
  const itemAt = new Map([...items, ...drawers].map((x) => [x.line, x]));
  const headAt = new Map(heads.map((x) => [x.line, x]));
  const radios = on.link ? radioNames(text) : [];
  const broken = on.link ? radioBreaks(text, radios) : new Map();
  const spans = on.link ? emphasisOf(text) : new Map();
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
      rows.push(drawTable(v, on, tables, `calc(13px + var(--ind) * ${level})`));
      return;
    }
    if (hd) {
      const hasContent = hd.end > hd.line + 1;
      const isDone = hd.todo !== null && todo.done.includes(hd.todo);
      rows.push(h('div', { class: 'ol-head', 'data-line': String(line), style: `padding-left: calc(var(--ind) * ${hd.level - 1})` },
        h('button', { class: 'chev', 'aria-label': folds[line] ? 'Show' : 'Hide', onclick: () => on.cycle(line) }, hasContent ? (folds[line] ? '▸' : '▾') : ''),
        h('span', { class: 'gap' }, '  '),
        hd.todo === null ? null : h('button', { class: `st ${isDone ? 'done' : 'todo'}`, onclick: () => on.todo(line) }, hd.todo),
        h('span', { class: 'htext' }, titleOf(line, hd, node, on, radios), // the tags go under the title when both do not fit on a line
          hd.tags.length ? h('span', { class: 'tags' }, `:${hd.tags.join(':')}:`) : null,
          dots.has(line) ? h('span', { class: 'dots' }, '…') : null),
        on.drag ? h('span', { class: 'grip', role: 'button', 'aria-label': 'Drag to move' }, '⠿') : null));
      return;
    }
    const raw = node.line.text;
    const plainLine = node.type === 'text' || node.type === 'list-item';
    const rich = (str, base) => (on.link && plainLine ? inlineNodes(str, (c) => on.link(line, c), base, base === 0 ? (spans.get(line) ?? []) : shift(spans.get(line), base), radios, (broken.get(line) ?? []).map((p) => ({ ...p, start: p.start - base, end: p.end - base })).filter((p) => p.start >= 0), on.image ? (o) => on.image(line, o) : null) : [str]);
    const m = CHECKBOX.exec(raw);
    const it = itemAt.get(line);
    const chev = it && it.end > it.line + 1 ? h('button', { class: 'ichev', 'aria-label': folds[line] ? 'Show' : 'Hide', onclick: () => on.cycle(line) }, folds[line] ? '▸' : '▾') : null;
    const src = source.get(line); // how the Text view draws a line of a block: its class, and the colors of its code
    rows.push(h('div', { class: `ol-line${src ? ` ${src.line}` : raw.trim() === '' ? ' blank' : ''}`, 'data-line': String(line), style: `--pad: calc(${chev && level === 0 ? 37 : 13}px + var(--ind) * ${level})`, ...(node.type === 'list-item' && on.item ? { onclick: (e) => { if (!e.target.closest('button, a, input')) on.item(line); } } : on.edit && raw.trim() !== '' ? { onclick: (e) => { if (!e.target.closest('button, a, input, [role=link]')) on.edit(line); } } : {}) }, chev, m ? [m[1], h('button', { class: 'box', 'aria-label': m[2] === 'X' ? 'Checked' : 'Unchecked', onclick: () => on.checkbox(line) }, `[${m[2]}]`), ...rich(m[3], m[1].length + 3)] : raw === '' ? ' ' : src?.spans?.length ? coloredPieces(raw, src.spans) : rich(raw, 0)));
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
function titleOf(line, hd, node, on, radios) {
  const lead = hd.priority ? `[#${hd.priority}] ` : '';
  if (!on.link) return h('button', { class: 'title', onclick: () => on.actions(line) }, lead, hd.title);
  const parts = inlineNodes(hd.title, (c) => on.link(line, c), Math.max(0, node.line.text.indexOf(hd.title, hd.level)), undefined, radios, [], on.image ? (o) => on.image(line, o) : null);
  const isLink = (n) => n instanceof Element && n.getAttribute('role') === 'link';
  if (!parts.some(isLink)) return h('button', { class: 'title', onclick: () => on.actions(line) }, lead, ...parts);
  const row = [];
  let run = lead === '' ? [] : [lead];
  // a space at the edge of a button is dropped by the browser, so the spaces around a run of text stay outside its button
  const flush = () => {
    if (run.length > 0) {
      const before = typeof run[0] === 'string' ? /^\s*/.exec(run[0])[0] : '';
      if (before) run[0] = run[0].slice(before.length);
      const after = typeof run.at(-1) === 'string' ? /\s*$/.exec(run.at(-1))[0] : '';
      if (after) run[run.length - 1] = run.at(-1).slice(0, run.at(-1).length - after.length);
      const body = run.filter((x) => x !== '');
      if (before) row.push(before);
      if (body.length > 0) row.push(h('button', { class: 'tpart' }, ...body));
      if (after) row.push(after);
    }
    run = [];
  };
  for (const n of parts) { if (isLink(n)) { flush(); row.push(n); } else run.push(n); }
  flush();
  return h('span', { class: 'title', onclick: (e) => { if (!e.target.closest('[role=link]')) on.actions(line); } }, ...row); // a text button's click reaches here too
}

/** A table as a grid. A tap on a cell goes to `on.cell(line, column)`; a width cookie shortens what the grid shows, not the text. */
function drawTable(v, on, tables, pad) {
  const clip = (c, j) => (!tables?.wrap && v.limit[j] !== null && [...c].length > v.limit[j] ? `${[...c].slice(0, Math.max(0, v.limit[j] - 1)).join('')}…` : c);
  const trs = v.rows.map((r, i) => {
    if (r.rule && tables?.numbers) return h('tr', { class: 'rule nums' }, h('td', { class: 'num' }, `I*${v.rows.slice(0, i + 1).filter((x) => x.rule).length}`), ...Array.from({ length: v.n }, (_, j) => h('td', { class: 'num' }, `$${j + 1}`)));
    if (r.rule) return h('tr', { class: 'rule' }, h('td', { colspan: String(Math.max(1, v.n)) }));
    const no = v.rows.slice(0, i + 1).filter((x) => !x.rule).length;
    return h('tr', { 'data-line': String(r.line), class: r.cookies ? 'cookies' : v.rows.slice(i + 1).some((x) => x.rule) && !v.rows.slice(0, i).some((x) => x.rule) ? 'head' : '' },
      tables?.numbers ? h('td', { class: 'num' }, String(no)) : null,
      ...r.cells.map((c, j) => h('td', { class: v.align[j] === 'r' ? 'r' : v.align[j] === 'c' ? 'c' : '', style: tables?.wrap && v.limit[j] !== null ? `max-width: ${v.limit[j] + 2}ch` : undefined },
        h('button', { class: /^:?=/.test(c) ? 'cell formula' : 'cell', 'aria-label': `Cell ${j + 1}, ${c || 'empty'}`, onclick: () => on.cell(r.line, j) }, (clip(c, j) === c && /[*/_+=~]/.test(c) ? inlineNodes(c, null) : clip(c, j)) || ' '))));
  });
  return h('div', { class: `ol-table${tables?.wrap ? ' wrap' : ''}${tables?.zebra ? ' zebra' : ''}`, style: [pad ? `padding-left: ${pad}` : '', tables && tables.fraction < 1 ? `max-width: ${Math.round(tables.fraction * 100)}%` : ''].filter(Boolean).join(';') || undefined }, h('table', {}, h('tbody', {}, ...trs)));
}
