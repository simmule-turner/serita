// An agenda view as a page: HTML, PostScript or PDF, made here from the lines of the view.
// Written from the Org manual (Exporting Agenda Views), the Emacs manual (PostScript Hardcopy) and the public descriptions of HTML, PostScript and PDF; no Emacs, Org, htmlize or ps-print source was read.
// The colors, the HTML and the layout of the page are our own.

import { readForms, isSym } from './lisp-read.js';
import { entryLine } from './agenda.js';
import { entryTextLines } from './agenda-extra.js';

const word = (v) => (v && v.quote !== undefined ? word(v.quote) : isSym(v) ? v.sym : v);
const flag = (v) => word(v) !== null;
const whole = (from, what) => (v) => { const n = Number(v); if (v === null || v === true || !Number.isInteger(n) || n < from) throw new Error(`Expected ${what}`); return n; };
/** The sizes of paper, width and height in points. */
const PAPER = { letter: [612, 792], legal: [612, 1008], a4: [595, 842], a3: [842, 1191], b4: [709, 1001], b5: [499, 709], executive: [540, 720], ledger: [1224, 792], statement: [396, 612], tabloid: [792, 1224] };

/** The variables that count when a view is written to a file: the default of each and how its Lisp value is read. */
export const WRITE_VARS = Object.freeze({
  'org-agenda-with-colors': { dflt: true, read: flag },
  'org-agenda-add-entry-text-maxlines': { dflt: 0, read: whole(0, 'a number of lines') },
  'org-agenda-export-html-style': { dflt: '', read: (v) => { if (v === null) return ''; if (typeof v !== 'string') throw new Error('Expected a string'); return v; } },
  'htmlize-output-type': { dflt: 'css', read: (v) => word(v) }, // the page always has a style sheet
  'ps-landscape-mode': { dflt: null, read: flag },
  'ps-number-of-columns': { dflt: 1, read: whole(1, 'a number of columns') },
  'ps-print-header': { dflt: true, read: flag },
  'ps-print-color-p': { dflt: true, read: (v) => (word(v) === 'black-white' ? 'black-white' : flag(v)) },
  'ps-paper-type': { dflt: 'letter', read: (v) => { const w = word(v); if (typeof w !== 'string' || !Object.hasOwn(PAPER, w)) throw new Error(`Expected one of ${Object.keys(PAPER).join(', ')}`); return w; } },
  // one size, or a pair: the size on a page on its side and on an upright one
  'ps-font-size': { dflt: [7, 8.5], read: (v) => {
    const x = v?.quote ?? v; const num = (n) => Number(n?.f ?? n);
    const pair = Array.isArray(x) ? [num(x[0]), num(x.tail ?? x[1])] : [num(x), num(x)];
    if (x === null || x === true || !pair.every((n) => n >= 3 && n <= 72)) throw new Error('Expected a size in points, or a pair of them');
    return pair;
  } },
});
export const readWriteVar = (name, value) => WRITE_VARS[name].read(value);
/** The values in force: `get(name)` gives one as Lisp text or nothing; the later maps count over the earlier ones and over it. */
export function writeSettings(get = () => null, ...maps) {
  return Object.fromEntries(Object.entries(WRITE_VARS).map(([name, { dflt, read }]) => {
    const own = maps.findLast((m) => m?.has(name));
    const text = own ? null : get(name);
    return [name, own ? own.get(name) : text === null || text === undefined || text === '' ? dflt : read(readForms(text)[0])];
  }));
}

// ---- The lines of a view -------------------------------------------------------------------------------------------------

const LINK = /\[\[([^\]]+)\](?:\[([^\]]+)\])?\]/g;
/** Cuts a piece of text at its links, which show as their description. */
function withLinks(text, cls) {
  const out = []; let at = 0;
  for (const m of text.matchAll(LINK)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index), cls });
    out.push({ text: m[2] ?? m[1], cls: cls ?? 'link', href: /^(?:https?|mailto):/i.test(m[1]) ? m[1] : null });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), cls });
  return out;
}

