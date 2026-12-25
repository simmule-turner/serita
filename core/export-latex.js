// LaTeX export (C-c C-e l). Written from the observed output of Emacs 30.1 / Org 9.7.11 (conformance v0.1.96); no Emacs or Org source was read.
// exportLatex(text, options) returns the LaTeX for one buffer; `body: true` leaves out the document preamble and \end{document}.

import { ENTITIES } from './entities.js';
import { readForms } from './lisp-read.js';
import { alignAll } from './table.js';
import { scanLine } from './links.js';
import { literalOverPlain, scanEmphasis } from './emphasis.js';
import { fillIn, fillNamed } from './export-vars.js';
import { LEFT_OUT, headArgs } from './export-common.js';
import { dropSpecialColumn, expandAbbrev, drawerShown, exportedProperties, codeLines, dedent, coderefText, ExportError, KEYWORD, NUMBER, TS_RE, attrsOf, expandMacros, isBlank, isInlineImage, shownImage, brokenLink, expandDocument, loadDocument, unescapeCode, parseElements, refOf, resolveAttachments, planningParts, withSnippets, elementKind, exportWith, filteredObject, through } from './export-common.js';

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

/** The text before the title: the class's own header with the packages and header lines where it asks for them, or after it (org-latex-classes). */
function classHeader(header, parts) {
  let text = header.replace(/\n*$/, '\n');
  for (const [name, lines] of parts) {
    const no = `[NO-${name}]`;
    const here = `[${name}]`;
    if (text.includes(no)) text = text.replace(no, name === 'DEFAULT-PACKAGES' ? '\n' : '');
    else if (text.includes(here)) text = text.replace(here, () => (name === 'EXTRA' ? lines : lines.replace(/\n$/, '')));
    else if (lines) text += lines;
  }
  return text;
}
/** A headline in the command of its class: `forms` is a pair of formats, or four with a start and an end each. */
function sectionParts(forms, numbered) {
  if (typeof forms === 'string') return numbered ? [forms, ''] : null; // one format alone has nothing for a headline without a number
  return forms.length === 4 ? (numbered ? [forms[0], forms[1]] : [forms[2], forms[3]]) : [numbered ? forms[0] : forms[1], ''];
}

/** What a class's function gave, in the form of the class's own entries. */
function commandForms(v, ctx) {
  if (v === null || typeof v === 'string') return typeof v === 'string' ? [v, v] : null;
  const all = v?.car !== undefined ? [v.car, v.cdr] : Array.isArray(v) ? [...v, ...(v.tail === undefined ? [] : [v.tail])] : ctx.lisp.typed('listp', v);
  return all.every((x) => typeof x === 'string') && (all.length === 2 || all.length === 4) ? all : ctx.lisp.typed('stringp', v);
}

