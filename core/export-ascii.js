// Plain-text export (C-c C-e t). Written from the observed output of Emacs 30.1 / Org 9.7.11 (conformance v0.1.98 and v0.1.99); no Emacs or Org source was read.
// exportAscii(text, options) returns the text for one buffer; `body: true` leaves out the title block, the table of contents and the creator line.
// options.charset is 'ascii' (the default), 'latin1' or 'utf-8'.

import { ENTITIES } from './entities.js';
import { ASCII_ENTITIES } from './entities-ascii.js';
import { scanLine, unescapeLink } from './links.js';
import { literalOverPlain, scanEmphasis } from './emphasis.js';
import { translate } from './dictionary.js';
import { fillIn, optionLine } from './export-vars.js';
import { dropSpecialColumn, expandAbbrev, codeLines, dedent, coderefText, ExportError, KEYWORD, NUMBER, TS_RE, expandMacros, isBlank, isImageUrl, brokenLink, expandDocument, loadDocument, unescapeCode, parseElements, resolveAttachments, planningParts, withSnippets, elementKind, headArgs, LEFT_OUT, exportWith, filteredObject as filteredText, through as filtered } from './export-common.js';

export { ExportError };

const HARD = '\n';
const SENTENCE = '\u0001';
const SOFT = '\u0003'; // a line break of the source, kept until the filters have run
/** A text through its filters, which see the line breaks of the source; what they give is filled again. */
const through = (ctx, kind, text) => {
  if (!ctx.filters) return text;
  const shown = text.replace(/\u0001/g, '').replace(/\u0003/g, '\n');
  const got = filtered(ctx, kind, shown);
  return got === shown ? text : text.includes(HARD) ? got : got.replace(/\n/g, SOFT);
};
/** Lines through the filter of their element, which gets them with the blank lines after it. */
const throughText = (ctx, kind, lines, blank = 0) => filtered(ctx, kind, `${lines.join('\n')}\n${'\n'.repeat(blank)}`);
const linesOf = (t) => (t === '' ? [] : t.replace(/\n$/, '').split('\n'));
const throughLines = (...a) => linesOf(throughText(...a));
const OBJECTS = (ctx) => ({ filters: true, lisp: { filter: (kind, text) => through(ctx, kind, text) } });
const filteredObject = (ctx, ...rest) => filteredText(OBJECTS(ctx), ...rest);

// ---- Characters ---------------------------------------------------------------------------------------------------------------

const CHARSETS = {
  ascii: { bullets: ['*', '+', '-'], rules: ['=', '~', '-'], title: '_', toc: '_', hr: '-', box: [',----', '| ', '`----'], special: false, top: '', mid: '-', bottom: '', grid: ['|', '+++', '+++', '+++'] },
  latin1: { bullets: ['§', '¶'], rules: ['=', '~', '-'], title: '_', toc: '_', hr: '-', box: [',----', '| ', '`----'], special: false, top: '', mid: '-', bottom: '', grid: ['|', '+++', '+++', '+++'] },
  'utf-8': { bullets: ['◊'], rules: ['═', '─', '╌'], title: '━', toc: '─', hr: '―', box: ['┌────', '│ ', '└────'], special: true, top: '━', mid: '─', bottom: '━', grid: ['│', '┍┯┑', '├┼┤', '┕┷┙'] },
};

const entity = (name, cs) => {
  const e = ENTITIES[name];
  if (!e) return null;
  if (cs === 'utf-8') return e.utf8;
  const a = ASCII_ENTITIES[name];
  return a ? (cs === 'latin1' ? a[1] : a[0]) : e.utf8;
};

// ---- Widths and filling -------------------------------------------------------------------------------------------------------

const WIDE = [[0x1100, 0x115f], [0x2e80, 0xa4cf], [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe30, 0xfe6f], [0xff00, 0xff60], [0xffe0, 0xffe6], [0x1f300, 0x1f64f], [0x20000, 0x3fffd]];
const isWide = (cp) => WIDE.some(([a, b]) => cp >= a && cp <= b);
/** The columns a text takes: Chinese, Japanese and Korean characters take two. */
const swidth = (s) => { let w = 0; for (const c of s) { const cp = c.codePointAt(0); w += isWide(cp) ? 2 : (cp >= 0x300 && cp <= 0x36f ? 0 : 1); } return w; };

/** The pieces of a word a line may be broken between: a wide character stands alone. */
const pieces = (word) => {
  const out = [];
  let run = '';
  for (const c of word) {
    if (isWide(c.codePointAt(0))) { if (run) { out.push(run); run = ''; } out.push(c); } else run += c;
  }
  if (run) out.push(run);
  return out;
};

/** Fills text to `width` columns; a line break in the text stays one. No line ends after a period with a single space behind it: it would look like the end of a sentence (conformance 0.1.220). */
function fill(text, full, hang = 0) {
  text = text.replace(/\u0003/g, ' ');
  const out = [];
  for (const seg of text.split(HARD)) {
    let line = '';
    let lw = 0;
    let keep = -1; // where the last word starts, when no line may end before the next one
    let gap = 1; // two spaces follow a sentence that ended at a line break of the source
    for (let word of seg.split(/[ \t]+/).filter((w) => w !== '')) {
      const ends = word.endsWith(SENTENCE);
      if (ends) word = word.slice(0, -1);
      pieces(word).forEach((p, k) => {
        const pw = swidth(p);
        const sp = k === 0 && line !== '' ? gap : 0;
        const width = out.length ? full - hang : full;
        if (line !== '' && lw + sp + pw > width) {
          if (k === 0 && keep > 0) { out.push(line.slice(0, keep - 1)); line = `${line.slice(keep)} ${p}`; } else { out.push(line); line = p; }
          lw = swidth(line);
        } else { line += ' '.repeat(sp) + p; lw += sp + pw; }
      });
      gap = ends ? 2 : 1;
      if (ends || !word.endsWith('.')) keep = -1; else { const at = line.length - word.length; if (keep < 0 || !line.slice(0, at).endsWith('. ')) keep = at; }
    }
    out.push(line);
  }
  return out;
}

/** A text that ends in a line break. */
const ended = (t) => (t === '' || t.endsWith('\n') ? t : `${t}\n`);
const spaces = (n) => ' '.repeat(Math.max(0, n));
/** Indentation to a column the way Emacs writes it: tabs, then spaces. */
const tabbed = (n) => '\t'.repeat(Math.floor(n / 8)) + spaces(n % 8);
const indentLines = (lines, n) => lines.map((l) => (l.trim() === '' ? l : spaces(n) + l));
const expandTabs = (l) => { let out = ''; for (const c of l) { if (c === '\t') out += spaces(8 - (out.length % 8)); else out += c; } return out; };
const trimBlank = (lines) => { const l = [...lines]; while (l.length && l[l.length - 1] === '') l.pop(); return l; };

// ---- Objects ------------------------------------------------------------------------------------------------------------------