/** The line of an entry in pieces: what comes before the title, the keyword, the title, the tags. */
function entrySpans(e, kind, prefix) {
  const { line, at } = entryLine(e, kind, prefix);
  const out = []; let left = line.slice(0, at); let rest = line.slice(at);
  const label = e.label?.trim();
  const l = label ? left.lastIndexOf(label) : -1;
  if (l >= 0 && !e.graph) out.push({ text: left.slice(0, l) }, { text: label, cls: e.kind === 'deadline' || (e.late > 0 && !e.again) ? 'due' : 'planned' }, { text: left.slice(l + label.length) });
  else out.push({ text: left });
  if (e.todo && rest.startsWith(e.todo)) { out.push({ text: e.todo, cls: e.done ? 'done' : 'todo' }); rest = rest.slice(e.todo.length); }
  const tags = / +(:[^\s:][^\s]*:)$/.exec(rest);
  if (tags) out.push(...withLinks(rest.slice(0, tags.index)), { text: rest.slice(tags.index, -tags[1].length) }, { text: tags[1], cls: 'tags' });
  else out.push(...withLinks(rest));
  return out.filter((s) => s.text !== '');
}

/**
 * The view as lines, each a list of pieces { text, cls, href }. `kind` is the kind of list the entries are laid out as; `texts` how many lines of each entry's own text go under it.
 */
export function viewLines(files, view, kind, prefix, texts = 0) {
  const out = [];
  const entry = (e, k, p) => {
    out.push(entrySpans(e, k, p));
    if (texts && e.file >= 0 && files[e.file]) for (const l of entryTextLines(files[e.file].text, e.line, texts)) out.push([{ text: '    > ' }, ...withLinks(l)].filter((s) => s.text !== ''));
  };
  const plain = (text, cls) => out.push(text === '' ? [] : [{ text, cls }]);
  const body = (v, k, p) => {
    if (!v.days) { for (const e of v.entries) entry(e, k, p); return; }
    for (const d of v.days) {
      plain(d.head, d.today ? 'today' : 'day');
      for (const r of d.rows) if (r.entry) entry(r.entry, 'agenda', p); else plain(r.text, 'grid');
    }
  };
  if (view.blocks) {
    view.blocks.forEach((b, i) => {
      if (i > 0 && b.separator !== null) { plain(''); plain(b.separator, 'grid'); }
      if (b.header !== null) plain(b.header, 'head');
      body(b.view, b.kind === 'todo' || b.kind === 'alltodo' ? 'todo' : b.kind === 'search' ? 'search' : 'tags', b.prefix);
    });
    return out;
  }
  // a list says above its lines what it holds
  const heads = view.days ? [view.title] : view.text.split('\n').slice(0, -1 - view.entries.length);
  heads.forEach((l) => plain(l, 'head'));
  body(view, kind, prefix);
  return out;
}

/** The lines as plain text. */
export const linesText = (lines) => lines.map((l) => `${l.map((s) => s.text).join('')}\n`).join('');

// ---- How the pieces look -------------------------------------------------------------------------------------------------

/** Class -> its color, and whether it is bold or underlined. */
const LOOK = {
  head: { color: '#1a5fb4', bold: true }, day: { color: '#1a5fb4' }, today: { color: '#1a5fb4', bold: true, under: true }, todo: { color: '#a32d2d', bold: true }, done: { color: '#3b6d11', bold: true },
  due: { color: '#a32d2d' }, planned: { color: '#3b6d11' }, tags: { color: '#5f5e5a' }, grid: { color: '#5f5e5a' }, link: { color: '#1a5fb4', under: true },
};

// ---- HTML ----------------------------------------------------------------------------------------------------------------

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const STYLE = `<style>\nbody { background: #ffffff; color: #1c1c1a; }\npre { font: 14px/1.4 monospace; }\na { color: inherit; }\n${Object.entries(LOOK).map(([c, l]) => `.${c} { color: ${l.color};${l.bold ? ' font-weight: bold;' : ''}${l.under ? ' text-decoration: underline;' : ''} }`).join('\n')}\n</style>`;
export function linesHtml(lines, { title, settings }) {
  const colors = settings['org-agenda-with-colors'];
  const piece = (s) => {
    const inner = s.href ? `<a href="${esc(s.href)}">${esc(s.text)}</a>` : esc(s.text);
    return colors && s.cls ? `<span class="${s.cls}">${inner}</span>` : inner;
  };
  return `<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(title)}</title>\n${settings['org-agenda-export-html-style'] || STYLE}\n</head>\n<body>\n<pre>\n${lines.map((l) => `${l.map(piece).join('')}\n`).join('')}</pre>\n</body>\n</html>\n`;
}

// ---- Pages ---------------------------------------------------------------------------------------------------------------