/** The label of a headline: its CUSTOM_ID when org-latex-prefer-user-labels says so. */
const headLabel = (t, ctx) => (ctx.o.v['org-latex-prefer-user-labels'] && t.id !== t.ref ? t.id : `sec:${t.ref}`);
/** The label of a named element: the name itself with org-latex-prefer-user-labels. */
const nameLabel = (prefix, name, ctx) => (ctx.o.v['org-latex-prefer-user-labels'] ? name : `${prefix}${refOf(`name:${name}`)}`);
/** The label of a <<target>>. */
const targetLabel = (name, ctx) => (ctx.o.v['org-latex-prefer-user-labels'] ? name : ctx.targets.get(name.toLowerCase())?.id ?? refOf(`t:${name}`));
/** Inline source code in the way source blocks are written. */
function inlineCode(lang, code, ctx) {
  const backend = ctx.print ? 'verbatim' : ctx.o.v['org-latex-src-block-backend'];
  if (backend === 'verbatim') return tt(code, ctx);
  const own = optionText(ctx.o.v[`org-latex-${backend}-options`]);
  const name = langName(backend, lang, ctx);
  if (backend === 'minted') return `\\mintinline${own.length ? `[${own.join(',')}]` : ''}{${name}}{${code}}`;
  const c = [...'~,/?;\'"'].find((x) => !code.includes(x)) ?? '~';
  return `\\lstinline[${[...own, `language=${name}`].join(',')}]${c}${code}${c}`;
}
/** Markup as org-latex-text-markup-alist says: a format, or one of the words verb and protectedtexttt; a kind it does not name stays plain. */
function markup(kind, body, ctx) {
  const how = ctx.o.v['org-latex-text-markup-alist'][{ strike: 'strike-through' }[kind] ?? kind];
  const code = kind === 'code' || kind === 'verbatim';
  if (how?.sym === 'protectedtexttt') return tt(body, ctx);
  if (how?.sym === 'verb') { const c = [...'~!|+@/'].find((x) => !body.includes(x)) ?? '~'; return `\\verb${c}${body}${c}`; }
  const inside = code ? esc(body) : inline(body, ctx);
  return how === undefined ? inside : fillIn(how, inside);
}
/** Whether captions of a kind (table, image, src-block, special-block) go above: org-latex-caption-above. */
const above = (kind, ctx) => { const v = ctx.o.v['org-latex-caption-above']; return v === true || (Array.isArray(v) && v.includes(kind)); };
/** Puts a caption line before or after a text. */
const withCaption = (cap, text, up) => (cap ? (up ? `${cap}\n${text}` : `${text}\n${cap}`) : text);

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
  // with filters, the text between two objects goes through the one for plain text, and each object through its own with the spaces after it
  let mark = 0; let kind = null; let math = false;
  const close = () => { if (ctx.filters && out.length > mark) out = out.slice(0, mark) + through(ctx, 'plain-text', out.slice(mark)); mark = out.length; };
  const is = (k, m = false) => { if (ctx.filters) { close(); kind = k; math = m; } }; // math: the filter gets what stands between \\( and \\)
  const note = () => {
    if (!kind) return;
    while (s[i] === ' ' || s[i] === '\t') out += s[i++];
    if (kind === 'line-break' && s[i] === '\n') out += s[i++];
    const own = out.slice(mark);
    const inner = math ? /^\\\(([\s\S]*)\\\)([ \t]*)$/.exec(own) : null;
    const got = through(ctx, kind, inner ? inner[1] + inner[2] : own);
    out = out.slice(0, mark) + (!inner ? got : got === inner[1] + inner[2] ? own : `\\(${got}\\)${inner[2]}`); mark = out.length; kind = null;
  };
  for (; i < s.length; note()) {
    const rest = s.slice(i);
    const c = s[i];
    let m;
    if (c === '\\') {
      if ((m = /^\\\((?:[^\\]|\\(?!\)))*\\\)/.exec(rest) ?? /^\\\[(?:[^\\]|\\(?!\]))*\\\]/.exec(rest))) { flush(); if (o.tex || o.texVerbatim) is('latex-fragment'); i += m[0].length; if (o.texVerbatim) out += esc(m[0]); else if (o.tex) out += m[0]; else skipSpaces(); continue; }
      if ((m = ENV_INLINE.exec(rest))) { flush(); if (o.tex) is('latex-fragment'); i += m[0].length; if (o.tex) out += m[0].replace(/&/g, '\\&'); else skipSpaces(); continue; }
      if (/^\\\\[ \t]*(?:\n|$)/.test(rest)) { flush(); is('line-break'); i += 2; while (s[i] === ' ' || s[i] === '\t') i++; if (!(o.nl && s[i] === '\n')) out += '\\\\'; continue; } // with preserved breaks the line end gives the break
      if (o.e !== false && (m = /^\\(_ +)/.exec(rest)) && ENTITIES[m[1]]) { flush(); is('entity'); out += ENTITIES[m[1]].latex; i += m[0].length; continue; }
      if (o.e !== false && (m = /^\\([a-zA-Z]+[0-9]*)(\{\})?/.exec(rest)) && (m[2] || !/^[a-zA-Z]/.test(s[i + m[0].length] ?? ''))) {
        const e = ENTITIES[m[1]];
        flush(); i += m[0].length;
        const args = e || m[2] ? '' : /^(?:\[[^\][\n{}]*\]|\{[^{}\n]*\})*/.exec(s.slice(i))[0];
        if (e) is('entity', true); else if (o.tex) is('latex-fragment');
        if (args) { if (o.tex) out += m[0] + args; else skipSpaces(); i += args.length; continue; }
        if (e) out += e.math ? `\\(${e.latex}\\)` : e.latex;
        else if (o.tex) out += m[0];
        else skipSpaces();
        continue;
      }
      if (rest[1] === '-' && o['-']) { flush(); out += '\\-'; i += 2; continue; }
    }
    if (c === '$' && (m = /^\$\$([^$]+?)\$\$/.exec(rest))) { flush(); if (o.tex || o.texVerbatim) is('latex-fragment'); i += m[0].length; if (o.texVerbatim) out += esc(m[0]); else if (o.tex) out += m[0]; else skipSpaces(); continue; }
    if (c === '$' && (m = /^\$(?=[^\s$.,;:?!'"-])([^$\n]*?[^\s.,\\$]|[^\s$.,;:?!'"-])\$(?=[\s.,;:?!'")-]|$)/.exec(rest)) && (i === 0 || s[i - 1] !== '$')) {
      flush(); if (o.tex || o.texVerbatim) is('latex-fragment', true); i += m[0].length;
      if (o.texVerbatim) out += esc(m[0]); else if (o.tex) out += `\\(${m[1]}\\)`; else skipSpaces();
      continue;
    }
    if (c === '<' && (m = /^<%%\(.*?\)>/.exec(rest))) { // a diary expression is a timestamp too
      flush(); is('timestamp'); out += fillIn(o.v['org-latex-diary-timestamp-format'], `${esc(m[0])}${/^[ ]*/.exec(rest.slice(m[0].length))[0]}`); i += m[0].length; continue;
    }
    if ((c === '<' || c === '[') && (m = TS_RE.exec(rest)) && m.index === 0) {
      let tail = rest.slice(m[0].length);
      const r = /^--(<|\[)(\d{4}-[^>\]]*)(>|\])/.exec(tail);
      const range = r && r[1] === m[1] ? r[0] : null;
      if (range) tail = tail.slice(range.length);
      const sp = /^[ ]*/.exec(tail)[0];
      const shown = (m[0] + (range ?? '')).replace(/^\[/, '{[}');
      flush(); is('timestamp'); out += fillIn(o.v[c === '<' ? 'org-latex-active-timestamp-format' : 'org-latex-inactive-timestamp-format'], `${shown}${sp}`);
      i += m[0].length + (range ? range.length : 0);
      continue;
    }
    if ((c === '_' || c === '^') && i > 0 && !/\s/.test(s[i - 1]) && o['^']) {
      m = /^[_^]\{([^{}]*)\}/.exec(rest);
      if (!m && o['^'] === true) m = /^[_^](\*|[+-]?[\p{L}\p{N}]+(?:[.,][\p{L}\p{N}]+)*)/u.exec(rest);
      if (m) { flush(); is(c === '_' ? 'subscript' : 'superscript'); out += `\\text${c === '_' ? 'subscript' : 'superscript'}{${plain(m[1], ctx)}}`; i += m[0].length; continue; }
    }
    if (o['-'] && rest.startsWith('...')) { flush(); out += '\\ldots{}'; i += 3; continue; }
    if (c === 's' && (m = /^src_([^\s[{]+)(?:\[([^\]]*)\])?\{([^}\n]*)\}/.exec(rest)) && (i === 0 || !/[A-Za-z0-9]/.test(s[i - 1]))) {
      flush(); i += m[0].length;
      const keep = /:exports\s+(?:code|both)/.test(m[2] ?? '');
      if (keep) is('inline-src-block');
      if (keep) out += inlineCode(m[1], m[3], ctx); else skipSpaces();
      continue;
    }
    if (c === '[' && /(^|\n)[ \t]*$/.test(s.slice(0, i)) && !/^\[(?:\d*\/\d*|\d*%)\]/.test(rest)) { flush(); out += '{[}'; i++; continue; }
    if (c === '[' && o.stat === false && (m = /^\[(?:\d*\/\d*|\d*%)\]/.exec(rest))) { flush(); i += m[0].length; skipSpaces(); continue; }
    if (ctx.filters && c === '[' && (m = /^\[(?:\d*\/\d*|\d*%)\]/.exec(rest))) { flush(); is('statistics-cookie'); out += m[0]; i += m[0].length; continue; }
    if (o["'"] && c === '"') {
      const prev = i > 0 ? s[i - 1] : '';
      const next = s[i + 1] ?? '';
      if ((prev === '' || /[\s(\[{\-\u2014]/.test(prev)) && next !== '' && !/\s/.test(next)) { flush(); ctx.dq = (ctx.dq ?? 0) + 1; out += '``'; i++; continue; }
      if (prev !== '' && !/[\s(\[{]/.test(prev) && (ctx.dq ?? 0) > 0) { flush(); ctx.dq--; out += "''"; i++; continue; }
    }
    if (c === '\n' && o.nl) { flush(); out += '\\\\\n'; i++; continue; }
    text += c; i++;
  }
  flush(); close();
  return out;
}

/** The options of \\includegraphics. The kind of float decides what the defaults give: a figure takes no default height and a wrapped one is .48 of the text wide; a scale replaces the size (conformance 0.1.245). */
const imageSize = (attr, v, float) => {
  const a = attrsOf(attr);
  const scale = float === 'wrap' ? a.scale : a.scale || v['org-latex-image-default-scale'];
  const width = a.width || (float === 'wrap' ? '0.48\\textwidth' : a.height ? '' : v['org-latex-image-default-width']);
  const height = a.height || (a.width || float === 'figure' || float === 'wrap' ? '' : v['org-latex-image-default-height']);
  return { scale, width, height };
};
const imageArgs = (attr, v, float = null) => {
  const { scale, width, height } = imageSize(attr, v, float);
  const args = [attrsOf(attr).options || v['org-latex-image-default-option'], ...(scale ? [`scale=${scale}`] : [width ? `width=${width}` : '', height ? `height=${height}` : ''])].filter(Boolean);
  return args.length ? `[${args.join(',')}]` : '';
};
/** The command that shows an image: \\includesvg takes the name without its extension, and a picture written in TeX is read in and scaled. */
function imageCmd(path, attr, v, float) {
  const args = imageArgs(attr, v, float);
  if (/\.svg$/i.test(path)) return `\\includesvg${args}{${path.replace(/\.svg$/i, '')}}`;
  if (/\.(?:tikz|pgf)$/i.test(path)) {
    const options = attrsOf(attr).options || v['org-latex-image-default-option'];
    const input = options ? `\\begin{tikzpicture}[${options}]\n\\input{${path}}\n\\end{tikzpicture}` : `\\input{${path}}`;
    const { scale, width, height } = imageSize(attr, v, float);
    return scale ? `\\scalebox{${scale}}{${input}}` : width || height ? `\\resizebox{${width || '!'}}{${height || '!'}}{${input}}` : input;
  }
  return `\\includegraphics${args}{${path}}`;
}

const capCmd = (el, ctx, label = '') => `\\caption${el.aff.shortCaption !== undefined ? `[${inline(el.aff.shortCaption, ctx)}]` : ''}{${label}${inline(el.aff.caption, ctx)}}`;

function inlineImage(path, attr, v, cap = '', bare = false) {
  const a = attrsOf(attr);
  const image = imageCmd(path, attr, v, null);
  if (bare || (a.center ? a.center === 'nil' : !v['org-latex-images-centered'])) return image;
  return `\\begin{center}\n${image}${cap ? `\n${cap}` : ''}\n\\end{center}`;
}

function linkLatex(l, ctx) {
  const type = l.type;
  if (ctx.lisp) { const own = ctx.lisp.link(type, l.path ?? '', () => (l.desc !== undefined ? inline(l.desc, ctx) : null)); if (own !== null) { ctx.kept = own === ''; return own; } }
  const wasDesc = ctx.inDesc; ctx.inDesc = (l.desc ?? '').includes('[[');
  const rules = ctx.o.v['org-latex-inline-image-rules'];
  const pic = shownImage(rules, l.desc);
  const desc = pic?.type === 'file' ? inlineImage(pic.path, undefined, ctx.o.v, '', true) : l.desc !== undefined ? inline(l.desc, ctx) : null;
  ctx.inDesc = wasDesc;
  const path = l.path ?? '';
  if (type === 'http' || type === 'https' || type === 'ftp') {
    const url = `${type}:${path}`.replace(/([#%&_{}$~^\\])/g, '\\$1');
    if (desc === null && isInlineImage(rules, type, path)) throw new ExportError(`The remote resource "${type}:${path}" is considered unsafe, and will not be downloaded`);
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
    if (desc === null && isInlineImage(rules, type, file)) return inlineImage(path.replace(/^file:/, ''), ctx.attr, ctx.o.v, ctx.capCmd);
    return desc === null ? `\\url{${file}}` : `\\href{${file}}{${desc}}`;
  }
  if (type === 'fuzzy' && /^\(.+\)$/.test(path)) { const ref = coderefText(ctx, path); return ref ? (desc ?? ref.text) : brokenLink(ctx, path, (t) => `{[}${esc(t.slice(1))}`); }
  let label;
  if (type === 'custom-id') { const t = ctx.byCustomId.get(path); label = t && headLabel(t, ctx); }
  else if (type === 'id') { const t = ctx.byId.get(path); label = t && headLabel(t, ctx); }
  else if (type === 'fuzzy') {
    if (path.startsWith('*')) { const t = ctx.byTitle.get(path.slice(1).trim().toLowerCase()); label = t && headLabel(t, ctx); }
    else {
      const key = path.trim().toLowerCase();
      const named = ctx.named.get(key);
      const t = ctx.targets.get(key) ?? ctx.byTitle.get(path.trim().toLowerCase());
      if (named) label = nameLabel(named ? `${named}:` : '', path, ctx);
      else if (t) label = t.ref ? headLabel(t, ctx) : ctx.o.v['org-latex-prefer-user-labels'] ? path.trim() : t.id;
    }
  }
  if (!label && type === 'id' && ctx.byIdFold.has(path.toLowerCase()) && ctx.o.inputFile) return desc === null ? `\\url{${ctx.o.inputFile}}` : `\\href{${ctx.o.inputFile}}{${desc}}`;
  if (!label) return brokenLink(ctx, path, (t) => `{[}${esc(t.slice(1))}`);
  return desc === null ? fillIn(ctx.o.v['org-latex-reference-command'], label) : `\\hyperref[${label}]{${desc}}`;
}

/** The LaTeX for a run of text with objects: links, emphasis, footnotes, targets and plain text. */
/** A planning line, with p:t. */
const planningLatex = (line) => `\\noindent${planningParts(line).map(([word, stamp, gap]) => `\\textbf{${word}:} \\textit{${stamp}${gap}}`).join(' ')}\\\\\n`;

function inline(str, ctx) {
  const s = expandMacros(str, ctx.o, ctx.cur);
  const found0 = withSnippets(s, scanLine(s, ctx.radios).filter((o) => ['bracket', 'angle', 'plain', 'radio', 'target', 'radio-link', 'footnote'].includes(o.kind) && !(ctx.inDesc && ['bracket', 'angle', 'plain'].includes(o.kind))).map((o) => expandAbbrev(o, ctx.o)), scanEmphasis(s, []).filter((e) => e.kind === 'verbatim' || e.kind === 'code'));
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
      if (it.kind === 'snippet') out += it.backend === 'latex' ? it.value : '';
      else if (it.kind === 'bracket') out += linkLatex(it, ctx);
      else if (it.kind === 'angle' || it.kind === 'plain') out += linkLatex({ type: it.type, path: it.path }, ctx);
      else if (it.kind === 'target') out += `\\label{${targetLabel(it.name, ctx)}}`;
      else if (it.kind === 'radio') out += `\\label{${ctx.targets.get(it.name.toLowerCase())?.id ?? refOf(`t:${it.name}`)}}${plain(it.name, ctx)}`;
      else if (it.kind === 'radio-link') out += `\\hyperref[${ctx.targets.get(it.name.toLowerCase())?.id ?? refOf(`t:${it.name}`)}]{${plain(s.slice(it.start, it.end), ctx)}}`;
      else if (it.kind === 'footnote') {
        if (!ctx.o.f || ctx.inShort) { pos = it.end; continue; }
        if (ctx.fnEnd?.s === s && ctx.fnEnd.at === it.start) out += ctx.o.v['org-latex-footnote-separator'];
        out += footnote(it, ctx);
        ctx.fnEnd = { s, at: it.end };
      }
    } else {
      const body = s.slice(it.inner[0], it.inner[1]);
      out += markup(it.kind, body, ctx);
    }
    pos = it.end;
    if (ctx.filters && (out.length > before || !it.obj)) ({ out, pos } = filteredObject(ctx, it, out, before, s, pos));
    else if (ctx.kept) ctx.kept = false; // a link whose function gave an empty string leaves the spaces
    else if (it.obj && out.length === before && /\s$/.test(ctx.filters ? s.slice(0, it.start) : out)) pos += /^[ \t]*/.exec(s.slice(pos))[0].length; // a removed object after a space takes its trailing spaces with it
  }
  if (pos < s.length) out += plain(s.slice(pos), ctx);
  return out;
}

function footnote(it, ctx) {
  const v = ctx.o.v;
  const label = it.label || null;
  const id = label ? refOf(`fn:${label}`) : null;
  if (label && ctx.fnShown.has(label)) return fillIn(v['org-latex-footnote-defined-format'], id);
  const number = ++ctx.fnCounter;
  if (label) ctx.fnShown.add(label);
  const def = label ? ctx.defs.get(label) : null;
  const mark = label && (ctx.fnCount.get(label) ?? 0) > 1 ? `\\label{${id}}` : '';
  const element = (e, k) => (ctx.filters ? through(ctx, elementKind(e), `${(renderElement(e, ctx, def.els, k) ?? '').trim()}\n`) : (renderElement(e, ctx, def.els, k) ?? '').trim());
  const text = () => (it.inline || !label ? inline(it.def ?? '', ctx) : def ? def.els.map(element).filter(Boolean).join(ctx.filters ? '' : '\n').replace(ctx.filters ? /\n+$/ : /$^/, '') : '');
  if (ctx.fnLater) { ctx.fnLater.push(() => `\\footnotetext[${number}]{${mark}${text()}}`); return '\\footnotemark'; } // a table cannot hold the text of a note: it goes after the table
  return fillIn(v['org-latex-default-footnote-command'], text(), mark);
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
  const cap = el.aff.caption ? `\\caption{${el.aff.name ? `\\label{${nameLabel('tab:', el.aff.name, ctx)}}` : ''}${inline(el.aff.caption, ctx)}}\\\\\n` : '';
  if (rule > 0) {
    const head = body.slice(0, rule).map(row).join('\n');
    return `\\begin{longtable}{${cols}}\n${cap}${head}\n\\hline\n\\endfirsthead\n${head}\n\\hline\n\\endhead\n${body.slice(rule + 1).map(row).join('\n')}\n\\end{longtable}`;
  }
  return `\\begin{longtable}{${cols}}\n${cap}${body.map(row).join('\n')}\n\\end{longtable}`;
}

/** The column letters with a line at each edge of a group; the row that starts with / marks the groups: < starts one, > ends one, <> does both. */
function columnSpec(letters, groups) {
  if (!groups) return letters;
  const edge = new Set();
  groups.forEach((g, j) => { if (g === '<' || g === '<>') edge.add(j); if (g === '>' || g === '<>') edge.add(j + 1); });
  return `${edge.has(0) ? '|' : ''}${[...letters].map((c, j) => c + (edge.has(j + 1) ? '|' : '')).join('')}`;
}
/** A table whose cells may hold footnotes: the text of a note goes after the table. */
function renderTable(el, ctx) {
  const outer = ctx.fnLater;
  const notes = outer ?? [];
  ctx.fnLater = notes;
  const out = tableText(el, ctx);
  ctx.fnLater = outer;
  return outer || !notes.length ? out : out + notes.map((f) => f()).join('');
}
function tableText(el, ctx) {
  if (!ctx.o['|']) return null;
  const v = ctx.o.v;
  const a = attrsOf(el.aff.attr_latex);
  const all = el.rows.map((r) => (/^\|-/.test(r) ? 'hline' : r.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())));
  const mode = a.mode ?? v['org-latex-default-table-mode'];
  if (mode === 'verbatim') return verbatim(alignAll(el.rows.join('\n')).trimEnd(), ctx);
  const rows = dropSpecialColumn(all, 'hline');
  const COOKIE = /^<([lrc])?(\d+)?>$/;
  const isCookie = (r) => r !== 'hline' && r.some((c) => c !== '') && r.every((c) => c === '' || COOKIE.test(c));
  const data = rows.filter((r) => r !== 'hline');
  const cookies = data.filter(isCookie);
  const body = rows.filter((r) => r === 'hline' || !isCookie(r));
  const groupRow = all.find((r) => r !== 'hline' && r[0] === '/' && r.slice(1).some((c) => /^(?:<|>|<>)$/.test(c)));
  const groups = groupRow ? groupRow.slice(1) : null;
  const n = (data.find((r) => !isCookie(r)) ?? []).length; // the width of the first row; a longer row is not given a column of its own
  let letters = '';
  for (let j = 0; j < n; j++) {
    let letter = null;
    for (const c of cookies) { const k = COOKIE.exec(c[j] ?? ''); if (k?.[1] && !letter) letter = k[1]; }
    let fields = 0; let numbers = 0;
    for (const r of data) { if (isCookie(r)) continue; fields++; if (NUMBER.test(r[j] ?? '')) numbers++; }
    letters += letter ?? (fields > 0 && numbers / fields >= 0.5 ? 'r' : 'l');
  }
  const env = a.environment ?? v['org-latex-default-table-environment'];
  if (mode === 'math' || mode === 'inline-math') { // the cells are math as they stand; only a mode the table names itself gets the math brackets
    const inner = body.map((r) => (r === 'hline' ? '\\hline' : ` ${r.join(' & ')} \\\\\n`)).join('');
    const spec = /^(?:array|tabular)$/.test(env) ? `{${a.align ?? columnSpec('c'.repeat(n), groups)}}` : '';
    const math = `${a['math-prefix'] ?? ''}\\begin{${env}}${spec}\n${inner}\\end{${env}}${a['math-suffix'] ?? ''}`;
    return !a.mode ? math : mode === 'math' ? `\\[\n${math}\n\\]` : `\\(${math}\n\\)`;
  }
  const spec = a.align ?? columnSpec(letters, groups);
  const science = v['org-latex-table-scientific-notation'];
  const cell = (c) => {
    if (c === undefined || c === '') return '';
    const e = science ? /^([-+]?[0-9]*\.?[0-9]+)[eE]([-+]?[0-9]+)$/.exec(c) : null;
    return e ? fillIn(science, e[1], e[2]) : inline(c, ctx);
  };
  const cells = (r) => (ctx.filters ? r.map((c, j) => through(ctx, 'table-cell', `${cell(c)}${j < r.length - 1 ? ' & ' : ''}`)).join('') : r.map(cell).join(' & '));
  if (ctx.print && !a.align && env === 'tabular' && !a.environment && !a.mode) return printTable(el, ctx, { spec: letters, n, body, cells, data, isCookie });
  const centered = a.center ? a.center !== 'nil' : v['org-latex-tables-centered'];
  const label = el.aff.name ? `\\label{${nameLabel('tab:', el.aff.name, ctx)}}` : '';
  const up = above('table', ctx);
  // booktabs: the first rule is \toprule, one in the middle \midrule, the last \bottomrule, and the first and last are always there
  const booktabs = a.booktabs ? a.booktabs === 't' : v['org-latex-tables-booktabs'];
  const lead = body[0] === 'hline';
  const tail = body.length > 1 && body[body.length - 1] === 'hline';
  const main = body.slice(lead ? 1 : 0, tail ? -1 : undefined);
  const [top, mid, bottom] = booktabs ? ['\\toprule', '\\midrule', '\\bottomrule'] : ['\\hline', '\\hline', '\\hline'];
  // with filters a row is what its filter gives, and the rows follow each other as they are
  const row = (t) => (ctx.filters ? { raw: through(ctx, 'table-row', `${t}\n`) } : t);
  const stack = (list) => (ctx.filters ? ended(list.map((x) => x.raw ?? `${x}\n`).join('')).slice(0, -1) : list.join('\n'));
  const lines = (list) => list.map((r) => row(r === 'hline' ? mid : `${cells(r)}\\\\`));
  const first = lead || booktabs ? [top] : [];
  const last = tail || booktabs ? [bottom] : [];
  if (env === 'longtable') {
    const cap = el.aff.caption ? [capCmd(el, ctx, label), '\\\\'] : [];
    const rule = main.indexOf('hline');
    let inside = [...first, ...lines(main)];
    if (rule > 0) {
      const again = main.slice(0, rule).map((r) => `${cells(r)} \\\\\n`);
      inside = [...first, ...lines(main.slice(0, rule)), mid, '\\endfirsthead', `\\multicolumn{${n}}{l}{Continued from previous page} \\\\`, top, '', ...again, mid, '\\endhead',
        `${mid}\\multicolumn{${n}}{r}{Continued on next page} \\\\`, '\\endfoot', '\\endlastfoot', ...(booktabs ? [] : ['\\hline']), ...lines(main.slice(rule + 1))];
    }
    return `\\begin{longtable}{${spec}}\n${stack([...(up ? cap : []), ...inside, ...last, ...(up ? [] : cap)])}\n\\end{longtable}`;
  }
  const width = a.width && /^(?:tabular\*|tabularx|tabulary)$/.test(env) ? `{${a.width}}` : '';
  const table = `${a.font ? `${a.font}\n` : ''}\\begin{${env}}${width}{${spec}}\n${stack([...first, ...lines(main), ...last])}\n\\end{${env}}`;
  if (el.aff.caption || el.aff.name || (a.float && a.float !== 'nil')) {
    const float = { sideways: 'sidewaystable', multicolumn: 'table*', t: 'table' }[a.float ?? 't'] ?? a.float;
    const cap = el.aff.caption ? capCmd(el, ctx, label) : label;
    const text = `${centered ? '\\centering\n' : ''}${table}`;
    return `\\begin{${float}}${a.placement ?? '[htbp]'}\n${!cap ? text : up || !el.aff.caption ? `${cap}\n${text}` : `${text}\n${cap}\n`}\n\\end{${float}}`;
  }
  return centered ? `\\begin{center}\n${table}\n\\end{center}` : table;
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
    const wasItem = ctx.inItem; ctx.inItem = true; // inside an item an indented star is a bullet
    const els = parseElements([text, ...rest], ctx);
    ctx.inItem = wasItem;
    let inner = '';
    els.forEach((e, k) => {
      const h = renderElement(e, ctx, els, k, depth + 1, true);
      if (h === null) return;
      if (h === LEFT_OUT) return;
      inner += (inner && !inner.endsWith('\n') ? '\n' : '') + through(ctx, elementKind(e), `${h}\n${'\n'.repeat(e.postBlank)}`);
    });
    inner = inner.replace(/\n+$/, '');
    const tag = term !== null ? `[{${box ? `${box} ` : ''}${term}}]` : box ? `[{${box}}]` : '';
    out += through(ctx, 'item', `${set}\\item${tag}${inner === '' ? (els[0]?.bare ? ' ' : '') : ` ${inner}`}\n${'\n'.repeat(it.post ?? 0)}`);
  }
  return `${ctx.filters ? ended(out) : out}\\end{${env}}`;
}
/** A text that ends in one line break: what a filter gives may end in none or several. */
const ended = (t) => (t === '' ? t : `${t.replace(/\n+$/, '')}\n`);

function srcCode(lines, args, ctx, kind = 'src') {
  const code = codeLines(lines, args, ctx.codeState, kind);
  const width = Math.max(0, ...code.map((l) => (l.no === null ? 0 : String(l.no).length)));
  return code.map((l) => (l.no !== null ? `${String(l.no).padStart(width)}  ${l.padded ?? l.text}` : (l.padded ?? l.text))).join('\n');
}

const langName = (backend, lang, ctx) => ctx.o.v[`org-latex-${backend}-langs`][lang] ?? lang;
const optionText = (pairs) => pairs.map(([k, x]) => (x ? `${k}=${x}` : k));
/** A source block for the listings or minted package, with its caption, label, number of the first line and float. */
function packagedSrc(backend, lines, args, el, ctx) {
  const v = ctx.o.v;
  const a = attrsOf(el.aff.attr_latex);
  const lang = args.trim().split(/\s+/)[0] ?? '';
  const code = codeLines(lines, args, ctx.codeState, 'src', 8);
  if (!lang) return null;
  const name = langName(backend, lang, ctx);
  const first = code[0]?.no ?? null;
  const text = code.map((l) => l.padded ?? l.text.trimEnd()).join('\n');
  const up = above('src-block', ctx);
  const own = v[`org-latex-${backend}-options`];
  const label = el.aff.name ? nameLabel('lst:', el.aff.name, ctx) : '';
  if (backend === 'minted') {
    const options = [first === null ? '' : `linenos,firstnumber=${first}`, optionText(own).join(',')].filter(Boolean).join(',');
    const block = `\\begin{minted}[${options}${a.options ? `,${a.options}` : ''}]{${name}}\n${text}\n\\end{minted}`;
    if (!el.aff.caption && !(a.float && a.float !== 'nil')) return block;
    const float = a.float === 'multicolumn' ? 'listing*' : 'listing';
    const mark = label ? `\\label{${label}}` : '';
    const cap = !el.aff.caption ? '' : a.float === 'nil' ? `\\captionof{listing}{${mark}${inline(el.aff.caption, ctx)}}` : capCmd(el, ctx, mark);
    return `\\begin{${float}}${a.placement ?? '[htbp]'}\n${withCaption(cap, block, up)}\n\\end{${float}}`;
  }
  const named = new Set(own.map(([k]) => k));
  const short = el.aff.shortCaption !== undefined ? `[${inline(el.aff.shortCaption, ctx)}]` : '';
  const options = [
    ...optionText(own), a.float === 'multicolumn' ? 'float=*' : a.float && a.float !== 'nil' ? 'float=htbp' : '', `language=${name}`, label ? `label=${label}` : '',
    el.aff.caption ? `caption={${short ? `{${short}${inline(el.aff.caption, ctx)}}` : inline(el.aff.caption, ctx)}},captionpos=${up ? 't' : 'b'}` : '',
    named.has('numbers') ? '' : first === null ? 'numbers=none' : `firstnumber=${first},numbers=left`, a.options ?? ''];
  return `\\begin{lstlisting}[${options.filter(Boolean).join(',')}]\n${text}\n\\end{lstlisting}`;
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
    if (body.every(isBlank)) return null;
    const backend = ctx.print ? 'verbatim' : ctx.o.v['org-latex-src-block-backend'];
    const packaged = backend === 'verbatim' ? null : packagedSrc(backend, body, args, el, ctx);
    if (packaged !== null) return packaged;
    const wide = a.float === 'multicolumn';
    const cap = el.aff.caption ? capCmd(el, ctx, el.aff.name ? `\\label{${nameLabel('lst:', el.aff.name, ctx)}}` : '').replace(/^\\caption/, wide ? '\\caption' : '\\captionof{figure}') : '';
    const named = el.aff.name && !el.aff.caption ? `\\phantomsection\n\\label{${nameLabel('', el.aff.name, ctx)}}\n` : '';
    const text = `${named}${withCaption(cap, verbatim(srcCode(body, args, ctx), ctx), above('src-block', ctx))}`;
    return wide ? `\\begin{figure*}${a.placement ?? '[htbp]'}\n${text}\n\\end{figure*}` : text;
  }
  if (kind === 'example') return body.length === 0 ? null : `${el.aff.name ? `\\phantomsection\n\\label{${nameLabel('', el.aff.name, ctx)}}\n` : ''}${verbatim(srcCode(body, args, ctx, 'example'), ctx)}`;
  if (kind === 'verse') return `\\begin{verse}\n${verse(body, ctx)}\n\\end{verse}`;
  if (kind === 'export') return /^latex$/i.test(args) ? body.join('\n') : null;
  if (kind === 'comment') return null;
  const opt = a.options ? a.options : '';
  const blockEnv = a.environment ?? kind;
  const inner = sub();
  // a block with nothing in it has no contents, which Emacs writes as the word nil
  if (inner.trim() === '' && (kind === 'quote' || kind === 'center')) return `\\begin{${blockEnv}}${opt}\nnil\\end{${blockEnv}}`;
  const special = kind !== 'quote' && kind !== 'center';
  const cap = special && el.aff.caption ? capCmd(el, ctx, el.aff.name ? `\\label{${nameLabel('', el.aff.name, ctx)}}` : '') : '';
  return `\\begin{${blockEnv}}${opt}\n${withCaption(cap, inner, above('special-block', ctx))}\n\\end{${blockEnv}}`;
}

function figure(el, ctx, l) {
  const a = attrsOf(el.aff.attr_latex);
  const v = ctx.o.v;
  const src = l.type === 'file' ? l.path.replace(/^file:/, '') : `${l.type}:${l.path}`;
  if (l.type !== 'file') throw new ExportError(`The remote resource "${src}" is considered unsafe, and will not be downloaded`);
  const kind = { wrap: 'wrap', sideways: 'sideways', multicolumn: 'multicolumn', nil: null }[a.float];
  const float = kind === undefined ? 'figure' : kind;
  const centered = a.center ? a.center !== 'nil' : v['org-latex-images-centered'];
  const image = imageCmd(src, el.aff.attr_latex, v, float);
  if (float === null) return centered ? `\\begin{center}\n${image}\n\\end{center}` : image;
  const [env, place] = { figure: ['figure', `[${v['org-latex-default-figure-position']}]`], wrap: ['wrapfigure', '{l}{0.5\\textwidth}'], sideways: ['sidewaysfigure', ''], multicolumn: ['figure*', `[${v['org-latex-default-figure-position']}]`] }[float];
  const cap = el.aff.caption ? capCmd(el, ctx, el.aff.name ? `\\label{${nameLabel('fig:', el.aff.name, ctx)}}` : '') : '';
  return `\\begin{${env}}${a.placement ?? place}\n${withCaption(cap, `${centered ? '\\centering\n' : ''}${image}`, above('image', ctx))}\n\\end{${env}}`;
}

function imageOnly(text, rules) {
  const only = scanLine(text.trim()).filter((o) => o.kind === 'bracket');
  if (only.length !== 1 || only[0].start !== 0 || only[0].end !== text.trim().length) return null;
  const l = only[0];
  return l.desc === undefined && isInlineImage(rules, l.type, l.path) ? l : null;
}

/** A LaTeX environment for math that has a #+NAME: gets its label on the line after \\begin. */
const MATH_ENV = /^[ \t]*\\begin\{(?:equation|align|gather|multline|flalign|alignat|eqnarray|displaymath|math)\*?\}/;
const mathLabel = (el, ctx) => (el.aff.name && MATH_ENV.test(el.lines[0]) ? [el.lines[0], `\\label{${nameLabel('eq:', el.aff.name, ctx)}}`, ...el.lines.slice(1)] : el.lines);

function renderElement(el, ctx, siblings = [], k = 0, depth = 0, inItem = false) {
  switch (el.type) {
    case 'paragraph': {
      const text = dedent(el.lines).join('\n');
      const img = el.aff.caption || /:float\s/.test(el.aff.attr_latex ?? '') ? imageOnly(text, ctx.o.v['org-latex-inline-image-rules']) : null;
      if (img) return figure(el, ctx, img);
      ctx.attr = el.aff.attr_latex;
      ctx.capCmd = el.aff.caption ? capCmd(el, ctx) : undefined;
      const out = inline(ctx.o.nl || ctx.filters ? `${text}\n` : text, ctx);
      ctx.attr = undefined; ctx.capCmd = undefined;
      if (ctx.ownLinks) return out.replace(/\n+$/, '') || LEFT_OUT; // a link's own function may give line breaks, or nothing
      return ctx.o.nl || ctx.filters ? out.replace(/\n$/, '') : out;
    }
    case 'list': return renderItems(el, ctx, depth);
    case 'inlinetask': {
      const h = el.head;
      const plan = planningParts(el.lines[0]).length;
      const inner = `${plan && ctx.o.p ? through(ctx, 'planning', planningLatex(el.lines[0])) : ''}${renderElements(parseElements(plan ? el.lines.slice(1) : el.lines, ctx), ctx, depth)}`.replace(/\n+$/, '');
      const fn = ctx.o.v['org-latex-format-inlinetask-function'];
      if (fn.fn) return ctx.lisp.text(fn, ...headArgs(h, ctx, true, inline(h.title, ctx)), inner ? `${inner}\n` : '', ctx.lisp.info()).replace(/\n+$/, '') || LEFT_OUT;
      const title = `${h.todo && ctx.o.todo ? `\\textbf{\\textsf{\\textsc{${through(ctx, 'plain-text', h.todo)}}}} ` : ''}${h.priority && ctx.o.pri ? `\\framebox{\\#${h.priority}} ` : ''}${inline(h.title, ctx)}${ctx.o.tags && h.tags.length ? `\\hfill{}\\textsc{:${h.tags.join(':')}:}` : ''}`;
      return `\\begin{center}\n\\fbox{\n\\begin{minipage}[c]{.6\\linewidth}\n${title}\n\n${inner ? `\\rule[.8em]{\\linewidth}{2pt}\n\n${inner}\n` : ''}\\end{minipage}\n}\n\\end{center}`;
    }
    case 'clock': return !ctx.o.c ? null : `\\noindent\\textbf{CLOCK:} \\textit{${el.stamp}${el.duration ? `  (${el.duration})` : ''}}\\\\`;
    case 'table': return renderTable(el, ctx);
    case 'block': return renderBlock(el, ctx, siblings, k, depth);
    case 'fixed': if (!ctx.o[':'] && !el.keep) return null; return (el.keep || !el.aff.results) ? `${el.keep ? `\\phantomsection\n\\label{${refOf(`res:${el.lines.join('\n')}`)}}\n` : ''}${verbatim(el.lines.join('\n'), ctx)}${!el.keep && siblings[k + 1]?.type === 'block' && ['src', 'comment', 'quote'].includes(siblings[k + 1].kind) ? '\n' : ''}` : null;
    case 'propdrawer': return el.lines.join('\n');
    case 'drawer': { if (!drawerShown(el.name, ctx.o)) return null; let inner = renderElements(parseElements(el.lines, ctx), ctx, depth).replace(/\n+$/, ''); const fn = ctx.o.v['org-latex-format-drawer-function']; if (fn.fn) inner = ctx.lisp.text(fn, el.name, inner === '' ? null : `${inner}\n`).replace(/\n+$/, ''); return inner === '' ? null : inner; }
    case 'hr': return '\n\\noindent\\rule{\\textwidth}{0.5pt}';
    case 'latex-env': return ctx.o.tex ? mathLabel(el, ctx).join('\n') : null;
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
    if (h === LEFT_OUT) return;
    if (h === null) { if (out) out += (el.type === 'block' && el.kind === 'comment' ? '\n' : '') + '\n'.repeat(el.postBlank); return; }
    out += through(ctx, elementKind(el), `${h}\n${'\n'.repeat(el.postBlank)}`);
  });
  if (ctx.filters && out) out = ended(out);
  // definitions that end a section leave no blank line behind
  return els.length && els[els.length - 1].type === 'fndef' ? out.replace(/\n+$/, '\n') : out;
}

// ---- The document -------------------------------------------------------------------------------------------------------------

function latexKeywords(text, v) {
  const k = { class: v['org-latex-default-class'], options: null, headers: [], extra: [], compiler: v['org-latex-compiler'] };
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
/** The option of the inputenc package: AUTO is utf8, which every file here is in, and org-latex-inputenc-alist gives another name for one (conformance 0.1.252). */
const withEncoding = (names, preamble) => preamble.replace(/(\\usepackage\[)([^\]]*)(\]\{inputenc\})/g, (m, a, option, b) => { const own = option === 'AUTO' ? 'utf8' : option; return a + (names.find(([k]) => k === own)?.[1] ?? own) + b; });
/** The lines org-latex-packages-alist adds after the default packages: a string as it is, a cell as \\usepackage[options]{package}, left out when its compilers list does not name the compiler. */
function packageLines(list, compiler) {
  let out = '';
  for (const e of list) {
    if (typeof e === 'string') out += `${e}\n`;
    else if (Array.isArray(e)) { if (Array.isArray(e[3]) && !e[3].includes(compiler)) continue; out += `\\usepackage${e[0] === '' ? '' : `[${e[0]}]`}{${e[1]}}\n`; }
  }
  return out;
}

const PRINT_FONTS = '\\usepackage[margin=1in]{geometry}\n\\usepackage{fontspec}\n\\setmainfont{DejaVu Serif}\n\\setsansfont{DejaVu Sans}\n\\setmonofont{DejaVu Sans Mono}[Scale=MatchLowercase]\n';
const PRINT_SETUP = '\\usepackage{array}\n\\usepackage{xurl}\n\\usepackage{fvextra}\n\\fvset{breaklines=true,breakanywhere=true,fontsize=\\small}\n\\setlength{\\emergencystretch}{3em}\n';

/** @param {string} text @param {{ body?: boolean, subtree?: number | null, visible?: Set<number> | null, user?: string, now?: Date }} [opts] */
/** The language name hyperref gets for #+LANGUAGE (Emacs 30.1 results: de gives German; the others are not recorded and give English). */
// hyperref's pdflang: the English names of ISO 639, else the code with a capital first letter (zh-CN is Zh-Cn)
const PDF_LANGUAGES = { en: 'English', 'en-gb': 'English', ar: 'Arabic', ca: 'Catalan', cs: 'Czech', da: 'Danish', de: 'German', el: 'Greek', es: 'Spanish', 'es-mx': 'Spanish', fi: 'Finnish', fr: 'French', he: 'Hebrew', hu: 'Hungarian', it: 'Italian', nb: 'Norwegian Bokmål', nl: 'Dutch', pl: 'Polish', 'pt-br': 'Portuguese', pt: 'Portuguese', ro: 'Romanian', ru: 'Russian', sk: 'Slovak', sl: 'Slovenian', sv: 'Swedish', tr: 'Turkish', uk: 'Ukrainian' };
const pdfLanguage = (l) => { const k = (l ?? 'en').trim(); return PDF_LANGUAGES[k] ?? (k === '' ? 'English' : k.toLowerCase().replace(/(^|[^a-z])([a-z])/g, (m, a, b) => a + b.toUpperCase())); };

export const exportLatex = (text, opts = {}) => exportWith('latex', text, opts, latexDocument);
function latexDocument(text, opts) {
  const { o, ctx, pre, roots, live } = loadDocument(text, { ...opts, backend: 'latex' });
  ctx.lisp.document({ o, vars: o.v, render: (t) => inline(t, ctx), user: opts.user, email: opts.email, body: opts.body });
  const kw = latexKeywords(text, o.v);
  ctx.print = Boolean(opts.print || o.print);
  if (ctx.print) kw.class = 'article';
  if (ctx.print && kw.compiler === 'pdflatex') kw.compiler = 'xelatex';
  const theClass = o.v['org-latex-classes'].find(([name]) => name === kw.class);
  if (!theClass && !opts.body) throw new ExportError(`Unknown LaTeX class ‘${kw.class}’`);
  const levels = theClass?.slice(2) ?? [];
  ctx.named = new Map(); ctx.fnShown = new Set(); ctx.fnCount = new Map(); ctx.fnCounter = 0; ctx.fnEnd = null; ctx.fnLater = null; ctx.defs = new Map();
  // named elements and what they are, footnote definitions, and how often each footnote is referenced
  const chunks = [pre, ...live.map((h) => h.lines)];
  for (const lns of chunks) {
    for (const e of parseElements(lns, ctx)) {
      if (e.type === 'fndef') ctx.defs.set(e.label, { els: parseElements(e.lines, ctx) });
      if (!e.aff?.name) continue;
      const kind = e.type === 'table' ? 'tab' : e.type === 'block' && e.kind === 'src' ? 'lst' : e.type === 'paragraph' && imageOnly(e.lines.join('\n'), o.v['org-latex-inline-image-rules']) ? 'fig' : e.type === 'latex-env' && MATH_ENV.test(e.lines[0]) ? 'eq' : '';
      ctx.named.set(e.aff.name.toLowerCase(), kind);
    }
    for (const l of lns) if (!/^\[fn:/.test(l)) for (const m of l.matchAll(/\[fn:([^\]\s:]+)[\]:]/g)) ctx.fnCount.set(m[1], (ctx.fnCount.get(m[1]) ?? 0) + 1);
  }
  for (const [name, kind] of ctx.named) { if (!ctx.targets.has(name)) ctx.targets.set(name, { id: `${kind ? `${kind}:` : ''}${refOf(`name:${name}`)}` }); }

  const trimEnd = (s) => s.replace(/\n+$/, '');
  const titleOf = (h, short = false, item = false) => {
    ctx.cur = h;
    const todo = h.todo && o.todo ? `{\\bfseries\\sffamily ${through(ctx, 'plain-text', h.todo)}} ` : '';
    const pri = h.priority && o.pri ? `\\framebox{\\#${h.priority}} ` : '';
    const tags = o.tags && !short && h.tags.length ? `\\hfill{}\\textsc{${h.tags.join(':')}}` : '';
    ctx.inShort = short;
    const title = inline(short && h.props?.ALT_TITLE ? h.props.ALT_TITLE : h.title, ctx);
    ctx.inShort = false;
    const fn = o.v['org-latex-format-headline-function'];
    if (fn.fn) {
      const args = headArgs(h, ctx, false, title);
      if (short) args[4] = null;
      const r = ctx.lisp.call(fn, ...args, ctx.lisp.info());
      return typeof r === 'string' ? (item && r[0] === '[' ? `\\relax ${r}` : r) : r === null ? (item ? '' : 'nil') : ctx.lisp.typed('stringp', r); // Emacs writes nil where the function gives nothing
    }
    return `${todo}${pri}${title}${tags}`;
  };
  const sectionText = (h) => { const t = sectionOf(h); return t === '' || !ctx.filters ? t : ended(through(ctx, 'section', t)); };
  const sectionOf = (h) => {
    ctx.cur = h;
    let body = h.lines;
    let k = 0;
    const planning = [];
    if (body[k] && /^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(body[k])) { planning.push(body[k]); k++; }
    let props = [];
    if (body[k] && /^[ \t]*:PROPERTIES:[ \t]*$/i.test(body[k])) { const from = k + 1; while (k < body.length && !/^[ \t]*:END:/i.test(body[k])) k++; if (o.prop) props = exportedProperties(body.slice(from, k), o.prop); k++; }
    body = body.slice(k);
    if (props.length) body = ['#+BEGIN_EXPORT latex', `\\begin{verbatim}\n${props.map((p) => ended(through(ctx, 'node-property', `${p}\n`))).join('')}\\end{verbatim}`, '#+END_EXPORT', ...body];
    let out = '';
    if (o.p && planning.length) {
      out += through(ctx, 'planning', planningLatex(planning[0]));
    }
    const els = parseElements(body, ctx);
    if (props.length) els[0].type = 'propdrawer'; // the properties are written as an export block that is an element of its own
    const text = trimEnd(renderElements(els, ctx));
    const blank = k ? 0 : body.findIndex((l) => !isBlank(l));
    return out + (text !== '' ? '\n'.repeat(Math.max(0, blank)) : '') + text + (text !== '' ? '\n' : ''); // a section that exports nothing leaves nothing
  };
  // one function in the class gives the commands for every level: a string, a pair, four strings, or nil for an item of a list
  const chosen = new Map();
  const formsOf = (h, numbered = Boolean(h.isNumbered && !h.unnumbered)) => {
    const fn = levels[0]?.fn ? levels[0] : null;
    if (!fn) return levels[h.depth - 1];
    if (!ctx.lisp.known(fn)) ctx.lisp.typed('listp', fn.fn);
    if (!chosen.has(h)) chosen.set(h, commandForms(ctx.lisp.call(fn, h.depth, numbered || null), ctx));
    return chosen.get(h);
  };
  const sectioned = (h) => !h.low && (levels[0]?.fn ? formsOf(h) !== null : h.depth <= levels.length);
  const headlineLatex = (h) => { const t = headlineText(h); return ctx.filters ? ended(through(ctx, 'headline', t)) : t; };
  const headlineText = (h) => {
    const label = `\\label{${headLabel(h, ctx)}}`;
    const kids = h.archived ? [] : h.children.filter((c) => !c.dropped);
    if (sectioned(h)) {
      const numbered = h.isNumbered && !h.unnumbered;
      const parts = sectionParts(formsOf(h, numbered), numbered);
      if (!parts) return `\n${titleOf(h)}\n`;
      const [open, close] = parts;
      const fn = o.v['org-latex-format-headline-function'].fn;
      const full = titleOf(h);
      const alt = h.props?.ALT_TITLE ? (fn ? titleOf(h, true) : inline(h.props.ALT_TITLE, ctx)) : null;
      const short = alt ?? ((o.notInToc && o.tags && h.tags.length) || (o.f && /\[fn:/.test(h.title)) ? titleOf(h, true) : null);
      const command = short === null || (fn && short === full) ? open : open.replace(/^\\[A-Za-z]+\*?/, (m) => `${m}[${short.replace(/%/g, '%%')}]`);
      let out = `${fillIn(command, full)}\n${label}\n${h.archived ? '' : sectionText(h)}`;
      let run = [];
      const flush = () => { if (run.length) { out += itemList(run); run = []; } };
      for (const c of kids) { if (sectioned(c)) { flush(); out += headlineLatex(c); } else run.push(c); }
      flush();
      return close ? `${out}${close}\n` : out;
    }
    return itemList([h]);
  };
  const itemTitle = (t) => (t.startsWith('\\relax ') ? t : ` ${t}`);
  const itemList = (list) => {
    const env = o.num === true || (typeof o.num === 'number' && list[0].depth <= o.num) ? 'enumerate' : 'itemize'; // numbered headlines make a numbered list
    let out = `\\begin{${env}}\n`;
    for (const c of list) {
      const subs = c.children.filter((x) => !x.dropped);
      out += through(ctx, 'headline', `\\item${itemTitle(titleOf(c, false, true))}\n\\label{${headLabel(c, ctx)}}\n${sectionText(c)}${subs.length ? itemList(subs) : ''}`);
    }
    return `${out}\\end{${env}}\n`;
  };

  const preEls = parseElements(pre, ctx);
  if (preEls.length) preEls[preEls.length - 1].postBlank = 0;
  let content = preEls.length ? through(ctx, 'section', renderElements(preEls, ctx)) : '';
  if (preEls.at(-1)?.bare) content = content.replace(/\n+$/, '\n'); // paragraphs emptied by the <: option leave no blank lines at the end
  const asDocument = !opts.body && opts.subtree !== undefined && opts.subtree !== null && roots.length === 1;
  if (asDocument) {
    // A subtree exported as a document: its headline is the title, so only its text and the headlines below it are written.
    const root = roots[0];
    content += sectionText(root);
    let run = [];
    for (const c of root.children.filter((x) => !x.dropped)) { if (sectioned(c)) { if (run.length) { content += itemList(run); run = []; } content += headlineLatex(c); } else run.push(c); }
    if (run.length) content += itemList(run);
  } else {
    let run = [];
    const flush = () => { if (run.length) { content += itemList(run); run = []; } };
    for (const h of roots) if (!h.dropped) { if (sectioned(h)) { flush(); content += headlineLatex(h); } else run.push(h); }
    flush();
  }
  const bodyText = through(ctx, 'body', content.replace(/\n+$/, '') === '' ? '' : `${content.replace(/\n+$/, '')}\n`);
  if (opts.body) return bodyText;

  const author = o.author === false ? null : (o.authorText ?? o.author) ?? opts.user ?? '';
  const stamp = opts.now ? `${opts.now.toISOString().slice(0, 10)} ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][opts.now.getUTCDay()]} ${opts.now.toISOString().slice(11, 16)}` : '';
  const title = typeof (o.raw?.title ?? o.title) === 'string' ? (o.raw?.title ?? o.title) : '';
  const sub = opts.subtree !== undefined && opts.subtree !== null ? live[0]?.title : null;
  const docTitle = sub ?? title;
  const tocDepth = o.toc === false ? 0 : o.toc === true ? null : o.toc;
  const emailText = o.emailOn ? (o.raw?.email ?? opts.email ?? '') : '';
  const authorLine = o.author === false ? (emailText ? `\\author{${esc(emailText)}}\n` : '') : `\\author{${esc(typeof o.author === 'string' ? o.author : opts.user ?? '')}${emailText ? `\\thanks{${esc(emailText)}}` : ''}}\n`;
  const dateLine = o.date === false ? '\\date{}\n' : typeof o.date === 'string' ? `\\date{${/^[<[]\d{4}-\d\d-\d\d[^>\]]*[>\]]$/.test(o.date) ? fillIn(o.v[`org-latex-${o.date[0] === '<' ? '' : 'in'}active-timestamp-format`], esc(o.date)) : esc(o.date)}}\n` : '\\date{\\today}\n';
  void author;
  const v = o.v;
  const packages = ctx.print ? `${PRINT_FONTS}\\usepackage{graphicx}\n\\usepackage{longtable}\n\\usepackage{wrapfig}\n\\usepackage{rotating}\n\\usepackage[normalem]{ulem}\n\\usepackage{amsmath}\n\\usepackage{amssymb}\n\\usepackage{capt-of}\n\\usepackage{hyperref}\n` : packageLines(v['org-latex-default-packages-alist'], kw.compiler);
  const values = { a: esc(typeof (o.raw?.author ?? o.author) === 'string' ? (o.raw?.author ?? o.author) : opts.user ?? ''), t: esc(docTitle), k: esc(o.keywordList ?? ''), d: esc(o.description ?? ''), c: esc(o.creatorText ?? 'Serita'), L: pdfLanguage(o.keywords.LANGUAGE), l: pdfLanguage(o.keywords.LANGUAGE), s: inline(o.raw?.subtitle ?? o.subtitle ?? '', ctx), D: typeof o.date === 'string' ? inline(o.date, ctx) : '' };
  const template = v['org-latex-hyperref-template'];
  const hyper = template === null ? '' : fillNamed(template, values);
  const lines = [...kw.headers, ...kw.extra].map((x) => `${x}\n`).join('');
  const own = kw.options === null ? theClass[1] : theClass[1].replace(/\\documentclass(?:\[[^\]]*\])?/, () => `\\documentclass${kw.options}`);
  const preamble = withEncoding(v['org-latex-inputenc-alist'], classHeader(own, [['DEFAULT-PACKAGES', packages], ['PACKAGES', packageLines(readForms(opts.packages ?? ''), kw.compiler)], ['EXTRA', `${ctx.print ? PRINT_SETUP : ''}${lines}`]]));
  const sub2 = o.subtitle && sub === null ? fillIn(v['org-latex-subtitle-format'], inline(o.raw?.subtitle ?? o.subtitle, ctx)) : '';
  const apart = v['org-latex-subtitle-separate'];
  return `% Created ${stamp}
% Intended LaTeX compiler: ${kw.compiler}
${preamble}${typeof o.num === 'number' ? `\\setcounter{secnumdepth}{${o.num}}\n` : ''}${authorLine}${dateLine}\\title{${esc(docTitle)}${apart ? '' : sub2}}${apart && sub2 ? `\n${sub2}` : ''}
${hyper}\\begin{document}

${o.title === false || docTitle === '' ? '' : `${fillNamed(v['org-latex-title-command'], values)}\n`}${tocDepth === 0 || v['org-latex-toc-command'] === '' ? '' : `${typeof tocDepth === 'number' ? `\\setcounter{tocdepth}{${tocDepth}}\n` : ''}${v['org-latex-toc-command']}`}${bodyText}${o.creator ? `${esc(o.creatorText ?? 'Serita')}\n` : ''}\\end{document}`;
}