function plain(s, ctx, literal = false) {
  const o = ctx.o;
  const cs = literal ? { ...ctx.cs, special: false } : ctx.cs;
  let out = '';
  let i = 0;
  const skipSpaces = () => { if (/[ \n]$/.test(out) || out === '') while (s[i] === ' ') i++; };
  // with filters, the text between two objects goes through the one for plain text, and each object through its own with the spaces after it
  let mark = 0; let kind = null;
  const close = () => { if (ctx.filters && !literal && out.length > mark) out = out.slice(0, mark) + through(ctx, 'plain-text', out.slice(mark)); mark = out.length; };
  const is = (k) => { if (ctx.filters && !literal) { close(); kind = k; } };
  const note = () => {
    if (!kind) return;
    while (s[i] === ' ' || s[i] === '\t') out += s[i++];
    if (kind === 'line-break' && s[i] === '\n') out += s[i++];
    out = out.slice(0, mark) + through(ctx, kind, out.slice(mark)); mark = out.length; kind = null;
  };
  for (; i < s.length; note()) {
    const rest = s.slice(i);
    const c = s[i];
    let m;
    if (c === '[' && o.stat === false && (m = /^\[(?:\d*\/\d*|\d*%)\]/.exec(rest))) { i += m[0].length; continue; }
    if (c === '\\') {
      if ((m = /^\\\((?:[^\\]|\\(?!\)))*\\\)/.exec(rest) ?? /^\\\[(?:[^\\]|\\(?!\]))*\\\]/.exec(rest))) { if (o.tex) is('latex-fragment'); i += m[0].length; if (o.tex) out += m[0]; else skipSpaces(); continue; }
      if (/^\\\\[ \t]*(?:\n|$)/.test(rest)) { is('line-break'); out += HARD; i += 2; while (s[i] === ' ' || s[i] === '\t') i++; if (s[i] === '\n') i++; continue; }
      if (rest[1] === '-' && o['-']) { out += '\\-'; i += 2; continue; }
      if (o.e && (m = /^\\(_ +)/.exec(rest)) && ENTITIES[m[1]]) { is('entity'); out += entity(m[1], cs.name); i += m[0].length; continue; } // \_ and the spaces after it are a horizontal space
      if ((m = /^\\([a-zA-Z]+[0-9]*)(\{\})?/.exec(rest)) && (m[2] || !/^[a-zA-Z]/.test(s[i + m[0].length] ?? ''))) {
        const e = o.e ? entity(m[1], cs.name) : null;
        i += m[0].length;
        if (e !== null) is('entity'); else if (o.tex) is('latex-fragment');
        if (e !== null) out += e;
        else if (o.tex) out += m[0];
        else skipSpaces();
        continue;
      }
    }
    if (c === '$' && (m = /^\$(?=[^\s$.,;:?!'"-])([^$\n]*?[^\s.,\\$]|[^\s$.,;:?!'"-])\$(?=[\s.,;:?!'")-]|$)/.exec(rest)) && (i === 0 || s[i - 1] !== '$')) {
      i += m[0].length;
      if (o.tex) is('latex-fragment');
      if (o.tex) out += m[0]; else skipSpaces();
      continue;
    }
    if ((c === '<' || c === '[') && (m = TS_RE.exec(rest)) && m.index === 0) {
      const tail = rest.slice(m[0].length);
      const r = /^--(<|\[)(\d{4}-[^>\]]*)(>|\])/.exec(tail);
      const range = r && r[1] === m[1] ? r[0] : null;
      is('timestamp');
      out += m[0] + (range === null ? '' : cs.special && o['-'] ? `–${range.slice(2)}` : range); // a range of timestamps takes an en dash where the charset has special strings (conformance 0.1.239)
      i += m[0].length + (range ? range.length : 0);
      continue;
    }
    if (c === 's' && (m = /^src_([^\s[{]+)(?:\[([^\]]*)\])?\{([^}\n]*)\}/.exec(rest)) && (i === 0 || !/[A-Za-z0-9]/.test(s[i - 1]))) {
      i += m[0].length;
      const keep = /:exports\s+(?:code|both)/.test(m[2] ?? '');
      if (keep) is('inline-src-block');
      if (keep) out += `\`${m[3]}'`; else skipSpaces();
      continue;
    }
    if (ctx.filters && !literal && c === '[' && (m = /^\[(?:\d*\/\d*|\d*%)\]/.exec(rest))) { is('statistics-cookie'); out += m[0]; i += m[0].length; continue; }
    if (ctx.filters && !literal && (c === '_' || c === '^') && i > 0 && !/\s/.test(s[i - 1]) && o['^'] && (m = /^[_^]\{([^{}]*)\}/.exec(rest) ?? (o['^'] === true ? /^[_^](?:\*|[+-]?[\p{L}\p{N}]+(?:[.,][\p{L}\p{N}]+)*)/u.exec(rest) : null))) {
      is(c === '_' ? 'subscript' : 'superscript'); out += c + (m[1] === undefined ? plain(m[0].slice(1), ctx) : `{${plain(m[1], ctx)}}`); i += m[0].length; continue;
    }
    if (cs.special && o['-']) {
      if (rest.startsWith('---')) { out += '—'; i += 3; continue; }
      if (rest.startsWith('--')) { out += '–'; i += 2; continue; }
      if (rest.startsWith('...')) { out += '…'; i += 3; continue; }
    }
    if (c === '\n') { out += o.nl ? HARD : ctx.filters ? SOFT : ' '; i++; continue; }
    out += c; i++;
  }
  close();
  return out;
}

/** A translated fixed string, with its %s or %d filled in. */
const tr = (ctx, key, n) => translate(key, ctx.lang, ctx.cs.name === 'utf-8' ? 'utf-8' : ctx.cs.name === 'latin1' ? 'latin-1' : 'ascii').replace(/%[sd]/, n ?? '');

/** A caption label that already ends in a space (CJK) is not given a second one. */
const captionLine = (label, text) => (label.endsWith(' ') ? label + text : `${label} ${text}`);

// Emacs fill joins lines without a space where a Chinese, Japanese or Korean character is on either side of the line break.
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/;

const SECTION = (t) => (t.number !== undefined && t.number !== null ? t.number : t.title ?? '???');

