// Info files made by other programs (.info): their nodes in the shape core/info.js gives Serita's own manuals, so the same reader shows them.
// Written from the Texinfo manual's description of the Info format. The text of an Info file is laid out for a wide screen; paragraphs are joined
// here so that a phone breaks the lines, and what stands in columns is kept as it is.
import { ManualError } from './info.js';

const SEPARATOR = /\n?\x1f(?:\x0c)?\n/;
const base = (name) => name.replace(/^.*\//, '').replace(/\.gz$/i, '').replace(/\.info$/i, '').toLowerCase();
const unquoted = (s) => s.replace(/\x7f/g, '').replace(/\s+/g, ' ').trim();

/** `(file)Node`, `Node` or `(file)` as { file, node }. */
function place(id) {
  const m = /^\(([^)]*)\)\s*(.*)$/s.exec(id.trim());
  const node = unquoted(m ? m[2] : id) || 'Top';
  return m ? { file: base(m[1]), node } : { node };
}

/** The names of the other files of a manual that is split, from its indirect table; empty for one in a single file. */
export function partsOfInfo(text) {
  const m = /\x1f(?:\x0c)?\nindirect:[ \t]*\n([^\x1f]*)/i.exec(text);
  return m ? [...m[1].matchAll(/^(.+?): *\d+ *$/gm)].map((x) => x[1]) : [];
}

export const isInfoText = (text) => /\x1f(?:\x0c)?\n(?:File:|.*\bNode:)/.test(text);

/** The header line of a node: its name and where Next, Prev and Up lead. */
function header(line) {
  const get = (key) => { const m = new RegExp(`(?:^|[,\\s])${key}:[ \\t]+(?:\\x7f([^\\x7f]*)\\x7f|((?:\\([^)]*\\))?[^,\\t]*))`, 'i').exec(line); return m ? (m[1] ?? m[2]).trim() : null; };
  return { node: get('Node'), next: get('Next'), prev: get('Prev(?:ious)?'), up: get('Up') };
}

const NOTE = /\*note\s+(?:(\x7f[^\x7f]*\x7f|[^:]+?)::|(\x7f[^\x7f]*\x7f|[^:]+?):\s+((?:\([^)]*\)\s*)?(?:\x7f[^\x7f]*\x7f|[^.,\t]*)))/gi;

/** Text with its cross-references as links. */
function textSegments(str) {
  const out = [];
  let pos = 0;
  const text = (s) => { if (s) out.push({ t: 'text', text: s }); };
  for (const m of str.matchAll(NOTE)) {
    text(str.slice(pos, m.index));
    const to = place(m[1] ?? m[3]);
    out.push({ t: 'link', text: unquoted(m[1] ?? m[2]), to });
    pos = m.index + m[0].length;
  }
  text(str.slice(pos));
  return out;
}

const indentOf = (l) => /^ */.exec(l)[0].length;
const joined = (lines) => lines.map((l) => l.trim()).join(' ');
const BULLET = /^( *)([•*-]|\d+\.) +(?=\S)/;

/** Whether the lines of a paragraph are text that can be broken anywhere: nothing in them stands in columns. */
const flows = (lines) => lines.every((l) => !/\S {3,}\S/.test(l.trim())) && lines.slice(1).every((l) => indentOf(l) === indentOf(lines[1]));

/** The text of a node as blocks. */
function blocksOf(lines) {
  const out = [];
  const groups = [];
  let g = [];
  for (const l of [...lines, '']) { if (l.trim() === '') { if (g.length) groups.push(g); g = []; } else g.push(l); }
  for (const p of groups) {
    if (p.length === 2 && /^(\*+|=+|-+|\.+)$/.test(p[1].trim()) && p[1].trim().length > 1 && Math.abs(p[1].trim().length - p[0].trim().length) <= 2) { out.push({ type: 'p', heading: true, segs: [{ t: 'bold', text: p[0].trim() }] }); continue; }
    const b = BULLET.exec(p[0]);
    const list = out.at(-1);
    if (b && !p.some((l) => /\S {3,}\S/.test(l.replace(BULLET, '').trim()))) {
      const items = [];
      for (const l of p) { const m = BULLET.exec(l); if (m && m[1].length === b[1].length) items.push([l.slice(m[0].length)]); else items.at(-1).push(l); }
      const made = items.map((x) => ({ term: null, segs: textSegments(joined(x)), blocks: [] }));
      const ordered = /\d/.test(b[2]);
      if (list?.type === 'list' && list.ordered === ordered && list.at === b[1].length) list.items.push(...made);
      else out.push({ type: 'list', ordered, at: b[1].length, items: made });
      continue;
    }
    // an example stands at least five columns in; a paragraph starts at the margin or a little in from it
    const deep = Math.min(...p.map(indentOf));
    if (list?.type === 'list' && deep > list.at && deep <= list.at + 4 && flows(p)) { list.items.at(-1).blocks.push({ type: 'p', segs: textSegments(joined(p)) }); continue; }
    const term = p.length > 1 && deep < 5 && indentOf(p[1]) >= indentOf(p[0]) + 5 && flows(p.slice(1)) ? 1 : 0;
    if (term) { out.push({ type: 'p', segs: [{ t: 'bold', text: p[0].trim() }] }, { type: 'p', segs: textSegments(joined(p.slice(1))) }); continue; }
    if (deep < 5 && flows(p)) { out.push({ type: 'p', segs: textSegments(joined(p)) }); continue; }
    if (out.at(-1)?.type === 'pre' && deep >= 5) { out.at(-1).text += `\n\n${p.map((l) => l.slice(5)).join('\n')}`; continue; }
    out.push({ type: 'pre', text: p.map((l) => l.slice(Math.min(deep, 5))).join('\n') });
  }
  for (const b of out) delete b.at;
  return out;
}

