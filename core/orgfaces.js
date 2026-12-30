// The look of an Org buffer in Emacs: the faces of every stretch of a line and the parts that are hidden (a link shows its description). Written from
// what Emacs 30.1 / Org 9.7.11 answered for conformance v0.1.272; no Emacs or Org source was read. Two things of that recording are left out on purpose:
// a DONE heading with no title stops Emacs from coloring what follows it, and emphasis that starts on one line can run into the stars of the next heading.

import { analyze } from './outline.js';
import { emphasisByLine, scanEmphasis } from './emphasis.js';
import { scanLine, radioNames, radioLineSet, radioBreaks } from './links.js';
import { fontify } from './lisp-font.js';

const EMPHASIS = { bold: 'bold', italic: 'italic', underline: 'underline', 'strike-through': 'strike', verbatim: 'org-verbatim', code: 'org-code' };
const LISP_FACES = { 'fl-comment': 'font-lock-comment-face', 'fl-string': 'font-lock-string-face', 'fl-keyword': 'font-lock-keyword-face', 'fl-function': 'font-lock-function-name-face', 'fl-variable': 'font-lock-variable-name-face', 'fl-constant': 'font-lock-constant-face', 'fl-builtin': 'font-lock-builtin-face', 'fl-type': 'font-lock-type-face', 'fl-warning': 'font-lock-warning-face' };
const LINKS = new Set(['bracket', 'angle', 'plain', 'radio-link']);
const STAMP = /<%%\([^>\n]*\)>|([<[])\d{4}-\d\d-\d\d(?:[ \t][^<>[\]\n]*)?[>\]](?:--[<[]\d{4}-\d\d-\d\d(?:[ \t][^<>[\]\n]*)?[>\]])?/g;
const COOKIE = /\[(\d*)\/(\d*)\]|\[(\d*)%\]/g;
const PLANNING = /(?:^|[ \t])(SCHEDULED:|DEADLINE:|CLOSED:|CLOCK:)/g;
const INFO = /^[ \t]*#\+(title|subtitle|author|email|date):/i;

/** The order in which faces lie on each other: what is drawn later lies above. */
const LEVEL = 0; const OBJECT = 1; const DONE = 2; const OVER = 3; const TOP = 4;

/** Where the emphasis inside a line may not start: the path of a link. */
const skipOf = (line) => scanLine(line).filter((o) => LINKS.has(o.kind)).map((o) => (o.kind === 'bracket' ? [o.start, o.desc !== undefined ? o.end - o.desc.length - 2 : o.end] : [o.start, o.end]));

/** The stretches of a line whose faces differ, from layers { from, to, face, z }: each has its faces, the topmost first. */
function flatten(length, layers) {
  const cuts = [...new Set([0, length, ...layers.flatMap((l) => [Math.min(l.from, length), Math.min(l.to, length)])])].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]];
    const faces = [];
    layers.map((l, n) => ({ ...l, n })).filter((l) => l.from <= a && l.to >= b).sort((x, y) => y.z - x.z || y.n - x.n).forEach((l) => { if (!faces.includes(l.face)) faces.push(l.face); });
    if (!faces.length) continue;
    const last = out.at(-1);
    if (last && last.to === a && last.faces.join() === faces.join()) last.to = b; else out.push({ from: a, to: b, faces });
  }
  return out;
}