/** The text of a link; a link with a description also adds an entry to the list at the end of its section. */
function linkText(it, s, ctx) {
  const raw0 = it.expanded ?? (it.kind === 'bracket'
    ? unescapeLink(s.slice(it.start + 2, it.desc !== undefined ? it.end - it.desc.length - 4 : it.end - 2))
    : `${it.type}:${it.path}`);
  const raw = it.type === 'doi' ? `https://doi.org/${it.path}` : raw0;
  const type = it.type;
  if (ctx.lisp) { const own = ctx.lisp.link(type, it.path ?? '', () => (it.kind === 'bracket' && it.desc !== undefined ? inline(it.desc, ctx) : null)); if (own !== null) { ctx.kept = own === ''; return own.replace(/\n/g, SOFT); } }
  const wasDesc = ctx.inDesc; ctx.inDesc = true;
  const desc = it.kind === 'bracket' && it.desc !== undefined ? inline(it.desc, ctx) : null;
  ctx.inDesc = wasDesc;
  const path = it.path ?? '';
  if (type === 'fuzzy' && /^\(.+\)$/.test(path)) { const ref = coderefText(ctx, path); return ref ? (desc ?? ref.text) : brokenLink(ctx, path); }
  if (type === 'custom-id' || type === 'fuzzy' || type === 'id') {
    let target = null; // { text, note }
    if (type === 'custom-id' || type === 'id') { const t = (type === 'id' ? ctx.byId : ctx.byCustomId).get(path); if (t) target = { text: SECTION(t), note: tr(ctx, 'See section %s', SECTION(t)) }; }
    else if (path.startsWith('*')) { const t = ctx.byTitle.get(path.slice(1).trim().toLowerCase()); if (t) target = { text: SECTION(t), note: tr(ctx, 'See section %s', SECTION(t)) }; }
    else {
      const key = path.trim().toLowerCase();
      const named = ctx.named.get(key);
      const t = ctx.targets.get(key);
      const h = ctx.byTitle.get(path.trim().toLowerCase());
      if (named) target = { text: String(named.n), note: tr(ctx, `See ${named.kind} %s`, named.n) };
      else if (t) target = { text: t.number ?? '???', note: t.number == null ? tr(ctx, 'Unknown reference') : tr(ctx, 'See figure %s', `(${t.number})`) };
      else if (h) target = { text: SECTION(h), note: tr(ctx, 'See section %s', SECTION(h)) };
    }
    if (!target && type === 'id' && ctx.byIdFold.has(path.toLowerCase()) && ctx.o.inputFile) return desc === null ? ctx.o.inputFile : `${desc} (${ctx.o.inputFile})`;
    if (!target) return brokenLink(ctx, path);
    if (desc === null) return target.text;
    if (ctx.linksInline) return `[${desc}] (${target.note})`;
    ctx.refs.push({ desc, text: target.note });
    return `[${desc}]`;
  }
  if (desc === null) return `<${raw}>`;
  if (type === 'doi' || type === 'info') return `[${desc}]`; // protocols Org exports itself are not listed after the section
  if (ctx.inNote || ctx.linksInline) return `[${desc}] (<${raw}>)`;
  ctx.refs.push({ desc, text: `<${raw}>` });
  return `[${desc}]`;
}

/** Text with its objects: links, emphasis, footnote references, targets and plain text. */
/** A planning line, with p:t. */
const planningText = (line) => planningParts(line).map(([word, stamp, gap]) => `${word}: ${stamp}${gap}`).join(' ');

function inline(str, ctx) {
  const s = expandMacros(str, ctx.o, ctx.cur);
  const found0 = withSnippets(s, scanLine(s, ctx.radios).filter((o) => ['bracket', 'angle', 'plain', 'radio', 'target', 'radio-link', 'footnote'].includes(o.kind) && !(ctx.inDesc && ['bracket', 'angle', 'plain'].includes(o.kind))).map((o) => expandAbbrev(o, ctx.o)), scanEmphasis(s, []).filter((e) => e.kind === 'verbatim' || e.kind === 'code'));
  const skip0 = found0.map((o) => (o.kind === 'bracket' ? [o.start, o.desc !== undefined ? o.end - o.desc.length - 2 : o.end] : [o.start, o.end]));
  const { found, emph } = literalOverPlain(s, found0, skip0, scanEmphasis(s, skip0));
  const skip = skip0;
  const items = [...found.map((o) => ({ ...o, obj: true })), ...emph].sort((a, b) => a.start - b.start || b.end - a.end);
  let out = '';
  let pos = 0;
  for (const it of items) {
    if (it.start < pos) continue;
    if (it.start > pos) out += plain(s.slice(pos, it.start), ctx);
    const before = out.length;
    if (it.obj) {
      if (it.kind === 'snippet') out += it.backend === 'ascii' ? it.value : '';
      else if (it.kind === 'bracket' || it.kind === 'angle' || it.kind === 'plain') out += linkText(it, s, ctx);
      else if (it.kind === 'target') out += '';
      else if (it.kind === 'radio') out += plain(it.name, ctx);
      else if (it.kind === 'radio-link') out += plain(s.slice(it.start, it.end), ctx);
      else if (it.kind === 'footnote') {
        if (!ctx.o.f) { pos = it.end; continue; }
        const n = footnoteNumber(it, ctx);
        out += `[${n}]`;
      }
    } else {
      const body = s.slice(it.inner[0], it.inner[1]);
      if (it.kind === 'verbatim' || it.kind === 'code') out += fillIn(ctx.o.v['org-ascii-verbatim-format'], plain(body, ctx, true));
      else {
        const inner = inline(body, ctx);
        out += it.kind === 'bold' ? `*${inner}*` : it.kind === 'italic' ? `/${inner}/` : it.kind === 'underline' ? `_${inner}_` : `+${inner}+`;
      }
    }
    pos = it.end;
    if (ctx.filters && (out.length > before || !it.obj)) ({ out, pos } = filteredObject(ctx, it, out, before, s, pos));
    else if (ctx.kept) ctx.kept = false; // a link whose function gave an empty string leaves the spaces
    else if (it.obj && out.length === before && /\s$/.test(ctx.filters ? s.slice(0, it.start) : out)) pos += /^[ \t]*/.exec(s.slice(pos))[0].length; // a removed object after a space takes its trailing spaces with it
  }
  if (pos < s.length) out += plain(s.slice(pos), ctx);
  return out;
}

/** The number of a footnote reference, given in the order the references are met; null when the reference has no definition. */
function footnoteNumber(it, ctx) {
  const label = it.label;
  const anonymous = it.inline || label === undefined || label === null || label === '';
  if (label && ctx.fnNumbers.has(label)) return ctx.fnNumbers.get(label);
  if (!anonymous && !ctx.defs.has(label)) throw new ExportError(`Definition not found for footnote ${label}`);
  const n = ctx.fnList.length + 1;
  if (!anonymous) ctx.fnNumbers.set(label, n);
  const entry = { n, inline: anonymous ? (it.def ?? '') : null, def: anonymous ? null : ctx.defs.get(label) };
  ctx.fnList.push(entry);
  if (it.inline && label) ctx.fnNumbers.set(label, n);
  if (anonymous) entry.text = inline(entry.inline, ctx); // its links are listed in the section that holds the reference
  return n;
}

// ---- Elements -----------------------------------------------------------------------------------------------------------------

function srcCode(lines, args, ctx, kind = 'src') {
  const code = codeLines(lines, args, ctx.codeState, kind);
  const width = Math.max(0, ...code.map((l) => (l.no === null ? 0 : String(l.no).length)));
  return code.map((l) => (l.no !== null ? `${String(l.no).padStart(width)}  ${l.padded ?? l.text}` : (l.padded ?? l.text)));
}

const box = (lines, cs, tabs = false) => {
  const [open, bar, close] = cs.box;
  if (lines.every((l) => l.trim() === '')) return [open, '', close];
  return [open, ...lines.map((l) => bar + (tabs ? expandTabs(l) : l)), close];
};