/** The characters at 128 to 159 that the fonts of a page have besides Latin-1: their code and name. */
const EXTRA = { '€': [128, 'Euro'], '‚': [130, 'quotesinglbase'], 'ƒ': [131, 'florin'], '„': [132, 'quotedblbase'], '…': [133, 'ellipsis'], '†': [134, 'dagger'], '‡': [135, 'daggerdbl'], '‰': [137, 'perthousand'], 'Š': [138, 'Scaron'], '‹': [139, 'guilsinglleft'], 'Œ': [140, 'OE'], 'Ž': [142, 'Zcaron'],
  '‘': [145, 'quoteleft'], '’': [146, 'quoteright'], '“': [147, 'quotedblleft'], '”': [148, 'quotedblright'], '•': [149, 'bullet'], '–': [150, 'endash'], '—': [151, 'emdash'], '™': [153, 'trademark'], 'š': [154, 'scaron'], '›': [155, 'guilsinglright'], 'œ': [156, 'oe'], 'ž': [158, 'zcaron'], 'Ÿ': [159, 'Ydieresis'] };
/** One character as the code the fonts know it by, or null. */
const codeOf = (c) => { const n = c.codePointAt(0); return (n >= 32 && n < 127) || (n >= 161 && n < 256) ? n : n === 160 ? 32 : EXTRA[c]?.[0] ?? null; };
/** Text as a string of PostScript and PDF, which write it the same way. */
const quoted = (s) => `(${[...s].map((c) => { const n = codeOf(c) ?? 63; return c === '(' || c === ')' || c === '\\' ? `\\${c}` : n > 126 ? `\\${n.toString(8)}` : String.fromCharCode(n); }).join('')})`;
const WIDE = 0.6; // every letter of Courier is this wide, times the size
const n2 = (n) => String(Math.round(n * 100) / 100);

/** The lines on pages: { width, height, pages: [[{ x, y, text, size, font, color, under }]], boxes, lost }. `font` is mono, bold, sans or sansbold; `lost` counts the characters no font has. */
export function layOut(lines, { name, date, settings }) {
  const side = settings['ps-landscape-mode'];
  const [w, h] = side ? [...PAPER[settings['ps-paper-type']]].reverse() : PAPER[settings['ps-paper-type']];
  const size = settings['ps-font-size'][side ? 0 : 1];
  const columns = settings['ps-number-of-columns'];
  const margin = 42, gap = 24, step = size * 1.15;
  const boxed = settings['ps-print-header']; const boxHeight = 34;
  const top = h - margin - (boxed ? boxHeight + 12 : 0);
  const across = (w - 2 * margin - gap * (columns - 1)) / columns;
  const fits = Math.floor(across / (size * WIDE) + 0.001); const deep = Math.floor((top - margin) / step);
  if (fits < 10 || deep < 1) throw new Error('The columns are too narrow for this size of paper and letters');
  const inks = settings['org-agenda-with-colors'];
  const color = inks && settings['ps-print-color-p'] === true;
  let lost = 0;
  // a line that is too long goes on in the next one
  const rows = [];
  for (const l of lines) {
    let row = []; let col = 0;
    for (const s of l) {
      const chars = [...s.text.normalize('NFC').replace(/[\u200b-\u200f\ufe0e\ufe0f]/g, '')].flatMap((c) => (c === '\t' ? [' ', ' ', ' ', ' '] : [c]));
      lost += chars.filter((c) => codeOf(c) === null).length;
      while (chars.length) {
        if (col === fits) { rows.push(row); row = []; col = 0; }
        const part = chars.splice(0, fits - col);
        row.push({ text: part.join(''), cls: s.cls, col }); col += part.length;
      }
    }
    rows.push(row);
  }
  const pages = [];
  rows.forEach((row, i) => {
    const place = Math.floor(i / deep);
    if (i % deep === 0 && place % columns === 0) pages.push([]);
    const left = margin + (place % columns) * (across + gap);
    const y = top - (i % deep) * step - size;
    for (const s of row) {
      const look = (inks && LOOK[s.cls]) || {};
      if (s.text.trim() !== '') pages.at(-1).push({ x: left + s.col * size * WIDE, y, text: s.text, size, font: look.bold ? 'bold' : 'mono', color: color ? look.color ?? null : null, under: !!look.under });
    }
  });
  if (!pages.length) pages.push([]);
  const boxes = [];
  if (boxed) {
    boxes.push({ x: margin, y: h - margin - boxHeight, w: w - 2 * margin, h: boxHeight });
    const small = 9; const right = w - margin - 8;
    pages.forEach((p, i) => p.push({ x: margin + 8, y: h - margin - 14, text: name, size: 11, font: 'sansbold', color: null },
      ...[`Page ${i + 1}/${pages.length}`, date].map((text, k) => ({ x: right - text.length * small * WIDE, y: h - margin - 13 - k * 13, text, size: small, font: 'mono', color: null }))));
  }
  return { width: w, height: h, pages, boxes, lost };
}