const ENTRY = /^\* +(?:(\x7f[^\x7f]*\x7f|.+?)::[ \t]*(.*)|(\x7f[^\x7f]*\x7f|.+?):[ \t]+((?:\([^)]*\)[ \t]*)?(?:\x7f[^\x7f]*\x7f|.*?))(?:\.(?:[ \t]+(.*))?|,[ \t]*(.*)|\t(.*))?)$/s;

/** The menu of a node: its entries, the lines between them, and where the text goes on. An entry's description may run over the next lines. */
function menuOf(lines) {
  const entries = [];
  let cur = null;
  for (const l of lines) {
    if (/^\* +\S/.test(l)) { cur = [l]; entries.push(cur); } else if (l.trim() === '') cur = null; else if (cur) cur.push(l.trim()); else entries.push(l.trim());
  }
  return entries.map((e) => {
    if (typeof e === 'string') return { comment: e };
    const m = ENTRY.exec(e.join(' ').trimEnd());
    if (!m) return { comment: e.join(' ').replace(/^\* +/, '') };
    const label = unquoted(m[1] ?? m[3]);
    const to = place(m[1] ?? m[4]);
    return { name: to.node, ...(to.file ? { file: to.file } : {}), ...(label !== to.node ? { label } : {}), desc: (m[2] ?? m[5] ?? m[6] ?? m[7] ?? '').trim() };
  });
}

/**
 * A manual from its Info file. `texts` holds the text of each file by name; `main` is the one that names the others when the manual is split.
 * @param {Map<string, string>} texts @param {string} main
 */
export function parseInfoFile(texts, main) {
  const first = texts.get(main);
  if (!isInfoText(first) && partsOfInfo(first).length === 0) throw new ManualError(`${main} is not an Info file`);
  const parts = partsOfInfo(first);
  const missing = parts.filter((p) => !texts.has(p) && !texts.has(`${p}.gz`));
  if (missing.length) throw new ManualError(`${main} is in several parts; choose these with it: ${missing.join(', ')}`);
  const file = base(main);
  const nodes = [];
  const byName = new Map();
  const index = [];
  const anchors = {};
  for (const text of [first, ...parts.map((p) => texts.get(p) ?? texts.get(`${p}.gz`))]) {
    const chunks = `\n${text.replace(/\r\n/g, '\n')}`.split(SEPARATOR);
    for (const chunk of chunks.slice(1)) {
      if (/^tag table:/i.test(chunk)) { // an anchor belongs to the node that starts last before it
        const marks = [...chunk.matchAll(/^(Node|Ref): (.*?)\x7f(\d+)/gm)].map((m) => ({ ref: m[1] === 'Ref', name: m[2], at: Number(m[3]) }));
        const starts = marks.filter((x) => !x.ref).sort((a, b) => a.at - b.at);
        for (const r of marks.filter((x) => x.ref)) { let on = null; for (const s of starts) if (s.at <= r.at) on = s.name; if (on) anchors[r.name] = on; }
        continue;
      }
      const nl = chunk.indexOf('\n');
      const head = header(nl < 0 ? chunk : chunk.slice(0, nl));
      if (!head.node || byName.has(head.node)) continue;
      const isIndex = /\x00\x08\[index\x00\x08\]/.test(chunk);
      const body = chunk.slice(nl + 1).replace(/\x00\x08\[image[^\x00]*?(?:alt="((?:[^"\\]|\\.)*)")?[^\x00]*\x00\x08\]/g, (all, alt) => (alt ? `[${alt}]` : '')).replace(/\x00\x08\[[^\x00]*\x00\x08\]/g, '').split('\n');
      const at = body.findIndex((l) => /^\* menu:/i.test(l));
      const list = at < 0 ? [] : menuOf(body.slice(at + 1));
      const blocks = blocksOf(at < 0 ? body : body.slice(0, at));
      const title = blocks[0]?.heading ? blocks.shift().segs[0].text : head.node;
      const here = (id) => { if (!id) return null; const p = place(id); return p.file && p.file !== file ? null : p.node; };
      const node = { name: head.node, title, level: 0, id: null, children: [], parent: null, blocks, next: here(head.next), prev: here(head.prev), up: here(head.up), menu: list };
      if (isIndex) {
        node.menu = list.filter((e) => e.name).map((e) => ({ ...e, desc: '' }));
        for (const e of node.menu) index.push({ kind: 'cindex', term: (e.label ?? e.name).replace(/ <\d+>$/, ''), node: e.name });
      }
      byName.set(node.name, node); nodes.push(node);
    }
  }
  if (!nodes.length) throw new ManualError(`${main} has no nodes`);
  // a link to an anchor goes to the node that holds it; one to a node that is not there is left out of the header
  for (const n of nodes) {
    for (const k of ['next', 'prev', 'up']) if (n[k] !== null && !byName.has(n[k])) n[k] = anchors[n[k]] ?? null;
    let up = n.up; const seen = new Set([n.name]);
    while (up && !seen.has(up) && byName.has(up)) { seen.add(up); n.level++; up = byName.get(up).up; }
  }
  const top = byName.get('Top') ?? nodes[0];
  return { file, title: top.title === 'Top' ? file : top.title, nodes, index, order: nodes.map((n) => n.name), anchors, first: top.name };
}