function renderTable(el, ctx) {
  if (!ctx.o['|']) return null;
  const all = el.rows.map((r) => (/^\|-/.test(r) ? 'rule' : r.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())));
  const rows = dropSpecialColumn(all, 'rule');
  const COOKIE = /^<([lrc])?(\d+)?>$/;
  const isCookie = (r) => r !== 'rule' && r.some((c) => c !== '') && r.every((c) => c === '' || COOKIE.test(c));
  const data = rows.filter((r) => r !== 'rule');
  const cookies = data.filter(isCookie);
  const body = rows.filter((r) => r === 'rule' || !isCookie(r));
  const n = Math.max(0, ...data.map((r) => r.length));
  const cells = body.map((r) => (r === 'rule' ? r : r.map((c) => (c === '' ? '' : inline(c, ctx)))));
  const align = [];
  const widths = [];
  for (let j = 0; j < n; j++) {
    let letter = null;
    for (const c of cookies) { const k = COOKIE.exec(c[j] ?? ''); if (k?.[1] && !letter) letter = k[1]; }
    let fields = 0; let numbers = 0;
    for (const r of data) { if (isCookie(r)) continue; fields++; if (NUMBER.test(r[j] ?? '')) numbers++; }
    align.push(letter ?? (fields > 0 && numbers / fields >= 0.5 ? 'r' : 'l'));
    widths.push(Math.max(0, ...cells.filter((r) => r !== 'rule').map((r) => swidth(r[j] ?? ''))));
  }
  const pad = (txt, w, a) => {
    const gap = w - swidth(txt);
    if (a === 'r') return spaces(gap) + txt;
    if (a === 'c') return spaces(Math.floor(gap / 2)) + txt + spaces(gap - Math.floor(gap / 2));
    return txt + spaces(gap);
  };
  // the row that starts with / groups the columns, and a group has a line at each side: < starts one, > ends one, <> does both
  const edge = new Set();
  const groupRow = all.find((r) => r !== 'rule' && r[0] === '/' && r.slice(1).some((c) => /^(?:<|>|<>)$/.test(c)));
  if (groupRow) groupRow.slice(1).forEach((g, j) => { if (g[0] === '<') edge.add(j); if (g.endsWith('>')) edge.add(j + 1); });
  const [across, topMarks, midMarks, bottomMarks] = ctx.cs.grid;
  // a rule is as long as the row under it, or the one above when it is the last; a row has only the columns it was written with
  const rule = (char, marks, k) => {
    const near = cells.slice(k + 1).find((r) => r !== 'rule') ?? cells.slice(0, Math.max(0, k)).findLast((r) => r !== 'rule') ?? [];
    const mark = (j) => (edge.has(j) ? marks[j === 0 ? 0 : j === near.length ? 2 : 1] : '');
    return near.map((_, j) => mark(j) + char.repeat(widths[j] + 2)).join('') + mark(near.length);
  };
  if (ctx.cs.top && cells[0] === 'rule') cells.shift(); // the table has its own line at the top and at the bottom
  if (ctx.cs.bottom && cells.at(-1) === 'rule') cells.pop();
  const lines = [];
  const caption = el.aff.caption ? captionLine(tr(ctx, 'Table %d:', ++ctx.counters.table), inline(el.aff.caption, ctx)) : null;
  if (caption !== null && ctx.o.v['org-ascii-caption-above']) lines.push(caption);
  if (ctx.cs.top) lines.push(rule(ctx.cs.top, topMarks, -1));
  let whole = '';
  let above = []; // a rule goes with the row after it
  cells.forEach((r, k) => {
    if (r === 'rule') { const t = rule(ctx.cs.mid, midMarks, k); if (ctx.filters && k < cells.length - 1) above.push(t); else lines.push(t); } else if (ctx.filters) {
      whole += throughText(ctx, 'table-row', [...above, r.map((c, j) => through(ctx, 'table-cell', `${edge.has(j) ? across : ''} ${pad(c, widths[j], align[j])} `)).join('') + (edge.has(r.length) ? across : '')]); above = [];
    } else lines.push(r.map((c, j) => `${edge.has(j) ? across : ''} ${pad(c, widths[j], align[j])} `).join('') + (edge.has(r.length) ? across : ''));
  });
  lines.push(...linesOf(whole));
  if (ctx.cs.bottom) lines.push(rule(ctx.cs.bottom, bottomMarks, cells.length));
  if (caption !== null && !ctx.o.v['org-ascii-caption-above']) lines.push(caption);
  return lines;
}

const TERM = /^(.*?)[ \t]+::(?:[ \t]+(.*))?$/;

function renderItems(el, ctx, width) {
  const out = [];
  const described = TERM.test(el.items[0].text.replace(/^\[@\d+\][ \t]*/, '').replace(/^\[[ X-]\][ \t]*/, ''));
  let counter = 0;
  let whole = ''; // with filters: what they gave, one after the other
  el.items.forEach((it, idx) => {
    let text = it.text;
    let m;
    const numbered = /^\d/.test(it.bullet);
    let counted = false; // a counter cookie sets the number of an item of an ordered list only
    if ((m = /^\[@(\d+)\][ \t]*/.exec(text))) { if (numbered) { counter = Number(m[1]) - 1; counted = true; } text = text.slice(m[0].length); }
    if (numbered) counter++; else if (!counted) counter = 0;
    let box = '';
    if ((m = /^\[([ X-])\][ \t]*/.exec(text))) { box = ctx.cs.name === 'utf-8' && true ? `${m[1] === 'X' ? '☑' : m[1] === '-' ? '☒' : '☐'} ` : `[${m[1]}] `; text = text.slice(m[0].length); }
    let term = null;
    if ((m = TERM.exec(text))) { if (described) term = m[1]; text = m[2] ?? ''; } // a tag is shown only in a list whose first item has one
    const rest = it.lines.map((l) => l.slice(Math.min(l.match(/^[ \t]*/)[0].length, el.base + it.width)));
    const wasItem = ctx.inItem; ctx.inItem = true; // inside an item an indented star is a bullet
    const els = parseElements([text, ...rest], ctx);
    ctx.inItem = wasItem;
    ctx.itemEls = els;
    const before = ctx.itemPad;
    let lines;
    if (described) {
      ctx.itemPad = (before ?? 0) + 6;
      const inner = els.length && !(els.length === 1 && els[0].type === 'paragraph' && els[0].lines.every((l) => l.trim() === '')) ? renderElements(els, ctx, width - 6) : [];
      if (term !== null) lines = [`${box}${fill(inline(term, ctx), width).join(' ')}${box}`, ...(inner.length ? indentLines(inner, 6) : [''])];
      else lines = [`${box}${box}`, ...indentLines(inner, 6)];
    } else {
      const bullet = numbered ? `${counter}${it.bullet.slice(-1)} ` : `${ctx.cs.name === 'utf-8' ? ({ '-': '•', '+': '⁃', '*': '‣' }[it.bullet] ?? it.bullet) : it.bullet} `;
      ctx.itemPad = (before ?? 0) + bullet.length;
      if (box && els[0]?.type === 'paragraph' && !ctx.filters) els[0].lines[0] = box + els[0].lines[0];
      const inner = renderElements(els, ctx, width - bullet.length);
      if (box && els[0]?.type === 'paragraph' && ctx.filters) inner[0] = box + (inner[0] ?? '');
      if (box && !(els[0]?.type === 'paragraph')) inner.unshift(box.trimEnd());
      lines = inner.length ? inner.map((l, k) => (k === 0 ? bullet + l : (l === '' ? l : spaces(bullet.length) + l))) : [bullet.trimEnd()];
    }
    ctx.itemPad = before;
    lines[lines.length - 1] = lines[lines.length - 1].replace(/ +$/, '');
    const blank = idx < el.items.length - 1 ? it.post ?? 0 : 0;
    if (ctx.filters) whole += throughText(ctx, 'item', lines, blank);
    else { out.push(...lines); for (let k = 0; k < blank; k++) out.push(''); }
  });
  if (ctx.filters) return linesOf(whole.replace(/\n*$/, '\n'));
  return out;
}