const FONTS = { mono: 'Courier', bold: 'Courier-Bold', sansbold: 'Helvetica-Bold' };
const rgb = (c) => (c === null || c === undefined ? [0, 0, 0] : [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)).map(n2).join(' ');

/** The pages as a PostScript program. */
export function pagesPs(doc, { name, date }) {
  const safe = [...name].map((c) => (/[ -~]/.test(c) ? c : '?')).join('');
  const names = Object.values(EXTRA).map(([n, g]) => `Enc ${n} /${g} put`).join('\n');
  const out = ['%!PS-Adobe-3.0', `%%Title: ${safe}`, '%%Creator: Serita', `%%CreationDate: ${date}`, `%%BoundingBox: 0 0 ${doc.width} ${doc.height}`, `%%Pages: ${doc.pages.length}`, `%%DocumentNeededResources: font ${Object.values(FONTS).join(' ')}`, '%%EndComments',
    '%%BeginProlog', '/Enc ISOLatin1Encoding 256 array copy def', 'Enc 39 /quotesingle put', 'Enc 45 /hyphen put', 'Enc 96 /grave put', names,
    '/latin { findfont dup length dict begin { 1 index /FID ne { def } { pop pop } ifelse } forall /Encoding Enc def currentdict end definefont pop } bind def',
    ...Object.entries(FONTS).map(([k, f]) => `/${k} /${f} latin`), '/T { moveto show } bind def', '/U { setlinewidth moveto 0 rlineto stroke } bind def', '%%EndProlog',
    '%%BeginSetup', `<< /PageSize [${doc.width} ${doc.height}] >> setpagedevice`, '%%EndSetup'];
  doc.pages.forEach((p, i) => {
    out.push(`%%Page: ${i + 1} ${i + 1}`);
    for (const b of doc.boxes) out.push(`0.7 setlinewidth ${n2(b.x)} ${n2(b.y)} ${n2(b.w)} ${n2(b.h)} rectstroke`);
    let font = ''; let ink = '0 0 0';
    for (const s of p) {
      const f = `/${s.font} findfont ${n2(s.size)} scalefont setfont`; if (f !== font) { out.push(f); font = f; }
      const c = rgb(s.color); if (c !== ink) { out.push(`${c} setrgbcolor`); ink = c; }
      out.push(`${quoted(s.text)} ${n2(s.x)} ${n2(s.y)} T`);
      if (s.under) out.push(`${n2([...s.text].length * s.size * WIDE)} ${n2(s.x)} ${n2(s.y - s.size * 0.15)} ${n2(s.size * 0.05)} U`);
    }
    out.push('showpage');
  });
  return `${out.join('\n')}\n%%Trailer\n%%EOF\n`;
}

/** The pages as a PDF document, written with ASCII characters only, so that every storage can hold it as text. */
export function pagesPdf(doc, { name, date }) {
  const objects = [];
  const add = (body) => objects.push(body); // the number of the object
  const kids = doc.pages.map((_, i) => 6 + i * 2);
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(`<< /Type /Pages /Count ${doc.pages.length} /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] >>`);
  for (const f of Object.values(FONTS)) add(`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`);
  const fonts = Object.keys(FONTS).map((k, i) => `/${k} ${3 + i} 0 R`).join(' ');
  doc.pages.forEach((p, i) => {
    const out = doc.boxes.map((b) => `0.7 w ${n2(b.x)} ${n2(b.y)} ${n2(b.w)} ${n2(b.h)} re S`);
    for (const s of p) {
      out.push(`${rgb(s.color)} rg BT /${s.font} ${n2(s.size)} Tf ${n2(s.x)} ${n2(s.y)} Td ${quoted(s.text)} Tj ET`);
      if (s.under) out.push(`${rgb(s.color)} RG ${n2(s.size * 0.05)} w ${n2(s.x)} ${n2(s.y - s.size * 0.15)} m ${n2(s.x + [...s.text].length * s.size * WIDE)} ${n2(s.y - s.size * 0.15)} l S 0 0 0 RG`);
    }
    const stream = out.join('\n');
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${doc.width} ${doc.height}] /Resources << /Font << ${fonts} >> >> /Contents ${kids[i] + 1} 0 R >>`);
    add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  const info = add(`<< /Title ${quoted(name)} /Producer (Serita) /CreationDate (D:${date.replace(/\D/g, '')}) >>`);
  let text = '%PDF-1.4\n';
  const at = objects.map((o, i) => { const n = text.length; text += `${i + 1} 0 obj\n${o}\nendobj\n`; return n; });
  const xref = text.length;
  return `${text}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
}