/** Links, dates, footnotes, macros, code in a line of text, emphasis: the layers and the hidden ranges. */
function inline(text, o, put, hide) {
  const spans = o.emph ?? [];
  const literal = spans.filter((e) => e.kind === 'verbatim' || e.kind === 'code');
  const inLiteral = (i) => literal.some((e) => i >= e.start && i < e.end);
  for (const x of [...scanLine(text, o.radios), ...(o.broken ?? []).map((p) => ({ ...p, kind: 'radio-link' }))]) {
    if (inLiteral(x.start)) continue;
    if (LINKS.has(x.kind)) {
      put(x.start, x.end, 'org-link', OBJECT);
      if (x.kind === 'bracket' && o.descriptive) {
        hide.push([x.start, x.desc !== undefined ? x.end - 2 - x.desc.length : x.start + 2, true], [x.end - 2, x.end, false]);
      }
    } else if (x.kind === 'target' || x.kind === 'radio') {
      put(x.start, x.end, 'org-target', OBJECT);
      if (x.kind === 'radio') put(x.start + 3, x.end - 3, 'org-link', LEVEL);
    } else if (x.kind === 'footnote') put(x.start, x.end, 'org-footnote', OBJECT);
  }
  for (const m of text.matchAll(STAMP)) put(m.index, m.index + m[0].length, m[1] ? 'org-date' : 'org-sexp-date', OBJECT);
  for (const m of text.matchAll(/\{\{\{[a-zA-Z][-\w]*(?:\((?:(?!\}\}\}).)*\))?\}\}\}/g)) put(m.index, m.index + m[0].length, 'org-macro', OBJECT);
  for (const m of text.matchAll(/@@([-A-Za-z0-9]+:)((?:(?!@@).)*)@@/g)) {
    const end = m.index + m[0].length;
    put(m.index, m.index + 2, 'font-lock-comment-face', OBJECT); put(m.index + 2, m.index + 2 + m[1].length, 'org-tag', OBJECT); put(end - 2, end, 'font-lock-comment-face', OBJECT);
  }
  for (const m of text.matchAll(/\bsrc_([^\s[{]+)(\[[^\]\n]*\])?\{([^}\n]*)\}/g)) {
    const lang = m.index + 4; const body = m.index + m[0].length - 1 - m[3].length;
    put(m.index, m.index + m[0].length, 'org-inline-src-block', LEVEL);
    put(lang, lang + m[1].length, 'org-meta-line', OBJECT);
    if (m[3]) { put(body, body + m[3].length, 'org-block', OBJECT); if (o.source && /^(?:emacs-lisp|elisp)$/.test(m[1])) for (const s of fontify(m[3])[0]) put(body + s.from, body + s.to, LISP_FACES[s.cls], OVER); }
  }
  for (const m of text.matchAll(/\[cite(?:\/[-\w/]+)?:[^\]\n]*\]/g)) {
    put(m.index, m.index + m[0].length, 'org-cite', LEVEL);
    for (const k of m[0].matchAll(/@[-\w.:?!`'/*@+|(){}<>&^$#%~]*[\w@]/g)) put(m.index + k.index, m.index + k.index + k[0].length, o.bibliography ? 'org-cite-key' : 'error', OVER); // a key that no bibliography has is an error
  }
  for (const e of spans) {
    const lit = e.kind === 'verbatim' || e.kind === 'code';
    if (spans.some((x) => x !== e && x.open !== false && x.start === e.start - 1 && x.end >= e.end)) continue; // a marker right after another one starts nothing
    if (o.emphasized) put(e.start, e.end, EMPHASIS[e.kind], OVER);
    if (lit) for (const x of scanEmphasis(text.slice(...e.inner))) {
      const k = e.inner[0];
      if (o.emphasized) put(k + x.start, k + x.end, EMPHASIS[x.kind], OVER);
      if (o.markers) hide.push([k + x.start, k + x.inner[0], true], [k + x.inner[1], k + x.end, false]);
    }
    if (o.markers) { if (e.open) hide.push([e.start, e.inner[0], true]); if (e.close) hide.push([e.inner[1], e.end, false]); }
  }
}

/** One line: its faces and hidden ranges. `c` is what the line is part of. */
function lineLook(node, c) {
  const text = node.line.text;
  const layers = [];
  const hide = [];
  const put = (from, to, face, z) => { if (to > from) layers.push({ from, to, face, z }); };
  const all = (face, z = LEVEL, from = 0) => put(from, text.length, face, z);
  const start = /^[ \t]*/.exec(text)[0].length;
  const m = INFO.exec(text);
  if (c.open) { all('org-block'); return done(); }
  switch (node.type) {
    case 'headline': {
      const stars = node.level;
      const face = `org-level-${((node.level - 1) % 8) + 1}`;
      all(face);
      const tags = /[ \t](:[\p{L}\p{N}_@#%:]+:)[ \t]*$/u.exec(text);
      const tagAt = node.tags.length && tags ? text.lastIndexOf(tags[1]) : text.length;
      let at = stars + /^ */.exec(text.slice(stars))[0].length;
      if (node.todo) {
        const done = c.done.has(node.todo);
        const word = text.indexOf(node.todo, stars);
        put(word, word + node.todo.length, done ? 'org-done' : 'org-todo', TOP);
        at = word + node.todo.length + /^ */.exec(text.slice(word + node.todo.length))[0].length;
        if (done && c.doneLine) put(at, text.length, 'org-headline-done', DONE);
        if (!done && c.todoLine) put(at, text.length, 'org-headline-todo', DONE);
      }
      const p = /\[#[A-Z0-9]+\]/.exec(text.slice(at));
      if (p) put(at + p.index, at + p.index + p[0].length, 'org-priority', OVER);
      if (node.comment) { const k = text.indexOf('COMMENT', at); put(k, k + 7, 'org-special-keyword', OVER); }
      if (tagAt < text.length) put(tagAt, tagAt + tags[1].length, 'org-tag', OBJECT);
      if (node.tags.includes('ARCHIVE')) put(stars + 1, text.length, 'org-archived', TOP);
      inline(text, c, put, hide);
      break;
    }
    case 'keyword':
      if (m) { put(start, m[0].length, 'org-document-info-keyword', LEVEL); put(m[0].length + /^ */.exec(text.slice(m[0].length))[0].length, text.length, m[1].toLowerCase() === 'title' ? 'org-document-title' : 'org-document-info', LEVEL); } else if (/^caption$/i.test(node.key)) {
        const k = text.indexOf(':') + 1;
        put(start, k, 'org-meta-line', LEVEL); put(k + /^ */.exec(text.slice(k))[0].length, text.length, 'org-block', LEVEL);
      } else all('org-meta-line', LEVEL, start);
      return done();
    case 'comment': all('font-lock-comment-face', LEVEL, start); return done();
    case 'fixed-width': all('org-code', LEVEL, start); return done();
    case 'drawer-begin': case 'drawer-end': all('org-drawer', LEVEL, start); return done();
    case 'block-begin': all('org-block-begin-line', LEVEL, start); return done();
    case 'block-end': all('org-block-end-line', LEVEL, start); return done();
    case 'block-line':
      if (c.block === 'comment' || c.block === 'verse') inline(text, c, put, hide);
      else { all('org-block'); for (const s of c.lisp ?? []) put(s.from, s.to, LISP_FACES[s.cls], OVER); }
      return done();
    case 'table-row': case 'table-rule': {
      all('org-table', LEVEL, start);
      for (const f of text.matchAll(/\|[ \t]*(<[lrc]?\d*>)[ \t]*(?=\|)/g)) if (f[1] !== '<>') put(f.index + f[0].indexOf('<'), f.index + f[0].indexOf('>') + 1, 'org-formula', OVER);
      const mark = /^[ \t]*\|[ \t]*([#*!$^_/])[ \t]*\|/.exec(text);
      if (mark) put(mark[0].indexOf(mark[1], start + 1), mark[0].indexOf(mark[1], start + 1) + 1, 'org-formula', OVER);
      for (const f of text.matchAll(/\|[ \t]*(:=[^|\n]*)/g)) { const k = f.index + f[0].indexOf(':='); put(k, k + f[1].length, 'org-formula', OVER); }
      if (node.type === 'table-row') inline(text, c, put, hide);
      return done();
    }
    case 'list-item': {
      const it = /^([ \t]*(?:[-+*]|(?:\d+|[A-Za-z])[.)])[ \t]+)(\[@(?:\d+|[A-Za-z])\][ \t]*)?(\[[ X-]\](?=[ \t]|$))?/.exec(text);
      if (it) {
        const box = it[1].length + (it[2]?.length ?? 0);
        if (it[3]) put(box, box + 3, 'org-checkbox', OBJECT);
        const term = /^[ \t]*[-+*][ \t]+(?:.*?)[ \t]+::(?=[ \t]|$)/.exec(text);
        if (term) put(it[1].length, term[0].length, 'org-list-dt', OVER);
      }
      break;
    }
    default:
  }
  if (node.type === 'list-item' || node.type === 'headline') for (const k of text.matchAll(COOKIE)) {
    const full = k[3] !== undefined ? k[3] === '100' : k[1] !== '' && k[1] === k[2];
    put(k.index, k.index + k[0].length, full ? 'org-checkbox-statistics-done' : 'org-checkbox-statistics-todo', OVER);
  }
  if (node.type === 'headline') return done();
  if (/^%%\(/.test(text)) { all('org-sexp-date'); return done(); }
  if (/^[ \t]*#\+begin_\S/i.test(text)) { all('org-block-begin-line', LEVEL, start); return done(); }
  if (/^[ \t]*#\+(?:begin|end):/i.test(text)) { all('org-meta-line', LEVEL, start); return done(); }
  if (/^[ \t]*\+-[-+]*\+[ \t]*$/.test(text)) { all('org-table', LEVEL, start); return done(); }
  if (c.property) {
    const p = /^[ \t]*(:\S+:)(?:[ \t]+(.*))?$/.exec(text);
    if (p) { put(start, start + p[1].length, 'org-special-keyword', LEVEL); if (p[2]) put(text.length - p[2].length, text.length, 'org-property-value', LEVEL); }
  } else if (/^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED|CLOCK):/.test(text)) for (const k of text.matchAll(PLANNING)) put(k.index + k[0].length - k[1].length, k.index + k[0].length, 'org-special-keyword', LEVEL);
  inline(text, c, put, hide);
  return done();

  function done() {
    hide.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return Object.freeze({ runs: flatten(text.length, layers), hide: hide.filter((x, i) => i === 0 || x[0] >= hide[i - 1][1]) });
  }
}

/** Lines looked at before, by all that decides how they look: an edit leaves nearly every line of a large file as it was. */
const known = new Map();
let last = { key: null, looks: null };

/**
 * How each line of an Org text looks: { runs: [{ from, to, faces }], hide: [[from, to, opens]] }, where `opens` says that the text after the range is inside the link or the emphasis. The same line in the same place gives the same object again.
 * `descriptive` (org-link-descriptive), `markers` (org-hide-emphasis-markers), `source` (org-src-fontify-natively), `doneLine` (org-fontify-done-headline),
 * `todoLine` (org-fontify-todo-headline) and `emphasized` (org-fontify-emphasized-text) are the settings that change it.
 */
export function orgLooks(text, { descriptive = true, markers = false, source = true, doneLine = true, todoLine = false, emphasized = true } = {}) {
  const how = `${+descriptive}${+markers}${+source}${+doneLine}${+todoLine}${+emphasized}`;
  const key = `${how}\u0000${text}`;
  if (last.key === key) return last.looks;
  const a = analyze(text);
  const { nodes } = a;
  const emph = emphasisByLine(nodes, skipOf);
  const radios = text.includes('<<<') ? radioNames(text) : [];
  const radioOk = radios.length ? radioLineSet(text) : new Set();
  const broken = radios.length ? radioBreaks(text, radios) : new Map();
  const bibliography = /^[ \t]*#\+bibliography:/im.test(text);
  const done = new Set(a.todo.done);
  for (let i = 0; i < nodes.length; i++) { // headings and comment blocks, whose emphasis is read line by line
    if (nodes[i].type !== 'headline' && !(nodes[i].type === 'block-line' && !emph.has(i) && /[*/_+=~]/.test(nodes[i].line.text))) continue;
    const t = nodes[i].line.text; const from = nodes[i].type === 'headline' ? nodes[i].level + 1 : 0;
    const found = scanEmphasis(t.slice(from), skipOf(t).map(([a1, b1]) => [a1 - from, b1 - from]));
    if (found.length) emph.set(i, found.map((e) => ({ start: e.start + from, end: e.end + from, kind: e.kind, inner: [e.inner[0] + from, e.inner[1] + from], open: true, close: true })));
  }
  const lisp = new Map();
  if (source) for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].type !== 'block-begin' || !/^[ \t]*#\+begin_src[ \t]+(?:emacs-lisp|elisp)\b/i.test(nodes[i].line.text)) continue;
    let j = i + 1;
    while (nodes[j]?.type === 'block-line') j++;
    fontify(nodes.slice(i + 1, j).map((n) => n.line.text).join('\n')).forEach((s, k) => lisp.set(i + 1 + k, s));
  }
  let block = null;
  let property = false;
  let open = false; // under a begin_src line that has no end line yet: code up to the next heading
  const base = `${how}${+bibliography}${[...done].join(' ')}`;
  if (known.size > 60000) known.clear();
  const looks = nodes.map((node, i) => {
    if (node.type === 'block-begin') block = node.name; else if (node.type === 'block-end' || node.type === 'headline') block = null;
    if (node.type === 'headline' || node.type === 'drawer-end') property = false;
    const inProperty = property;
    if (node.type === 'headline' || node.type === 'block-begin') open = false;
    const inOpen = open;
    if (/^[ \t]*#\+begin_src\b/i.test(node.line.text) && node.type !== 'block-begin' && node.type !== 'block-line') open = true;
    if (node.type === 'drawer-begin' && /^properties$/i.test(node.name)) property = true;
    const c = { descriptive, markers, source, doneLine, todoLine, emphasized, bibliography, done, block, open: inOpen, property: inProperty, emph: emph.get(i), radios: radioOk.has(i) ? radios : [], broken: broken.get(i), lisp: lisp.get(i) };
    const id = `${base}\u0001${node.type}\u0001${node.type === 'block-line' ? block : ''}\u0001${+inProperty}${+inOpen}\u0001${c.emph ? JSON.stringify(c.emph) : ''}\u0001${c.radios.join('\u0002')}\u0001${c.broken ? JSON.stringify(c.broken) : ''}\u0001${c.lisp?.length ? JSON.stringify(c.lisp) : ''}\u0001${node.todo ?? ''}\u0001${node.line.text}`;
    let look = known.get(id);
    if (!look) known.set(id, look = lineLook(node, c));
    return look;
  });
  last = { key, looks };
  return looks;
}

/** What a face gives: the name of its color, and b, i, u or s for bold, italic, underlined and struck through. Where faces lie on each other the topmost color shows and the rest adds up. */
export const FACE_LOOK = Object.freeze({
  bold: [null, 'b'], italic: [null, 'i'], underline: [null, 'u'], strike: [null, 's'],
  'org-verbatim': ['gray', ''], 'org-code': ['gray', ''], 'org-block': ['gray', ''], 'org-inline-src-block': ['gray', ''], 'org-archived': ['gray', ''],
  'org-document-info-keyword': ['gray', ''], 'org-document-title': ['title', 'b'], 'org-document-info': ['title', ''],
  'org-meta-line': ['comment', ''], 'org-block-begin-line': ['comment', ''], 'org-block-end-line': ['comment', ''], 'font-lock-comment-face': ['comment', ''], 'org-formula': ['comment', ''],
  'org-level-1': ['function', ''], 'org-level-2': ['variable', ''], 'org-level-3': ['keyword', ''], 'org-level-4': ['comment', ''], 'org-level-5': ['type', ''], 'org-level-6': ['constant', ''], 'org-level-7': ['builtin', ''], 'org-level-8': ['string', ''],
  'org-todo': ['todo', 'b'], 'org-done': ['done', 'b'], 'org-checkbox-statistics-todo': ['todo', 'b'], 'org-checkbox-statistics-done': ['done', 'b'],
  'org-headline-done': ['headdone', ''], 'org-headline-todo': ['headtodo', ''], 'org-tag': [null, 'b'], 'org-checkbox': [null, 'b'], 'org-list-dt': [null, 'b'], 'org-target': [null, 'u'],
  'org-priority': ['keyword', ''], 'org-special-keyword': ['keyword', ''], 'org-drawer': ['drawer', ''], 'org-table': ['drawer', ''], 'org-property-value': ['text', ''],
  'org-date': ['date', 'u'], 'org-footnote': ['date', 'u'], 'org-sexp-date': ['date', ''], 'org-link': ['link', 'u'], 'org-cite': ['link', 'u'], 'org-cite-key': ['link', 'u'], error: ['warning', 'b'], 'org-macro': ['macro', ''],
  'font-lock-string-face': ['string', ''], 'font-lock-keyword-face': ['keyword', ''], 'font-lock-function-name-face': ['function', ''], 'font-lock-variable-name-face': ['variable', ''], 'font-lock-constant-face': ['constant', ''], 'font-lock-builtin-face': ['builtin', ''], 'font-lock-type-face': ['type', ''], 'font-lock-warning-face': ['warning', 'b'],
});

/** The classes that draw a list of faces: e-NAME for the color, and e-b, e-i, e-u, e-s. */
export function faceClass(faces) {
  const color = faces.map((f) => FACE_LOOK[f]?.[0]).find(Boolean);
  const marks = new Set(faces.flatMap((f) => [...(FACE_LOOK[f]?.[1] ?? '')]));
  return [...(color ? [`e-${color}`] : []), ...[...marks].map((x) => `e-${x}`)].join(' ');
}
