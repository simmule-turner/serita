// LaTeX export (C-c C-e l). Written from the observed output of Emacs 30.1 / Org 9.7.11 (conformance v0.1.96); no Emacs or Org source was read.
// exportLatex(text, options) returns the LaTeX for one buffer; `body: true` leaves out the document preamble and \end{document}.

import { ENTITIES } from './entities.js';
import { readForms } from './lisp-read.js';
import { scanLine } from './links.js';
import { literalOverPlain, scanEmphasis } from './emphasis.js';
import { dropSpecialColumn, expandAbbrev, drawerShown, exportedProperties, codeLines, coderefText, ExportError, KEYWORD, NUMBER, TS_RE, attrsOf, expandMacros, isBlank, isImageUrl, brokenLink, expandDocument, loadDocument, unescapeCode, parseElements, refOf, resolveAttachments } from './export-common.js';

export { ExportError };

const ESC = { '&': '\\&', '%': '\\%', $: '\\$', '#': '\\#', _: '\\_', '{': '\\{', '}': '\\}', '~': '\\textasciitilde{}', '^': '\\^{}', '\\': '$\\backslash$' };
const esc = (s) => s.replace(/[&%$#_{}~^\\]/g, (c) => ESC[c]);

/** Code words in the print layout may break after - / . and _ so that long identifiers stay inside the margins. */
const tt = (s, ctx) => {
  const e = esc(s).replace(/\\\^\{\}/g, '\\textasciicircum{}').replace(/\$\\backslash\$/g, '\\textbackslash{}'); // in code a backslash is \textbackslash
  return `\\texttt{${ctx.print ? e.replace(/(\\_|[-/.;,:=])/g, '$1\\allowbreak{}') : e}}`;
};
/** Verbatim text; the print layout wraps lines that are longer than the page (fvextra's Verbatim). */
const verbatim = (body, ctx) => (ctx.print ? `\\begin{Verbatim}\n${body}\n\\end{Verbatim}` : `\\begin{verbatim}\n${body}\n\\end{verbatim}`);

// The sectioning commands of each class; a class that is not listed has none, so every headline becomes a list item.
const CLASSES = {
  article: ['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph'],
  report: ['part', 'chapter', 'section', 'subsection', 'subsubsection'],
  book: ['part', 'chapter', 'section', 'subsection', 'subsubsection'],
};

// ---- Objects ------------------------------------------------------------------------------------------------------------------

const ENV_INLINE = /^\\begin\{([A-Za-z*]+)\}[\s\S]*?\\end\{\1\}/;

/** A run of text without links or emphasis inside. */
function plain(s, ctx) {
  const o = ctx.o;
  let out = '';
  let text = '';
  let i = 0;
  const flush = () => { if (text) { out += esc(text); text = ''; } };
  const skipSpaces = () => { while (s[i] === ' ') i++; };
  while (i < s.length) {
    const rest = s.slice(i);
    const c = s[i];
    let m;
    if (c === '\\') {
      if ((m = /^\\\((?:[^\\]|\\(?!\)))*\\\)/.exec(rest) ?? /^\\\[(?:[^\\]|\\(?!\]))*\\\]/.exec(rest))) { flush(); i += m[0].length; if (o.texVerbatim) out += esc(m[0]); else if (o.tex) out += m[0]; else skipSpaces(); continue; }
      if ((m = ENV_INLINE.exec(rest))) { flush(); i += m[0].length; if (o.tex) out += m[0].replace(/&/g, '\\&'); else skipSpaces(); continue; }
      if (/^\\\\[ \t]*(?:\n|$)/.test(rest)) { flush(); i += 2; while (s[i] === ' ' || s[i] === '\t') i++; if (!(o.nl && s[i] === '\n')) out += '\\\\'; continue; } // with preserved breaks the line end gives the break
      if (o.e !== false && (m = /^\\(_ +)/.exec(rest)) && ENTITIES[m[1]]) { flush(); out += ENTITIES[m[1]].latex; i += m[0].length; continue; }
      if (o.e !== false && (m = /^\\([a-zA-Z]+[0-9]*)(\{\})?/.exec(rest)) && (m[2] || !/^[a-zA-Z]/.test(s[i + m[0].length] ?? ''))) {
        const e = ENTITIES[m[1]];
        flush(); i += m[0].length;
        if (e) out += e.math ? `\\(${e.latex}\\)` : e.latex;
        else if (o.tex) out += m[0];
        else skipSpaces();
        continue;
      }
      if (rest[1] === '-' && o['-']) { flush(); out += '\\-'; i += 2; continue; }
    }
    if (c === '$' && (m = /^\$\$([^$]+?)\$\$/.exec(rest))) { flush(); i += m[0].length; if (o.texVerbatim) out += esc(m[0]); else if (o.tex) out += m[0]; else skipSpaces(); continue; }
    if (c === '$' && (m = /^\$(?=[^\s$.,;:?!'"-])([^$\n]*?[^\s.,\\$]|[^\s$.,;:?!'"-])\$(?=[\s.,;:?!'")-]|$)/.exec(rest)) && (i === 0 || s[i - 1] !== '$')) {
      flush(); i += m[0].length;
      if (o.texVerbatim) out += esc(m[0]); else if (o.tex) out += `\\(${m[1]}\\)`; else skipSpaces();
      continue;
    }
    if (c === '<' && (m = /^<%%\(.*?\)>/.exec(rest))) { // a diary expression is a timestamp too
      flush(); out += `\\textit{${esc(m[0])}${/^[ ]*/.exec(rest.slice(m[0].length))[0]}}`; i += m[0].length; continue;
    }
    if ((c === '<' || c === '[') && (m = TS_RE.exec(rest)) && m.index === 0) {
      let tail = rest.slice(m[0].length);
      const r = /^--(<|\[)(\d{4}-[^>\]]*)(>|\])/.exec(tail);
      const range = r && r[1] === m[1] ? r[0] : null;
      if (range) tail = tail.slice(range.length);
      const sp = /^[ ]*/.exec(tail)[0];
      const shown = (m[0] + (range ?? '')).replace(/^\[/, '{[}');
      flush(); out += `\\textit{${shown}${sp}}`;
      i += m[0].length + (range ? range.length : 0);
      continue;
    }
    if ((c === '_' || c === '^') && i > 0 && !/\s/.test(s[i - 1]) && o['^']) {
      m = /^[_^]\{([^{}]*)\}/.exec(rest);
      if (!m && o['^'] === true) m = /^[_^](\*|[+-]?[\p{L}\p{N}]+(?:[.,][\p{L}\p{N}]+)*)/u.exec(rest);
      if (m) { flush(); out += `\\text${c === '_' ? 'subscript' : 'superscript'}{${plain(m[1], ctx)}}`; i += m[0].length; continue; }
    }
    if (o['-'] && rest.startsWith('...')) { flush(); out += '\\ldots{}'; i += 3; continue; }
    if (c === 's' && (m = /^src_([^\s[{]+)(?:\[([^\]]*)\])?\{([^}\n]*)\}/.exec(rest)) && (i === 0 || !/[A-Za-z0-9]/.test(s[i - 1]))) {
      flush(); i += m[0].length;
      const keep = /:exports\s+(?:code|both)/.test(m[2] ?? '');
      if (keep) out += tt(m[3], ctx); else skipSpaces();
      continue;
    }
    if (c === '[' && /(^|\n)[ \t]*$/.test(s.slice(0, i)) && !/^\[(?:\d*\/\d*|\d*%)\]/.test(rest)) { flush(); out += '{[}'; i++; continue; }
    if (c === '[' && o.stat === false && (m = /^\[(?:\d*\/\d*|\d*%)\]/.exec(rest))) { flush(); i += m[0].length; skipSpaces(); continue; }
    if (o["'"] && c === '"') {
      const prev = i > 0 ? s[i - 1] : '';
      const next = s[i + 1] ?? '';
      if ((prev === '' || /[\s(\[{\-\u2014]/.test(prev)) && next !== '' && !/\s/.test(next)) { flush(); ctx.dq = (ctx.dq ?? 0) + 1; out += '``'; i++; continue; }
      if (prev !== '' && !/[\s(\[{]/.test(prev) && (ctx.dq ?? 0) > 0) { flush(); ctx.dq--; out += "''"; i++; continue; }
    }
    if (c === '\n' && o.nl) { flush(); out += '\\\\\n'; i++; continue; }
    text += c; i++;
  }
  flush();
  return out;
}

const imageArgs = (attr) => {
  const a = attrsOf(attr);
  return `[${a.width ? `width=${a.width}` : 'width=.9\\linewidth'}]`;
};

const capCmd = (el, ctx, label = '') => `\\caption${el.aff.shortCaption !== undefined ? `[${inline(el.aff.shortCaption, ctx)}]` : ''}{${label}${inline(el.aff.caption, ctx)}}`;

function inlineImage(path, attr, cap = '') {
  // an SVG goes in with \includesvg, which takes the name without its extension
  const svg = /\.svg$/i.test(path);
  return `\\begin{center}\n\\${svg ? 'includesvg' : 'includegraphics'}${imageArgs(attr)}{${svg ? path.replace(/\.svg$/i, '') : path}}${cap ? `\n${cap}` : ''}\n\\end{center}`;
}

function linkLatex(l, ctx) {
  const type = l.type;
  const wasDesc = ctx.inDesc; ctx.inDesc = (l.desc ?? '').includes('[[');
  const desc = l.desc !== undefined ? inline(l.desc, ctx) : null;
  ctx.inDesc = wasDesc;
  const path = l.path ?? '';
  if (type === 'http' || type === 'https' || type === 'ftp') {
    const url = `${type}:${path}`.replace(/([#%&_{}$~^\\])/g, '\\$1');
    if (desc === null && isImageUrl(path) && type !== 'http') throw new ExportError(`The remote resource "${type}:${path}" is considered unsafe, and will not be downloaded`);
    return desc === null ? `\\url{${url}}` : `\\href{${url}}{${desc}}`;
  }
  if (type === 'mailto') return desc === null ? `\\url{mailto:${path}}` : `\\href{mailto:${path}}{${desc}}`;
  if (type === 'doi') return desc === null ? `\\url{https://doi.org/${path}}` : `\\href{https://doi.org/${path}}{${desc}}`;
  if (type !== 'id' && type !== 'custom-id' && type !== 'fuzzy' && type !== 'file') {
    const url = `${type}:${path}`.replace(/([#%&])/g, '\\$1');
    return desc === null ? `\\url{${url}}` : `\\href{${url}}{${desc}}`;
  }
  if (type === 'file') {
    let file = path.replace(/^file:/, '');
    if (file.startsWith('//')) file = `file:${file}`; else if (file.startsWith('/')) file = `file://${file}`;
    if (desc === null && isImageUrl(file)) return inlineImage(path.replace(/^file:/, ''), ctx.attr, ctx.capCmd);
    return desc === null ? `\\url{${file}}` : `\\href{${file}}{${desc}}`;
  }
  if (type === 'fuzzy' && /^\(.+\)$/.test(path)) { const ref = coderefText(ctx, path); return ref ? (desc ?? ref.text) : brokenLink(ctx, path, (t) => `{[}${esc(t.slice(1))}`); }
  let label;
  if (type === 'custom-id') { const t = ctx.byCustomId.get(path); label = t && `sec:${t.ref}`; }
  else if (type === 'id') { const t = ctx.byId.get(path); label = t && `sec:${t.ref}`; }
  else if (type === 'fuzzy') {
    if (path.startsWith('*')) { const t = ctx.byTitle.get(path.slice(1).trim().toLowerCase()); label = t && `sec:${t.ref}`; }
    else {
      const key = path.trim().toLowerCase();
      const named = ctx.named.get(key);
      const t = ctx.targets.get(key) ?? ctx.byTitle.get(path.trim().toLowerCase());
      if (named) label = `${named}${named ? ':' : ''}${refOf(`name:${path}`)}`.replace(/^:/, '');
      else if (t) label = t.ref ? `sec:${t.ref}` : t.id;
    }
  }
  if (!label && type === 'id' && ctx.byIdFold.has(path.toLowerCase()) && ctx.o.inputFile) return desc === null ? `\\url{${ctx.o.inputFile}}` : `\\href{${ctx.o.inputFile}}{${desc}}`;
  if (!label) return brokenLink(ctx, path, (t) => `{[}${esc(t.slice(1))}`);
  return desc === null ? `\\ref{${label}}` : `\\hyperref[${label}]{${desc}}`;
}

/** The LaTeX for a run of text with objects: links, emphasis, footnotes, targets and plain text. */
function inline(str, ctx) {
  const s = expandMacros(str, ctx.o, ctx.cur);
  const found0 = scanLine(s, ctx.radios).filter((o) => ['bracket', 'angle', 'plain', 'radio', 'target', 'radio-link', 'footnote'].includes(o.kind) && !(ctx.inDesc && ['bracket', 'angle', 'plain'].includes(o.kind))).map((o) => expandAbbrev(o, ctx.o));
  const skip0 = found0.map((o) => (o.kind === 'bracket' ? [o.start, o.desc !== undefined ? o.end - o.desc.length - 2 : o.end] : [o.start, o.end]));
  const { found, emph: emph0 } = literalOverPlain(s, found0, skip0, scanEmphasis(s, skip0));
  const emph = ctx.o['*'] === false ? emph0.filter((e) => e.kind === 'verbatim' || e.kind === 'code') : emph0;
  const skip = skip0;
  const items = [...found.map((o) => ({ ...o, obj: true })), ...emph].sort((a, b) => a.start - b.start || b.end - a.end);
  let out = '';
  let pos = 0;
  for (const it of items) {
    if (it.start < pos) continue;
    if (it.start > pos) out += plain(s.slice(pos, it.start), ctx);
    const before = out.length;
    if (it.obj) {
      if (it.kind === 'bracket') out += linkLatex(it, ctx);
      else if (it.kind === 'angle' || it.kind === 'plain') out += linkLatex({ type: it.type, path: it.path }, ctx);
      else if (it.kind === 'target') out += `\\label{${ctx.targets.get(it.name.toLowerCase())?.id ?? refOf(`t:${it.name}`)}}`;
      else if (it.kind === 'radio') out += `\\label{${ctx.targets.get(it.name.toLowerCase())?.id ?? refOf(`t:${it.name}`)}}${plain(it.name, ctx)}`;
      else if (it.kind === 'radio-link') out += `\\hyperref[${ctx.targets.get(it.name.toLowerCase())?.id ?? refOf(`t:${it.name}`)}]{${plain(s.slice(it.start, it.end), ctx)}}`;
      else if (it.kind === 'footnote') {
        if (!ctx.o.f || ctx.inShort) { pos = it.end; continue; }
        out += footnote(it, ctx);
      }
    } else {
      const body = s.slice(it.inner[0], it.inner[1]);
      if (it.kind === 'verbatim' || it.kind === 'code') out += tt(body, ctx);
      else {
        const inner = inline(body, ctx);
        out += it.kind === 'bold' ? `\\textbf{${inner}}` : it.kind === 'italic' ? `\\emph{${inner}}` : it.kind === 'underline' ? `\\uline{${inner}}` : `\\sout{${inner}}`;
      }
    }
    pos = it.end;
    if (it.obj && out.length === before) pos += /^[ \t]*/.exec(s.slice(pos))[0].length; // a removed link takes its trailing spaces with it
  }
  if (pos < s.length) out += plain(s.slice(pos), ctx);
  return out;
}

function footnote(it, ctx) {
  const label = it.label;
  if (it.inline) return `\\footnote{${inline(it.def, ctx)}}`;
  if (label === undefined || label === null || label === '') return `\\footnote{${inline(it.def ?? '', ctx)}}`;
  const def = ctx.defs.get(label);
  const id = refOf(`fn:${label}`);
  if (ctx.fnShown.has(label)) return `\\textsuperscript{\\ref{${id}}}`;
  ctx.fnShown.add(label);
  const body = def ? def.paras.map((p) => (ctx.o.nl ? inline(`${p}\n`, ctx).replace(/\n$/, '') : inline(p, ctx))).join('\n') : '';
  return `\\footnote{${body}${(ctx.fnCount.get(label) ?? 0) > 1 ? `\\label{${id}}` : ''}}`;
}

// ---- Elements -----------------------------------------------------------------------------------------------------------------

const ALIGN = { left: 'l', right: 'r', center: 'c' };

/** The print layout's table: a longtable whose columns share the line in proportion to their text, wrap their cells and repeat the header on each page. */
function printTable(el, ctx, { spec, n, body, cells, data, isCookie }) {
  const longest = Array.from({ length: n }, (_, j) => Math.max(...data.filter((r) => !isCookie(r)).map((r) => (r[j] ?? '').length), 0));
  const weight = longest.map((w) => Math.min(Math.max(w, 4), 48));
  const sum = weight.reduce((x, y) => x + y, 0) || 1;
  const cols = weight.map((w, j) => {
    const frac = (w / sum).toFixed(4);
    const align = spec[j] === 'r' ? '\\raggedleft' : spec[j] === 'c' ? '\\centering' : '\\raggedright';
    return `>{${align}\\arraybackslash}p{\\dimexpr ${frac}\\linewidth-2\\tabcolsep\\relax}`;
  }).join('');
  const row = (r) => (r === 'hline' ? '\\hline' : `${cells(r)}\\\\`);
  const rule = body.indexOf('hline');
  const cap = el.aff.caption ? `\\caption{${el.aff.name ? `\\label{tab:${refOf(`name:${el.aff.name}`)}}` : ''}${inline(el.aff.caption, ctx)}}\\\\\n` : '';
  if (rule > 0) {
    const head = body.slice(0, rule).map(row).join('\n');
    return `\\begin{longtable}{${cols}}\n${cap}${head}\n\\hline\n\\endfirsthead\n${head}\n\\hline\n\\endhead\n${body.slice(rule + 1).map(row).join('\n')}\n\\end{longtable}`;
  }
  return `\\begin{longtable}{${cols}}\n${cap}${body.map(row).join('\n')}\n\\end{longtable}`;
}

function renderTable(el, ctx) {
  if (!ctx.o['|']) return null;
  const a = attrsOf(el.aff.attr_latex);
  const rows = dropSpecialColumn(el.rows.map((r) => (/^\|-/.test(r) ? 'hline' : r.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()))), 'hline');
  const COOKIE = /^<([lrc])?(\d+)?>$/;
  const isCookie = (r) => r !== 'hline' && r.some((c) => c !== '') && r.every((c) => c === '' || COOKIE.test(c));
  const data = rows.filter((r) => r !== 'hline');
  const cookies = data.filter(isCookie);
  const body = rows.filter((r) => r === 'hline' || !isCookie(r));
  const n = (data.find((r) => !isCookie(r)) ?? []).length; // the width of the first row; a longer row is not given a column of its own
  let spec = '';
  for (let j = 0; j < n; j++) {
    let letter = null;
    for (const c of cookies) { const k = COOKIE.exec(c[j] ?? ''); if (k?.[1] && !letter) letter = k[1]; }
    let fields = 0; let numbers = 0;
    for (const r of data) { if (isCookie(r)) continue; fields++; if (NUMBER.test(r[j] ?? '')) numbers++; }
    spec += letter ?? (fields > 0 && numbers / fields >= 0.5 ? 'r' : 'l');
  }
  if (a.align) spec = a.align;
  const cells = (r) => Array.from({ length: r.length }, (_, j) => (r[j] === undefined || r[j] === '' ? '' : inline(r[j], ctx))).join(' & ');
  const env = a.environment ?? 'tabular';
  if (a.mode === 'math' || a.mode === 'inline-math') {
    const inner = body.filter((r) => r !== 'hline').map((r) => ` ${cells(r)} \\\\`).join('\n');
    return `\\[\n\\begin{${env}}\n${inner}\n\\end{${env}}\n\\]`;
  }
  let table;
  if (ctx.print && !a.align && !a.environment && !a.mode) return printTable(el, ctx, { spec, n, body, cells, data, isCookie });
  if (env === 'longtable') {
    const firstRule = body.indexOf('hline');
    if (firstRule > 0) {
      const head = body.slice(0, firstRule).map((r) => `${cells(r)}\\\\`);
      const headAgain = body.slice(0, firstRule).map((r) => `${cells(r)} \\\\\n`);
      const rest = body.slice(firstRule + 1).map((r) => (r === 'hline' ? '\\hline' : `${cells(r)}\\\\`));
      table = `\\begin{longtable}{${spec}}\n${head.join('\n')}\n\\hline\n\\endfirsthead\n\\multicolumn{${n}}{l}{Continued from previous page} \\\\\n\\hline\n\n${headAgain.join('\n')}\n\\hline\n\\endhead\n\\hline\\multicolumn{${n}}{r}{Continued on next page} \\\\\n\\endfoot\n\\endlastfoot\n\\hline\n${rest.join('\n')}\n\\end{longtable}`;
    } else table = `\\begin{longtable}{${spec}}\n${body.map((r) => (r === 'hline' ? '\\hline' : `${cells(r)}\\\\`)).join('\n')}\n\\end{longtable}`;
    return table;
  }
  const bt = a.booktabs === 't';
  let trows = body.map((r) => (r === 'hline' ? '\\hline' : `${cells(r)}\\\\`));
  if (bt) {
    // booktabs: the first rule becomes \toprule, a middle one \midrule, the last \bottomrule
    const idx = body.map((r, i) => (r === 'hline' ? i : -1)).filter((i) => i >= 0);
    const lead = body[0] === 'hline';
    trows = body.map((r, i) => (r !== 'hline' ? `${cells(r)}\\\\` : i === idx[0] && lead ? '\\toprule' : i === idx[idx.length - 1] && i === body.length - 1 ? '\\bottomrule' : '\\midrule'));
    if (!lead) trows.unshift('\\toprule');
    if (body[body.length - 1] !== 'hline') trows.push('\\bottomrule');
  }
  table = `${a.font ? `${a.font}\n` : ''}\\begin{${env}}{${spec}}\n${trows.join('\n')}\n\\end{${env}}`;
  if (el.aff.caption) {
    const label = el.aff.name ? `\\label{tab:${refOf(`name:${el.aff.name}`)}}` : '';
    return `\\begin{table}${a.placement ?? '[htbp]'}\n${capCmd(el, ctx, label)}\n\\centering\n${table}\n\\end{table}`;
  }
  if (el.aff.name) return `\\begin{table}${a.placement ?? '[htbp]'}\n\\label{tab:${refOf(`name:${el.aff.name}`)}}\n\\centering\n${table}\n\\end{table}`;
  return a.center === 'nil' ? table : `\\begin{center}\n${table}\n\\end{center}`;
}

function renderItems(el, ctx, depth) {
  const first = el.items[0];
  const a = attrsOf(el.aff.attr_latex);
  const desc = !el.ordered && /^.+ ::(?: |$)/.test(first.text);
  const env = a.environment ?? (el.ordered ? 'enumerate' : desc ? 'description' : 'itemize');
  const counter = ['enumi', 'enumii', 'enumiii', 'enumiv'][Math.min(depth, 3)];
  let out = `\\begin{${env}}\n`;
  for (const it of el.items) {
    let text = it.text;
    let m;
    let set = '';
    let box = null;
    if ((m = /^\[@(\d+)\][ \t]*/.exec(text))) { set = `\\setcounter{${counter}}{${Number(m[1]) - 1}}\n`; text = text.slice(m[0].length); }
    if ((m = /^\[([ X-])\][ \t]*/.exec(text))) { box = m[1] === 'X' ? '$\\boxtimes$' : m[1] === '-' ? '$\\boxminus$' : '$\\square$'; text = text.slice(m[0].length); }
    let term = null;
    if (!el.ordered && (m = /^(.*?)[ \t]+::(?:[ \t]+(.*))?$/.exec(text))) { term = inline(m[1], ctx); text = m[2] ?? ''; }
    const rest = it.lines.map((l) => l.slice(Math.min(l.match(/^[ \t]*/)[0].length, el.base + it.width)));
    const els = parseElements([text, ...rest], ctx);
    let inner = '';
    els.forEach((e, k) => {
      const h = renderElement(e, ctx, els, k, depth + 1, true);
      if (h === null) return;
      inner += (inner && !inner.endsWith('\n') ? '\n' : '') + h + '\n' + '\n'.repeat(e.postBlank);
    });
    inner = inner.replace(/\n+$/, '');
    const tag = term !== null ? `[{${box ? `${box} ` : ''}${term}}]` : box ? `[{${box}}]` : '';
    out += `${set}\\item${tag}${inner === '' ? '' : ` ${inner}`}\n${'\n'.repeat(it.post ?? 0)}`;
  }
  return `${out}\\end{${env}}`;
}

function srcCode(lines, args, ctx, kind = 'src') {
  const code = codeLines(lines, args, ctx.codeState, kind);
  const width = Math.max(0, ...code.map((l) => (l.no === null ? 0 : String(l.no).length)));
  return code.map((l) => (l.no !== null ? `${String(l.no).padStart(width)}  ${l.padded ?? l.text}` : (l.padded ?? l.text))).join('\n');
}

function verse(lines, ctx) {
  const out = [];
  lines.forEach((l, k) => {
    if (isBlank(l)) { out.push(''); return; }
    const lead = /^[ ]*/.exec(l)[0].length;
    const body = (lead ? `\\hspace*{${lead}\\fontdimen2\\font}` : '') + inline(l.slice(lead), ctx);
    const next = lines[k + 1];
    out.push(next !== undefined && isBlank(next) ? body : `${body}\\\\`);
  });
  return out.join('\n');
}

function renderBlock(el, ctx, siblings, k, depth) {
  const { kind, args } = el;
  const body = /^(src|example|export)$/.test(el.kind) ? el.lines.map(unescapeCode) : el.lines;
  const a = attrsOf(el.aff.attr_latex);
  const sub = () => renderElements(parseElements(body, ctx), ctx, depth).replace(/\n+$/, '');
  if (kind === 'src') {
    const exp = /:exports\s+(\S+)/.exec(args)?.[1] ?? 'code';
    const resultsEl = siblings[k + 1]?.aff?.results ? siblings[k + 1] : null;
    if (resultsEl && (exp === 'both' || exp === 'results')) resultsEl.keep = true;
    if (exp !== 'code' && exp !== 'both') return null;
    const cap = el.aff.caption ? `\n\\captionof{figure}{${el.aff.name ? `\\label{lst:${refOf(`name:${el.aff.name}`)}}` : ''}${inline(el.aff.caption, ctx)}}` : '';
    if (body.every(isBlank)) return null;
    const named = el.aff.name && !el.aff.caption ? `\\phantomsection\n\\label{${refOf(`name:${el.aff.name}`)}}\n` : '';
    return `${named}${verbatim(srcCode(body, args, ctx), ctx)}${cap}`;
  }
  if (kind === 'example') return body.length === 0 ? null : `${el.aff.name ? `\\phantomsection\n\\label{${refOf(`name:${el.aff.name}`)}}\n` : ''}${verbatim(srcCode(body, args, ctx, 'example'), ctx)}`;
  if (kind === 'verse') return `\\begin{verse}\n${verse(body, ctx)}\n\\end{verse}`;
  if (kind === 'export') return /^latex$/i.test(args) ? body.join('\n') : null;
  if (kind === 'comment') return null;
  const opt = a.options ? a.options : '';
  const blockEnv = a.environment ?? kind;
  const inner = sub();
  // a block with nothing in it has no contents, which Emacs writes as the word nil
  if (inner.trim() === '' && (kind === 'quote' || kind === 'center')) return `\\begin{${blockEnv}}${opt}\nnil\\end{${blockEnv}}`;
  return `\\begin{${blockEnv}}${opt}\n${inner}\n\\end{${blockEnv}}`;
}

function figure(el, ctx, l) {
  const a = attrsOf(el.aff.attr_latex);
  const src = l.type === 'file' ? l.path.replace(/^file:/, '') : `${l.type}:${l.path}`;
  if (l.type !== 'file') throw new ExportError(`The remote resource "${src}" is considered unsafe, and will not be downloaded`);
  const label = el.aff.name ? `\\label{fig:${refOf(`name:${el.aff.name}`)}}` : '';
  return `\\begin{figure}${a.placement ?? '[htbp]'}\n\\centering\n\\includegraphics${imageArgs(el.aff.attr_latex)}{${src}}\n\\caption{${label}${inline(el.aff.caption, ctx)}}\n\\end{figure}`;
}

function imageOnly(text) {
  const only = scanLine(text.trim()).filter((o) => o.kind === 'bracket');
  if (only.length !== 1 || only[0].start !== 0 || only[0].end !== text.trim().length) return null;
  const l = only[0];
  return l.desc === undefined && isImageUrl(l.path) && (l.type === 'file' || l.type === 'http' || l.type === 'https') ? l : null;
}

function renderElement(el, ctx, siblings = [], k = 0, depth = 0, inItem = false) {
  switch (el.type) {
    case 'paragraph': {
      const text = el.lines.map((l) => l.replace(/^[ \t]+/, '')).join('\n');
      const img = el.aff.caption ? imageOnly(text) : null;
      if (img) return figure(el, ctx, img);
      ctx.attr = el.aff.attr_latex;
      ctx.capCmd = el.aff.caption ? capCmd(el, ctx) : undefined;
      const out = inline(ctx.o.nl ? `${text}\n` : text, ctx);
      ctx.attr = undefined; ctx.capCmd = undefined;
      return ctx.o.nl ? out.replace(/\n$/, '') : out;
    }
    case 'list': return renderItems(el, ctx, depth);
    case 'table': return renderTable(el, ctx);
    case 'block': return renderBlock(el, ctx, siblings, k, depth);
    case 'fixed': if (!ctx.o[':'] && !el.keep) return null; return (el.keep || !el.aff.results) ? `${el.keep ? `\\phantomsection\n\\label{${refOf(`res:${el.lines.join('\n')}`)}}\n` : ''}${verbatim(el.lines.join('\n'), ctx)}${!el.keep && siblings[k + 1]?.type === 'block' && ['src', 'comment'].includes(siblings[k + 1].kind) ? '\n' : ''}` : null;
    case 'drawer': { if (!drawerShown(el.name, ctx.o)) return null; const inner = renderElements(parseElements(el.lines, ctx), ctx, depth).replace(/\n+$/, ''); return inner === '' ? null : inner; }
    case 'hr': return '\n\\noindent\\rule{\\textwidth}{0.5pt}';
    case 'latex-env': return ctx.o.tex ? el.lines.join('\n') : null;
    case 'keyword': return el.key === 'latex' ? el.value : null;
    default: void inItem; return null;
  }
}

function renderElements(els, ctx, depth = 0) {
  let out = '';
  els.forEach((el, k) => {
    if (el.aff?.results && !el.keep) return;
    if (el.type === 'fndef') return;
    const h = renderElement(el, ctx, els, k, depth);
    if (h === null) { if (out) out += (el.type === 'block' && el.kind === 'comment' ? '\n' : '') + '\n'.repeat(el.postBlank); return; }
    out += `${h}\n${'\n'.repeat(el.postBlank)}`;
  });
  // definitions that end a section leave no blank line behind
  return els.length && els[els.length - 1].type === 'fndef' ? out.replace(/\n+$/, '\n') : out;
}

// ---- The document -------------------------------------------------------------------------------------------------------------

function latexKeywords(text) {
  const k = { class: 'article', options: null, headers: [], extra: [], compiler: 'pdflatex' };
  for (const line of text.split('\n')) {
    const m = KEYWORD.exec(line);
    if (!m) continue;
    const key = m[1].toUpperCase();
    if (key === 'LATEX_CLASS') k.class = m[2].trim();
    else if (key === 'LATEX_CLASS_OPTIONS') k.options = m[2].trim();
    else if (key === 'LATEX_HEADER') k.headers.push(m[2]);
    else if (key === 'LATEX_HEADER_EXTRA') k.extra.push(m[2]);
    else if (key === 'LATEX_COMPILER') k.compiler = m[2].trim();
  }
  return k;
}

// The print layout: page margins, a font with the arrows and symbols, wrapped code, breakable URLs (compile with xelatex or lualatex).
/** The lines org-latex-packages-alist adds after the default packages: a string as it is, a cell as \\usepackage[options]{package}, left out when its compilers list does not name the compiler. */
function packageLines(text, compiler) {
  let out = '';
  for (const e of readForms(text ?? '')) {
    if (typeof e === 'string') out += `${e}\n`;
    else if (Array.isArray(e)) { if (Array.isArray(e[3]) && !e[3].includes(compiler)) continue; out += `\\usepackage${e[0] === '' ? '' : `[${e[0]}]`}{${e[1]}}\n`; }
  }
  return out;
}

const PRINT_FONTS = '\\usepackage[margin=1in]{geometry}\n\\usepackage{fontspec}\n\\setmainfont{DejaVu Serif}\n\\setsansfont{DejaVu Sans}\n\\setmonofont{DejaVu Sans Mono}[Scale=MatchLowercase]\n';
const PRINT_SETUP = '\\usepackage{array}\n\\usepackage{xurl}\n\\usepackage{fvextra}\n\\fvset{breaklines=true,breakanywhere=true,fontsize=\\small}\n\\setlength{\\emergencystretch}{3em}\n';

/** @param {string} text @param {{ body?: boolean, subtree?: number | null, visible?: Set<number> | null, user?: string, now?: Date }} [opts] */
/** The language name hyperref gets for #+LANGUAGE (Emacs 30.1 results: de gives German; the others are not recorded and give English). */
// hyperref's pdflang: Org's own names for these codes, else the code with a capital first letter (zh-CN is Zh-Cn)
const PDF_LANGUAGES = { en: 'English', 'en-gb': 'English', ar: 'Arabic', ca: 'Catalan', cs: 'Czech', da: 'Danish', de: 'German', el: 'Greek', es: 'Spanish', 'es-mx': 'Spanish', fi: 'Finnish', fr: 'French', he: 'Hebrew', hu: 'Magyar', it: 'Italian', nb: 'Norwegian Bokmål', nl: 'Dutch', pl: 'Polish', 'pt-br': 'Portuges', pt: 'Portuges', ro: 'Romanian', ru: 'Russian', sk: 'Slovak', sl: 'Slovene', sv: 'Swedish', tr: 'Turkish', uk: 'Ukrainian' };
const pdfLanguage = (l) => { const k = (l ?? 'en').trim(); return PDF_LANGUAGES[k] ?? (k === '' ? 'English' : k.toLowerCase().replace(/(^|[^a-z])([a-z])/g, (m, a, b) => a + b.toUpperCase())); };

export function exportLatex(text, opts = {}) {
  text = resolveAttachments(expandDocument(text, opts));
  const { o, ctx, pre, roots, live } = loadDocument(text, { ...opts, backend: "latex" });
  const kw = latexKeywords(text);
  ctx.print = Boolean(opts.print || o.print);
  if (ctx.print && (kw.class === 'report' || kw.class === 'book')) kw.class = 'article';
  if (ctx.print && kw.compiler === 'pdflatex') kw.compiler = 'xelatex';
  const levels = CLASSES[kw.class] ?? [];
  ctx.named = new Map(); ctx.fnShown = new Set(); ctx.fnCount = new Map(); ctx.defs = new Map();
  // named elements and what they are, footnote definitions, and how often each footnote is referenced
  const chunks = [pre, ...live.map((h) => h.lines)];
  for (const lns of chunks) {
    for (const e of parseElements(lns, ctx)) {
      if (e.type === 'fndef') ctx.defs.set(e.label, { paras: parseElements(e.lines, ctx).filter((x) => x.type === 'paragraph').map((x) => x.lines.map((l) => l.trim()).join('\n')) });
      if (!e.aff?.name) continue;
      const kind = e.type === 'table' ? 'tab' : e.type === 'block' && e.kind === 'src' ? 'lst' : e.type === 'paragraph' && imageOnly(e.lines.join('\n')) ? 'fig' : '';
      ctx.named.set(e.aff.name.toLowerCase(), kind);
    }
    for (const l of lns) if (!/^\[fn:/.test(l)) for (const m of l.matchAll(/\[fn:([^\]\s:]+)\]/g)) ctx.fnCount.set(m[1], (ctx.fnCount.get(m[1]) ?? 0) + 1);
  }
  for (const [name, kind] of ctx.named) { if (!ctx.targets.has(name)) ctx.targets.set(name, { id: `${kind ? `${kind}:` : ''}${refOf(`name:${name}`)}` }); }

  const trimEnd = (s) => s.replace(/\n+$/, '');
  const titleOf = (h, short = false) => {
    ctx.cur = h;
    const todo = h.todo && o.todo ? `{\\bfseries\\sffamily ${h.todo}} ` : '';
    const pri = h.priority && o.pri ? `\\framebox{\\#${h.priority}} ` : '';
    const tags = o.tags && !short && h.tags.length ? `\\hfill{}\\textsc{${h.tags.join(':')}}` : '';
    ctx.inShort = short;
    const title = inline(h.title, ctx);
    ctx.inShort = false;
    return `${todo}${pri}${title}${tags}`;
  };
  const sectionText = (h) => {
    ctx.cur = h;
    let body = h.lines;
    let k = 0;
    const planning = [];
    if (body[k] && /^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(body[k])) { planning.push(body[k]); k++; }
    let props = [];
    if (body[k] && /^[ \t]*:PROPERTIES:[ \t]*$/i.test(body[k])) { const from = k + 1; while (k < body.length && !/^[ \t]*:END:/i.test(body[k])) k++; if (o.prop) props = exportedProperties(body.slice(from, k), o.prop); k++; }
    body = body.slice(k);
    if (props.length) body = ['#+BEGIN_EXPORT latex', `\\begin{verbatim}\n${props.join('\n')}\n\\end{verbatim}`, '#+END_EXPORT', ...body];
    let out = '';
    if (o.p && planning.length) {
      const order = ['CLOSED', 'DEADLINE', 'SCHEDULED'];
      const parts = [...planning[0].matchAll(/(SCHEDULED|DEADLINE|CLOSED):[ \t]*([<[][^>\]]*[>\]])( ?)/g)].sort((x, y) => order.indexOf(x[1]) - order.indexOf(y[1]));
      out += `\\noindent${parts.map((p) => `\\textbf{${p[1]}:} \\textit{${p[2]}${p[3]}}`).join(' ')}\\\\\n`;
    }
    const text = trimEnd(renderElements(parseElements(body, ctx), ctx));
    return out + text + (text !== '' ? '\n' : ''); // a section that exports nothing leaves nothing
  };
  const sectioned = (h) => !h.low && h.depth <= levels.length;
  const headlineLatex = (h) => {
    const label = `\\label{sec:${h.ref}}`;
    const kids = h.archived ? [] : h.children.filter((c) => !c.dropped);
    if (sectioned(h)) {
      const star = h.isNumbered && !h.unnumbered ? '' : '*';
      let out = `\\${levels[h.depth - 1]}${star}${(o.notInToc && o.tags && h.tags.length) || (o.f && /\[fn:/.test(h.title)) ? `[${titleOf(h, true)}]` : ''}{${titleOf(h)}}\n${label}\n${h.archived ? '' : sectionText(h)}`;
      let run = [];
      const flush = () => { if (run.length) { out += itemList(run); run = []; } };
      for (const c of kids) { if (sectioned(c)) { flush(); out += headlineLatex(c); } else run.push(c); }
      flush();
      return out;
    }
    return itemList([h]);
  };
  const itemList = (list) => {
    const env = o.num === true || (typeof o.num === 'number' && list[0].depth <= o.num) ? 'enumerate' : 'itemize'; // numbered headlines make a numbered list
    let out = `\\begin{${env}}\n`;
    for (const c of list) {
      const subs = c.children.filter((x) => !x.dropped);
      out += `\\item ${titleOf(c)}\n\\label{sec:${c.ref}}\n${sectionText(c)}${subs.length ? itemList(subs) : ''}`;
    }
    return `${out}\\end{${env}}\n`;
  };

  const preEls = parseElements(pre, ctx);
  if (preEls.length) preEls[preEls.length - 1].postBlank = 0;
  let content = renderElements(preEls, ctx);
  const asDocument = !opts.body && opts.subtree !== undefined && opts.subtree !== null && roots.length === 1;
  if (asDocument) {
    // A subtree exported as a document: its headline is the title, so only its text and the headlines below it are written.
    const root = roots[0];
    content += sectionText(root);
    let run = [];
    for (const c of root.children.filter((x) => !x.dropped)) { if (sectioned(c)) { if (run.length) { content += itemList(run); run = []; } content += headlineLatex(c); } else run.push(c); }
    if (run.length) content += itemList(run);
  } else for (const h of roots) if (!h.dropped) content += headlineLatex(h);
  const bodyText = content.replace(/\n+$/, '') === '' ? '' : `${content.replace(/\n+$/, '')}\n`;
  if (opts.body) return bodyText;

  const author = o.author === false ? null : (o.authorText ?? o.author) ?? opts.user ?? '';
  const stamp = opts.now ? opts.now.toISOString().slice(0, 10) : '';
  const title = typeof (o.raw?.title ?? o.title) === 'string' ? (o.raw?.title ?? o.title) : '';
  const sub = opts.subtree !== undefined && opts.subtree !== null ? live[0]?.title : null;
  const docTitle = sub ?? title;
  const tocDepth = o.toc === false ? 0 : o.toc === true ? null : o.toc;
  const emailText = o.emailOn ? (o.raw?.email ?? opts.email ?? '') : '';
  const authorLine = o.author === false ? '' : `\\author{${esc(typeof o.author === 'string' ? o.author : opts.user ?? '')}${emailText ? `\\thanks{${esc(emailText)}}` : ''}}\n`;
  const dateLine = o.date === false ? '\\date{}\n' : typeof o.date === 'string' ? `\\date{${/^[<[]\d{4}-\d\d-\d\d[^>\]]*[>\]]$/.test(o.date) ? `\\textit{${esc(o.date)}}` : esc(o.date)}}\n` : '\\date{\\today}\n';
  const classOptions = kw.options ?? '[11pt]';
  void author;
  return `% Created ${stamp}
% Intended LaTeX compiler: ${kw.compiler}
\\documentclass${classOptions}{${kw.class}}
${ctx.print ? PRINT_FONTS : kw.compiler === 'xelatex' ? '' : kw.compiler === 'lualatex' ? '\\usepackage{amsmath}\n\\usepackage{fontspec}\n' : '\\usepackage[utf8]{inputenc}\n\\usepackage[T1]{fontenc}\n'}\\usepackage{graphicx}
\\usepackage{longtable}
\\usepackage{wrapfig}
\\usepackage{rotating}
\\usepackage[normalem]{ulem}
${(kw.compiler === 'xelatex' || kw.compiler === 'lualatex') && !ctx.print ? '' : '\\usepackage{amsmath}\n\\usepackage{amssymb}\n'}\\usepackage{capt-of}
\\usepackage{hyperref}
${packageLines(opts.packages, kw.compiler)}${typeof o.num === 'number' ? `\\setcounter{secnumdepth}{${o.num}}\n` : ''}${ctx.print ? PRINT_SETUP : ''}${[...kw.headers, ...kw.extra].map((x) => `${x}\n`).join('')}${authorLine}${dateLine}\\title{${esc(docTitle)}${o.subtitle && sub === null ? `\\\\\\medskip\n\\large ${esc(o.subtitle)}` : ''}}
\\hypersetup{
 pdfauthor={${esc(typeof (o.raw?.author ?? o.author) === 'string' ? (o.raw?.author ?? o.author) : opts.user ?? '')}},
 pdftitle={${esc(docTitle)}},
 pdfkeywords={${esc(o.keywordList ?? '')}},
 pdfsubject={${esc(o.description ?? '')}},
 pdfcreator={${esc(o.creatorText ?? 'Serita')}},
 pdflang={${pdfLanguage(o.keywords.LANGUAGE)}}}
\\begin{document}

${o.title === false || docTitle === '' ? '' : '\\maketitle\n'}${tocDepth === 0 ? '' : `${typeof tocDepth === 'number' ? `\\setcounter{tocdepth}{${tocDepth}}\n` : ''}\\tableofcontents\n\n`}${bodyText}${o.creator ? `${esc(o.creatorText ?? 'Serita')}\n` : ''}\\end{document}`;
}
