// Inline markup as it is shown: links show their description (or their path), emphasis is styled with its markers kept, as Emacs shows them.
// The Outline view draws nodes; the Text view, whose letters must keep their width, only decorates ranges of the text.

import { scanLine, unescapeLink } from '../../core/links.js';
import { scanEmphasis, emphasisByLine } from '../../core/emphasis.js';
import { analyze } from '../../core/outline.js';
import { h } from './dom.js';
import { pretty } from '../../core/pretty.js';

/** What the Outline view draws of \\name and of _ and ^ scripts (org-pretty-entities and org-use-sub-superscripts); the app sets it from the settings. */
export const display = { markers: false, entities: false, scripts: false, braces: false };

/** `text` with entities and scripts drawn as `display` says; a plain string when there is nothing to draw. */
function drawn(text) {
  if ((!display.entities && !display.scripts) || !/[\\_^]/.test(text)) return text;
  const parts = pretty(text, display);
  if (parts.every((p) => p.text !== undefined)) return text;
  const nodes = (ps) => ps.flatMap((p) => (p.text !== undefined ? [p.text] : p.entity !== undefined ? [p.entity] : [h(p.sub ? 'sub' : 'sup', { class: 'em-script' }, ...nodes(p.parts))]));
  return nodes(parts);
}


const LINKS = new Set(['bracket', 'angle', 'plain', 'radio-link']);
const MARK = { bold: '*', italic: '/', underline: '_', 'strike-through': '+', verbatim: '=', code: '~' };
const TAG = { bold: 'b', italic: 'i', underline: 'u', 'strike-through': 's', verbatim: 'code', code: 'code' };

/** The links of a line, and the ranges where a link's own text (its path) must not start emphasis. */
function objects(line, spans, radios = [], pieces = []) {
  const links = [...scanLine(line, radios).filter((o) => LINKS.has(o.kind) && !(o.kind !== 'bracket' && false)), ...pieces];
  const skip = links.map((o) => (o.kind === 'bracket' ? [o.start, o.desc !== undefined ? o.end - o.desc.length - 2 : o.end] : [o.start, o.end]));
  return { links, emphasis: spans ?? scanEmphasis(line, skip) };
}

/** Where emphasis may not start or end in a line: a bracket link's path, or a whole plain or angle link. */
const skipOf = (line) => {
  let r = skips.get(line);
  if (r === undefined) { if (skips.size > 100000) skips.clear(); r = scanSkips(line); skips.set(line, r); }
  return r;
};
const skips = new Map(); // a line is scanned once: an edit leaves nearly every line of a large file as it was
const scanSkips = (line) => scanLine(line).filter((o) => LINKS.has(o.kind)).map((o) => (o.kind === 'bracket' ? [o.start, o.desc !== undefined ? o.end - o.desc.length - 2 : o.end] : [o.start, o.end]));

/** The emphasis of every line of a text, by line number; a span may run over several lines of one paragraph. */
export const emphasisOf = (text) => emphasisByLine(analyze(text).nodes, skipOf);

/** What a link shows: its description, or its path. */
export const linkLabel = (o, line = '') => (o.kind === 'radio-link' ? line.slice(o.start, o.end) : o.kind === 'bracket' ? (o.desc !== undefined ? o.desc : unescapeLink(o.raw)) : o.kind === 'angle' ? `${o.type}:${o.path}` : `${o.type}:${o.path}`);

/**
 * The nodes for a line (or any text): `at(col)` is called by a tapped link with the column where that link starts.
 * Text with no markup comes back as one string. `pieces` are the parts of radio links that run over a line break, as radioBreaks gives them.
 * `imgAt(link)` answers { src, width, alt } for a link drawn as a picture, or null.
 */
export function inlineNodes(line, onLink, base = 0, spans = undefined, radios = [], pieces = [], imgAt = null) {
  const { links, emphasis } = objects(line, spans, radios, pieces);
  if (links.length === 0 && emphasis.length === 0) return [drawn(line)].flat();
  const items = [...links.map((o) => ({ ...o, link: true })), ...emphasis].sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  let pos = 0;
  for (const o of items) {
    if (o.start < pos) continue;
    if (o.start > pos) out.push(...[drawn(line.slice(pos, o.start))].flat());
    const pic = o.link && imgAt ? imgAt(o) : null;
    if (pic) {
      out.push(h('img', { class: 'ol-image', src: pic.src, alt: pic.alt, role: 'link', style: pic.width ? `width: ${typeof pic.width === 'string' ? pic.width : `${pic.width}px`}` : undefined, onclick: (e) => { e.stopPropagation(); onLink(base + o.start); } }));
    } else if (o.link) {
      const label = linkLabel(o, line);
      out.push(h('span', { class: 'ol-link', role: 'link', tabindex: '0', title: o.kind === 'bracket' ? unescapeLink(o.raw) : label, onclick: (e) => { e.stopPropagation(); onLink(base + o.start); } }, ...(o.kind === 'bracket' && o.desc !== undefined ? inlineNodes(label, () => onLink(base + o.start)) : [label])));
    } else {
      const m = MARK[o.kind];
      const open = o.open ?? true;
      const close = o.close ?? true;
      out.push(h(TAG[o.kind], { class: `em-${o.kind}` }, open && !display.markers ? m : null, ...(o.kind === 'verbatim' || o.kind === 'code' ? [line.slice(o.inner[0], o.inner[1])] : inlineNodes(line.slice(o.inner[0], o.inner[1]), onLink, base + o.inner[0], undefined, radios)), close && !display.markers ? m : null));
    }
    pos = o.end;
  }
  if (pos < line.length) out.push(...[drawn(line.slice(pos))].flat());
  return out;
}

/** Ranges of a line the Text view decorates: { from, to, cls }. Only what keeps the letters where they are. */
export function decorations(line, spans, radios = [], pieces = []) {
  if (!/[[*/_+=~<:]/.test(line) && !(spans && spans.length) && radios.length === 0) return [];
  const { links, emphasis } = objects(line, spans ?? [], radios);
  const out = [...links, ...pieces].map((o) => ({ from: o.start, to: o.end, cls: 'tv-link' }));
  for (const e of emphasis) {
    if (e.kind === 'underline') out.push({ from: e.start, to: e.end, cls: 'tv-u' });
    else if (e.kind === 'strike-through') out.push({ from: e.start, to: e.end, cls: 'tv-s' });
    else if (e.kind === 'verbatim' || e.kind === 'code') out.push({ from: e.start, to: e.end, cls: 'tv-code' });
  }
  return out;
}

/** A line of code in pieces: its colored ranges ({ from, to, cls }) as elements, the rest as text. Both views draw source blocks with it. */
export function coloredPieces(text, spans) {
  const cut = [...new Set([0, text.length, ...spans.flatMap((x) => [x.from, x.to])])].sort((a, b) => a - b);
  return cut.slice(0, -1).map((a, i) => { const cls = spans.find((x) => x.from <= a && x.to >= cut[i + 1])?.cls; return cls ? h('span', { class: cls }, text.slice(a, cut[i + 1])) : text.slice(a, cut[i + 1]); });
}