const centeredLines = (lines, width) => lines.map((l) => (l === '' ? l : tabbed(Math.floor((width - swidth(l)) / 2)) + l));
function renderBlock(el, ctx, siblings, k, width) {
  const { kind, args } = el;
  const body = /^(src|example|export)$/.test(kind) ? el.lines.map(unescapeCode) : el.lines;
  const sub = (w) => renderElements(parseElements(body, ctx), ctx, w);
  if (kind === 'src') {
    const exp = /:exports\s+(\S+)/.exec(args)?.[1] ?? 'code';
    const resultsEl = siblings[k + 1]?.aff?.results ? siblings[k + 1] : null;
    if (resultsEl && (exp === 'both' || exp === 'results')) resultsEl.keep = true;
    if (exp !== 'code' && exp !== 'both') return null;
    const lines = box(body.length ? srcCode(body, args, ctx) : [], ctx.cs, true);
    if (el.aff.caption) lines[ctx.o.v['org-ascii-caption-above'] ? 'unshift' : 'push'](captionLine(tr(ctx, 'Listing %d:', ++ctx.counters.listing), inline(el.aff.caption, ctx)));
    return lines;
  }
  if (kind === 'example') return box(srcCode(body, args, ctx, 'example'), ctx.cs);
  if (kind === 'verse') return indentLines(body.map((l) => (isBlank(l) ? '' : inline(l, ctx).replace(/\n/g, ' '))), ctx.o.v['org-ascii-quote-margin']);
  if (kind === 'export') return /^ascii$/i.test(args) ? body.map((l) => spaces(ctx.itemPad ?? 0) + l) : null;
  if (kind === 'comment') return null;
  if (kind === 'quote') { const margin = ctx.o.v['org-ascii-quote-margin']; const inner = sub(width - 2 * margin); return indentLines(inner.length ? inner : [''], margin); }
  if (kind === 'center') {
    const was = ctx.centered; ctx.centered = true;
    const inner = sub(width);
    ctx.centered = was;
    return ctx.filters ? inner : centeredLines(inner, width);
  }
  return sub(width);
}

const isBox = (el) => el.type === 'fixed' || (el.type === 'block' && (el.kind === 'src' || el.kind === 'example'));

/** A drawer: the properties drawer only with prop:, any other as the drawers option (d:) says. */
function renderDrawer(el, ctx, width) {
  const o = ctx.o;
  if (/^PROPERTIES$/i.test(el.name)) {
    // the first drawer under a heading is stripped before this; a later one prints its text like any drawer
    if (!o.prop) return renderElements(parseElements(el.lines, ctx), ctx, width);
    const out = [];
    for (const l of el.lines) {
      const m = /^[ \t]*:([^:\s]+):[ \t]*(.*)$/.exec(l);
      if (m && (o.prop === true || o.prop.some((n) => n.toUpperCase() === m[1].toUpperCase()))) out.push(...(ctx.filters ? throughLines(ctx, 'node-property', [`${m[1]}: ${m[2]}`.trimEnd()]) : [`${m[1]}: ${m[2]}`.trimEnd()]));
    }
    return out.length ? out : null;
  }
  const d = o.drawers;
  const listed = (d.only ?? d.not).some((n) => n.toUpperCase() === el.name.toUpperCase());
  if (d.only ? !listed : listed) return null;
  const inner = renderElements(parseElements(el.lines, ctx), ctx, width);
  const fn = o.v['org-ascii-format-drawer-function'];
  return fn.fn ? textLines(ctx.lisp.text(fn, el.name, contentsOf(inner), width)) : inner;
}
/** Lines as the text a function gets: nil when there are none. */
const contentsOf = (lines) => { const own = trimBlank(lines); return own.length ? `${own.join('\n')}\n` : null; };
/** What a function gave, as lines; nothing for an empty text. */
const textLines = (t) => { const own = t.replace(/\n+$/, ''); return own === '' ? LEFT_OUT : own.split('\n'); };

/** The lines of one element, or null when it is not exported. */
function renderElement(el, ctx, siblings, k, width) {
  switch (el.type) {
    case 'paragraph': {
      const lines = dedent(el.lines);
      const own = (l) => (ctx.o['-'] ? l.replace(/\\-/g, '') : l);
      const lead = (l) => /^[ \t]*/.exec(l)[0].length;
      const joined = lines.map((l) => (ctx.o.nl ? '\u0002'.repeat(lead(l)) : '') + l.trimStart()).reduce((acc, l) => (acc === null ? l : acc + (/[.?!][)\]}"'”’»›]*$/.test(acc) ? SENTENCE : '') + (CJK.test(acc.slice(-1)) || CJK.test(l[0] ?? '') ? '' : '\n') + l), null);
      const text = inline(ctx.filters ? `${joined}\n` : joined, ctx).replace(ctx.filters ? /[\n\u0003]+$/ : /$^/, '');
      const extra = (k === 0 && siblings === ctx.itemEls) || ctx.centered || ctx.atStart ? 0 : ctx.o.v['org-ascii-indented-line-width'];
      const spaced = (l) => l.replace(/^\u0002+/, (m) => spaces(m.length)).replace(/\u0002/g, '');
      if (extra) { // the lines up to a line break take the indentation
        const [start, ...more] = text.split(HARD);
        return [...indentLines(fill(start, width - extra), extra), ...(more.length ? fill(more.join(HARD), width) : [])].map(own).map(spaced);
      }
      const hang = !ctx.o.nl && lines.length > 1 ? lead(lines[1]) : 0; // the lines after the first are set in as the second line of the source is
      return fill(text, width, hang).map((l, n) => (n && hang ? spaces(hang) + l : l)).map(own).map(spaced);
    }
    case 'list': { const margin = ctx.itemPad === undefined ? ctx.o.v['org-ascii-list-margin'] : 0; return indentLines(renderItems(el, ctx, width - margin), margin); } // only the outermost list takes the margin
    case 'inlinetask': {
      const h = el.head;
      const w = Math.min(ctx.o.v['org-ascii-inlinetask-width'], width);
      const title = `${h.todo && ctx.o.todo ? `${h.todo} ` : ''}${h.priority && ctx.o.pri ? `(#${h.priority}) ` : ''}${inline(h.title, ctx)}`;
      const tags = ctx.o.tags && h.tags.length ? `:${h.tags.join(':')}:` : '';
      const head = fill(title, w - (tags ? tags.length + 1 : 0));
      if (tags) head[0] = head[0].padEnd(w - tags.length) + tags;
      const plan = planningParts(el.lines[0]).length;
      const inner = [...(plan && ctx.o.p ? throughLines(ctx, 'planning', [planningText(el.lines[0])]) : []), ...renderElements(parseElements(plan ? el.lines.slice(1) : el.lines, ctx), ctx, w)];
      while (inner.at(-1) === '') inner.pop();
      const fn = ctx.o.v['org-ascii-format-inlinetask-function'];
      if (fn.fn) return textLines(ctx.lisp.text(fn, ...headArgs(h, ctx, true, inline(h.title, ctx)), contentsOf(inner), w, [{ sym: 'inlinetask' }], ctx.lisp.info()));
      const utf = ctx.cs.name === 'utf-8';
      const rule = (utf ? '━' : '_').repeat(w);
      const gap = (list) => { list[1] = spaces(w); return list; }; // the line under the first rule is as many spaces as the box is wide
      return gap(indentLines([rule, '', ...head, ...(inner.length ? [(utf ? '─' : '-').repeat(w), ...inner] : []), rule], width - w));
    }
    case 'clock': return !ctx.o.c ? null : [`CLOCK: ${el.stamp}${el.duration ? `  =>  ${el.duration}` : ''}`];
    case 'table': return renderTable(el, ctx);
    case 'block': return renderBlock(el, ctx, siblings, k, width);
    case 'fixed': return ctx.o[':'] && (el.keep || !el.aff.results) ? box(el.lines, ctx.cs) : null;
    case 'hr': return [ctx.cs.hr.repeat(width)];
    case 'latex-env': return ctx.o.tex ? el.lines : null;
    case 'keyword': return el.key === 'ascii' ? [el.value] : null;
    case 'drawer': return renderDrawer(el, ctx, width);
    default: return null;
  }
}

/** The lines of a run of elements, with the blank lines the text had between them. */
function renderElements(els, ctx, width) {
  const out = [];
  let whole = ''; // with filters: what they gave, one after the other
  let before = null;
  els.forEach((el, k) => {
    if (el.aff?.results && !el.keep) return;
    if (el.type === 'fndef') return;
    ctx.atStart = els === ctx.firstEls && !out.length;
    const h = renderElement(el, ctx, els, k, width);
    if (h === LEFT_OUT) return;
    if (h === null) { if (out.length && (((el.type === 'comment' || (el.type === 'block' && el.kind === 'comment')) && els[k - 1]?.type === 'paragraph') || (el.type === 'comment' && els[k - 1]?.type === 'fixed' && out[out.length - 1] !== ''))) out.push(''); if (out.length) for (let i = 0; i < el.postBlank; i++) out.push(''); return; }
    if (el.type === 'hr' && before && isBox(before) && before.type !== 'fixed' && before.postBlank === 0) out.push('');
    if (el.type === 'paragraph' && before?.type === 'paragraph' && ctx.o.v['org-ascii-paragraph-spacing'] !== 'auto') { while (out[out.length - 1] === '') out.pop(); for (let i = 0; i < ctx.o.v['org-ascii-paragraph-spacing']; i++) out.push(''); }
    const blank = el.postBlank + (el.type === 'fixed' ? 1 : 0);
    if (ctx.filters) { whole += throughText(ctx, el.type === 'drawer' && /^PROPERTIES$/i.test(el.name) ? 'property-drawer' : elementKind(el), ctx.centered ? centeredLines(h, width) : h, blank); out.length = 0; out.push(...linesOf(whole)); }
    else { out.push(...h); for (let i = 0; i < blank; i++) out.push(''); }
    before = el;
  });
  return out;
}

// ---- The document -------------------------------------------------------------------------------------------------------------

const join = (lines) => (lines.length ? `${lines.join('\n')}\n` : '');

/** The keywords that make the title block, in the order they appear: each may be given more than once. */
function titleKeywords(text) {
  const k = { title: [], subtitle: [], author: [], email: [], date: [], language: 'en', on: { title: true, author: true, email: false, date: true } };
  for (const line of text.split('\n')) {
    const m = KEYWORD.exec(line);
    if (!m) continue;
    const key = m[1].toUpperCase();
    const v = m[2].trim();
    if (['TITLE', 'SUBTITLE', 'AUTHOR', 'EMAIL', 'DATE'].includes(key)) k[key.toLowerCase()].push(v);
    else if (key === 'LANGUAGE') k.language = v;
    else if (key === 'OPTIONS') for (const w of v.split(/\s+/)) { const o = /^(title|author|email|date):(.*)$/.exec(w); if (o) k.on[o[1]] = o[2] !== 'nil'; }
  }
  return k;
}

/** @param {string} text @param {{ body?: boolean, subtree?: number | null, visible?: Set<number> | null, user?: string, email?: string, now?: Date, charset?: string, width?: number, linksToNotes?: boolean }} [opts] */
export const exportAscii = (text, opts = {}) => exportWith('ascii', text, opts, asciiDocument);
function asciiDocument(text, opts) {
  const { o, ctx, pre, roots, live } = loadDocument(text, { ...opts, backend: 'ascii' });
  ctx.lisp.document({ o, vars: o.v, render: (t) => inline(t, ctx).replace(/[\u0001\u0003]/g, ''), user: opts.user, email: opts.email, body: opts.body });
  const v = o.v;
  const cs = { name: CHARSETS[opts.charset] ? opts.charset : 'ascii', ...CHARSETS[CHARSETS[opts.charset] ? opts.charset : 'ascii'] };
  if (v['org-ascii-bullets'][cs.name]) cs.bullets = v['org-ascii-bullets'][cs.name];
  const full = opts.width ?? v['org-ascii-text-width'];
  const outer = v['org-ascii-global-margin'];
  const width = full - outer;
  const spacing = v['org-ascii-headline-spacing'];
  const marks = v['org-ascii-underline'][cs.name];
  if (marks) cs.rules = marks;
  ctx.linksInline = !(opts.linksToNotes ?? v['org-ascii-links-to-notes']); ctx.cs = cs; ctx.width = width; ctx.lang = o.keywords.LANGUAGE.trim() || 'en'; ctx.refs = []; ctx.fnList = []; ctx.fnNumbers = new Map(); ctx.defs = new Map(); ctx.named = new Map(); ctx.itemPad = undefined; ctx.inNote = false;
  const chunks = [pre, ...live.map((h) => h.lines)];
  const counts = { table: 0, listing: 0, figure: 0, special: 0, example: 0, equation: 0 };
  for (const lns of chunks) {
    for (const e of parseElements(lns, ctx)) {
      if (e.type === 'fndef') ctx.defs.set(e.label, e);
      const kind = e.type === 'table' ? 'table' : e.type === 'block' && e.kind === 'src' ? 'listing' : e.type === 'paragraph' && imageOnly(e.lines.join('\n')) ? 'figure' : e.type === 'latex-env' ? 'equation' : e.type === 'block' && e.kind === 'example' ? 'example' : e.type === 'block' && !/^(?:export|comment|quote|center|verse)$/.test(e.kind) ? 'special' : null;
      if (kind && (e.aff?.caption || (kind === 'equation' && e.aff?.name))) { const n = ++counts[kind]; if (e.aff.name) ctx.named.set(e.aff.name.toLowerCase(), { kind, n }); }
    }
  }
  for (const h of live) { const t = ctx.byTitle.get(h.title.trim().toLowerCase()); if (t) t.title = h.title; }

  const asDocument = opts.subtree !== undefined && opts.subtree !== null && roots.length === 1;
  const kidsOf = (h) => (h.archived ? [] : h.children.filter((c) => !c.dropped));
  const top = asDocument ? kidsOf(roots[0]) : roots.filter((h) => !h.dropped);
  // numbering is kept here so that a subtree exported as a document starts again at 1
  const numbers = new Map();
  const everyHead = (list) => list.flatMap((h) => [h, ...everyHead(kidsOf(h))]);
  const minLevel = Math.min(1e9, ...everyHead(top).map((h) => h.level));
  const counters = [];
  const walk = (list) => {
    for (const h of list) {
      const depth = h.level - minLevel + 1;
      const low = depth > o.H;
      const wanted = o.num === true || (typeof o.num === 'number' && depth <= o.num);
      const numbered = wanted && !h.unnumbered;
      let path = null;
      if (numbered) {
        counters.length = Math.min(counters.length, depth);
        while (counters.length < depth - 1) counters.push(0);
        counters[depth - 1] = (counters[depth - 1] ?? 0) + 1;
        path = [...counters];
      }
      numbers.set(h, { depth, low, number: numbered ? path.join('.') : null, index: path ? path[path.length - 1] : 0 });
      walk(kidsOf(h));
    }
  };
  walk(top);
  for (const [h, v] of numbers) {
    const m = ctx.byTitle.get(h.title.trim().toLowerCase());
    if (m) m.number = v.number ?? undefined;
    for (const [k, map] of [['CUSTOM_ID', ctx.byCustomId], ['ID', ctx.byId]]) if (h.props?.[k]) { const c = map.get(h.props[k]); if (c && !c.seen) { c.seen = true; c.number = v.number ?? undefined; c.title = h.title; } }
  }
  const holder = new Map();
  for (const h of numbers.keys()) for (const l of h.lines) for (const t of scanLine(l)) if (t.kind === 'target' || t.kind === 'radio') holder.set(t.name.toLowerCase(), numbers.get(h).number ?? undefined);
  for (const [name, t] of ctx.targets) t.number = holder.get(name);

  const titleLine = (h, toc = false) => {
    const todo = h.todo && o.todo ? `${through(ctx, 'plain-text', h.todo)} ` : '';
    const pri = h.priority && o.pri ? `(#${h.priority}) ` : '';
    return { head: `${todo}${pri}${inline(h.title, ctx).replace(/[\n\u0003]/g, ' ').trimEnd()}`, tags: o.tags && !(toc && o.notInToc) && h.tags.length ? `:${h.tags.join(':')}:` : '' };
  };
  const withTags = (line, tags, w) => (tags ? line + spaces(Math.max(1, w - swidth(line) - swidth(tags))) + tags : line);
  const sectionLines = (h, w) => {
    let body = h.lines;
    let k = 0;
    const planning = [];
    if (body[k] && /^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(body[k])) { planning.push(body[k]); k++; }
    ctx.cur = h;
    if (!o.prop && body[k] && /^[ \t]*:PROPERTIES:[ \t]*$/i.test(body[k])) { while (k < body.length && !/^[ \t]*:END:/i.test(body[k])) k++; k++; }
    body = body.slice(k);
    const out = [];
    if (o.p && planning.length) {
      out.push(...(ctx.filters ? throughLines(ctx, 'planning', [planningText(planning[0])]) : [planningText(planning[0])]));
    }
    const els = parseElements(body, ctx);
    ctx.firstEls = opens(body) ? els : null;
    out.push(...renderElements(els, ctx, w));
    return out;
  };

  // The body is written piece by piece; `gap` is the number of blank lines to leave before a piece.
  let out = '';
  let prev = null; // { kind: 'pre' | 'head' | 'text' | 'refs', h }
  const add = (lines, kind, h, gap) => {
    if (!lines.length) return;
    out += (prev ? '\n'.repeat(gap) : '') + join(lines);
    prev = { kind, h };
  };
  const refLines = (indent) => {
    const lines = [];
    const seen = new Set();
    for (const r of ctx.refs) {
      const key = `${r.desc}\u0000${r.text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (lines.length) lines.push('');
      lines.push(...fill(`[${r.desc}] ${r.text}`, width - indent));
    }
    ctx.refs = [];
    return indentLines(lines, indent);
  };
  /** The blank lines between a headline and its text; those after a planning line or a drawer do not count. */
  const leading = (h) => Math.max(0, h.lines.findIndex((l) => !isBlank(l)));
  const afterHead = (h) => (spacing === null ? (h ? leading(h) : 0) : spacing[0]);
  const afterText = spacing === null ? 0 : spacing[1];
  const putText = (lines, kind, h, gap) => {
    let own = trimBlank(lines);
    if (!own.length && lines.length && kind === 'pre') own = [''];
    add(own, kind, h, gap);
  };

  let rootText = [];
  const opens = (lines) => { const l = lines.find((x) => !isBlank(x)); return l !== undefined && !/^[ \t]*#(?:\+|[ \t]|$)/.test(l); }; // a keyword or a comment is the start of a section itself
  const preEls = parseElements(pre, ctx);
  if (opens(pre)) ctx.firstEls = preEls;
  if (asDocument) { ctx.refs = []; rootText = sectionLines(roots[0], width); } else { ctx.refs = []; rootText = renderElements(preEls, ctx, width); }
  const rootRefs = ctx.refs;
  putText(rootText, 'pre', null, 0);
  add(refLines(0), 'refs', null, 2);

  const emit = (h, parent) => {
    const at = numbers.get(h);
    ctx.refs = [];
    const { head, tags } = titleLine(h);
    const num = at.number ? `${at.number} ` : '';
    const ind = at.low ? 2 * (at.depth - o.H - 1) : 0;
    const bodyInd = ind + (at.low ? 2 : v['org-ascii-inner-margin']);
    const lines = [];
    if (at.low) {
      const bullet = cs.bullets[(at.depth - o.H - 1) % cs.bullets.length];
      lines.push(spaces(ind) + withTags(`${bullet} ${num}${head}`, tags, width - ind));
    } else {
      const line = `${num}${head}`;
      lines.push(withTags(line, tags, width));
      if (cs.rules[at.depth - 1]) lines.push(cs.rules[at.depth - 1].repeat(swidth(line)));
    }
    const gap = !prev ? 0 : (prev.kind === 'head' || (prev.kind === 'refs' && prev.h)) && parent === prev.h ? afterHead(null) : afterText;
    const titleRefs = ctx.refs; ctx.refs = [];
    const body = h.archived ? [] : sectionLines(h, width - bodyInd);
    ctx.refs = [...titleRefs, ...ctx.refs];
    add(lines, 'head', h, gap);
    putText(indentLines(body, bodyInd), 'text', h, afterHead(h));
    add(refLines(at.low ? bodyInd : 0), 'refs', h, prev.kind === 'text' ? 2 : 1);
    for (const c of kidsOf(h)) emit(c, h);
  };
  /** The same with filters: each heading and each section is a text of its own, with the blank lines after it, so that its filter gets it whole. */
  const blanks = (n) => '\n'.repeat(Math.max(0, n));
  const sectionWith = (lines, indent, refs) => {
    const own = trimBlank(lines);
    if (!own.length && !refs.length) return '';
    return ended(filtered(ctx, 'section', `${own.length ? join(own) : ''}${refs.length ? `${own.length ? blanks(2) : ''}${join(refs)}` : ''}${blanks(afterText)}`));
  };
  const headlineWith = (h) => {
    const at = numbers.get(h);
    ctx.refs = [];
    const { head, tags } = titleLine(h);
    const num = at.number ? `${at.number} ` : '';
    const ind = at.low ? 2 * (at.depth - o.H - 1) : 0;
    const bodyInd = ind + (at.low ? 2 : v['org-ascii-inner-margin']);
    const line = at.low ? `${cs.bullets[(at.depth - o.H - 1) % cs.bullets.length]} ${num}${head}` : `${num}${head}`;
    const lines = [spaces(ind) + withTags(line, tags, width - ind), ...(!at.low && cs.rules[at.depth - 1] ? [cs.rules[at.depth - 1].repeat(swidth(line))] : [])];
    const titleRefs = ctx.refs; ctx.refs = [];
    const body = h.archived ? [] : sectionLines(h, width - bodyInd);
    ctx.refs = [...titleRefs, ...ctx.refs];
    const inside = sectionWith(indentLines(body, bodyInd), bodyInd, refLines(at.low ? bodyInd : 0)) + kidsOf(h).map(headlineWith).join('');
    return ended(filtered(ctx, 'headline', `${join(lines)}${inside === '' ? blanks(afterText) : blanks(afterHead(h)) + inside}`));
  };
  if (ctx.filters) { ctx.refs = rootRefs; out = `${sectionWith(rootText, 0, refLines(0))}${top.map(headlineWith).join('')}`.replace(/\n+$/, '\n'); } else for (const h of top) emit(h, null);
  let result = out;

  // footnotes, in the order they were referenced
  if (ctx.fnList.length) {
    const entries = [];
    for (let i = 0; i < ctx.fnList.length; i++) {
      const f = ctx.fnList[i];
      let lines;
      if (f.inline !== null) lines = fill(`[${f.n}] ${f.text ?? ''}`, width);
      else {
        ctx.inNote = true;
        const els = parseElements(f.def.lines, ctx);
        const first = els[0]?.type === 'paragraph' ? els.shift() : null;
        lines = first ? fill(`[${f.n}] ${inline(first.lines.map((l) => l.trim()).join('\n'), ctx)}`, width, v['org-ascii-indented-line-width']).map((l, n) => (n ? spaces(v['org-ascii-indented-line-width']) + l : l)) : [`[${f.n}]`];
        if (first && (els.length || first.postBlank)) for (let k = 0; k < first.postBlank; k++) lines.push('');
        lines.push(...trimBlank(renderElements(els, ctx, width)));
        ctx.inNote = false;
      }
      entries.push(ctx.filters ? filtered(ctx, 'paragraph', `${trimBlank(lines).join('\n')}\n`).replace(/\n$/, '') : trimBlank(lines).join('\n'));
    }
    const noteRefs = refLines(0);
    if (noteRefs.length) result += `${result ? '\n\n' : ''}${join(noteRefs)}`;
    const fnTitle = tr(ctx, 'Footnotes');
    result += `${result ? '\n\n\n' : ''}${fnTitle}\n${cs.toc.repeat(swidth(fnTitle))}\n\n${entries.join('\n\n')}\n`;
  }
  const margin = (t) => (outer ? t.split('\n').map((l) => (l === '' ? l : spaces(outer) + l)).join('\n') : t);
  result = through(ctx, 'body', result);
  if (opts.body) return margin(result);

  // the title block, the table of contents and the creator line
  const kw = titleKeywords(optionLine(v) + text);
  if (!/^[ \t]*#\+LANGUAGE:/im.test(text)) kw.language = v['org-export-default-language'];
  const center = (s) => spaces(Math.floor((full - swidth(s)) / 2)) + s;
  const quiet = (fn) => { const refs = ctx.refs; const n = ctx.fnList.length; const nums = new Map(ctx.fnNumbers); const r = fn(); ctx.refs = refs; ctx.fnList.length = n; ctx.fnNumbers = nums; return r; };
  const sub = asDocument ? (roots[0].props?.EXPORT_TITLE ?? roots[0].title) : null;
  const titleText = kw.on.title ? (sub ?? kw.title.join(' ')) : '';
  const authorOn = kw.on.author && o.author !== false;
  const authorLines = [];
  if (authorOn) authorLines.push(asDocument && roots[0].props?.EXPORT_AUTHOR ? roots[0].props.EXPORT_AUTHOR : kw.author.length ? kw.author.join(' ') : (opts.user ?? ''));
  if (kw.on.email) authorLines.push(kw.email.length ? kw.email.join(' ') : (opts.email ?? ''));
  const authors = authorLines.filter((l) => l !== '');
  let head = '';
  if (titleText) {
    const titleWidth = 2 * Math.floor(width / 3);
    let rawTitle = '';
    const titleLines = quiet(() => { ctx.inNote = true; rawTitle = inline(titleText, ctx); ctx.inNote = false; return fill(rawTitle, titleWidth); }).map((l) => l.toUpperCase());
    const subtitle = kw.subtitle.length ? [kw.subtitle.join(' ')] : [];
    const w = Math.max(0, Math.min(swidth(rawTitle.replace(/\n/g, ' ')), titleWidth), ...subtitle.map(swidth), ...authors.map(swidth)) + 2;
    const rule = center(cs.title.repeat(w));
    const utf = cs.name === 'utf-8';
    head = `${rule}\n${utf ? '' : '\n'}${[...titleLines, ...subtitle].map(center).join('\n')}\n${authors.length ? `\n${authors.map(center).join('\n')}\n` : ''}${rule}\n`;
    const date = kw.on.date && kw.date.length ? kw.date.join(' ') : '';
    if (date) head += `\n\n${center(date)}\n`;
    head += '\n\n';
  } else if (authors.length) {
    // without a title the date sits at the right of the first author line
    const date = kw.on.date && kw.date.length ? kw.date.join(' ') : '';
    const lines = [...authors];
    if (date) lines[0] += spaces(Math.max(1, width - swidth(lines[0]) - swidth(date))) + date;
    head = `${lines.join('\n')}\n\n\n`;
  }
  let tocPart = '';
  const tocDepth = o.toc === false ? 0 : o.toc === true ? o.H : Math.min(o.toc, o.H);
  if (o.toc !== false) {
    const entries = [];
    const collect = (list) => {
      for (const h of list) {
        const v = numbers.get(h);
        if (v.depth > tocDepth || v.low || h.notoc) continue;
        const { head: t, tags } = quiet(() => titleLine(h, true));
        const prefix = `${v.depth > 1 ? `${'.'.repeat(3 * (v.depth - 1) - 1)} ` : ''}${v.number ? `${v.index}. ` : ''}`;
        entries.push(withTags(prefix + t, tags, width));
        collect(kidsOf(h));
      }
    };
    collect(top);
    const tocTitle = tr(ctx, 'Table of Contents');
    tocPart = `${tocTitle}\n${cs.toc.repeat(swidth(tocTitle))}\n\n${entries.length ? `${entries.join('\n')}\n` : ''}\n\n`;
    if (!entries.length) tocPart += '\n';
  }
  let doc = head + tocPart + result;
  if (o.creator) doc = `${doc.replace(/\n*$/, '\n')}\n\n\n${tabbed(width - swidth(o.creatorText ?? 'Serita'))}${o.creatorText ?? 'Serita'}`;
  return margin(doc);
}

function imageOnly(text) {
  const only = scanLine(text.trim()).filter((o) => o.kind === 'bracket');
  if (only.length !== 1 || only[0].start !== 0 || only[0].end !== text.trim().length) return false;
  const l = only[0];
  return l.desc === undefined && isImageUrl(l.path);
}
