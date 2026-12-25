// HTML export (C-c C-e h). Written from the observed output of Emacs 30.1 / Org 9.7.11 (conformance v0.1.95: the exh-* fixture) and the Org manual's description
// of export options; no Emacs or Org source was read. The page around the body (head, style, postamble) is our own.
// exportHtml(text, options) returns the HTML for one buffer; `body: true` is the part inside <body>'s content div.

import { ENTITIES } from './entities.js';
import { scanLine } from './links.js';
import { translate } from './dictionary.js';
import { dropSpecialColumn, expandAbbrev, drawerShown, exportedProperties, codeLines, dedent, formatTime, coderefText, ExportError, HEADING, KEYWORD, NUMBER, TS_RE, attrsOf, expandMacros, indentOf, isBlank, isInlineImage, shownImage, brokenLink, expandDocument, resolveFrom, loadDocument, unescapeCode, parseElements, refOf, resolveAttachments, planningParts, withSnippets, elementKind, exportWith, headArgs, LEFT_OUT, filteredObject, through } from './export-common.js';
export { ExportError, exportSettings } from './export-common.js';
import { literalOverPlain, scanEmphasis } from './emphasis.js';
import { fillIn, fillNamed, mathjaxScript } from './export-vars.js';

/** The words before a caption, with their number, in the document's language. */
const numbered = (key, n, ctx) => translate(key, (ctx.o.keywords?.LANGUAGE ?? 'en').trim(), 'html').replace('%d', n);
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const NBSP = '&#xa0;';
/** A planning line, with p:t. */
const planningHtml = (line) => `<p><span class="timestamp-wrapper">${planningParts(line).map(([word, stamp, gap]) => `<span class="timestamp-kwd">${word}:</span> <span class="timestamp">${escapeHtml(stamp)}${gap}</span>`).join(' ')}</span></p>\n`;

/** How a tag without contents ends: " />" in XHTML, ">" in any other kind of HTML. */
const end = (ctx) => (/^xhtml/.test(ctx.o.doctype) ? ' />' : '>');
/** The kinds of document: the DOCTYPE line of each (the public identifiers are those the W3C lists). */
const dtd = (name, address) => `<!DOCTYPE html PUBLIC "-//W3C//DTD ${name}//EN"\n"http://www.w3.org/TR/${address}.dtd">`;
const DOCTYPES = {
  'html4-strict': dtd('HTML 4.01', 'html4/strict'), 'html4-transitional': dtd('HTML 4.01 Transitional', 'html4/loose'), 'html4-frameset': dtd('HTML 4.01 Frameset', 'html4/frameset'),
  'xhtml-strict': dtd('XHTML 1.0 Strict', 'xhtml1/DTD/xhtml1-strict'), 'xhtml-transitional': dtd('XHTML 1.0 Transitional', 'xhtml1/DTD/xhtml1-transitional'), 'xhtml-frameset': dtd('XHTML 1.0 Frameset', 'xhtml1/DTD/xhtml1-frameset'),
  'xhtml-11': dtd('XHTML 1.1', 'xhtml11/DTD/xhtml11'), html5: '<!DOCTYPE html>', xhtml5: '<!DOCTYPE html>',
};
/** Whether blocks and the contents become HTML 5 elements: html5-fancy with an HTML 5 document. */
const isFancy = (o) => (o.htmlOpts['html5-fancy'] ?? o.v['org-html-html5-fancy']) === true && /^x?html5$/i.test(o.doctype);
/** The attributes that make an anchor; org-html-allow-name-attribute-in-anchors gives it a name too. */
const anchor = (id, ctx) => `id="${id}"${ctx.o.v['org-html-allow-name-attribute-in-anchors'] ? ` name="${id}"` : ''}`;
/** The id of an element: that of its #+NAME:, or one of its own that no other element has. */
function elementId(el, key, ctx) {
  if (el.aff?.name) { const t = ctx.targets.get(el.aff.name.toLowerCase()); if (t) return t.id; }
  const n = ((ctx.idSeen ??= new Map()).get(key) ?? 0) + 1;
  ctx.idSeen.set(key, n);
  return refOf(n === 1 ? key : `${key}:${n}`);
}
/** Text in the markup of org-html-text-markup-alist; a kind it does not name stays plain. */
const marked = (kind, inside, ctx) => { const f = ctx.o.v['org-html-text-markup-alist'][{ strike: 'strike-through' }[kind] ?? kind]; return f === undefined ? inside : fillIn(f, inside); };
const EQUATION = /^[ \t]*\\begin\{(?:equation|align|gather|multline|flalign|alignat|eqnarray|displaymath|math)\*?\}/;

// ---- Objects ------------------------------------------------------------------------------------------------------------------

const SPECIALS = [[/^---/, '&#x2014;'], [/^--/, '&#x2013;'], [/^\.\.\./, '&#x2026;']];

/** Plain text of a run (no links or emphasis inside): entities, scripts, special strings, line breaks, timestamps, LaTeX. */
function plain(s, ctx) {
  const o = ctx.o;
  let out = '';
  let i = 0;
  let text = '';
  const flush = () => { if (text) { out += escapeHtml(text); text = ''; } };
  // with filters, the text between two objects goes through the one for plain text, and each object through its own with the spaces after it
  let mark = 0; let kind = null;
  const close = () => { if (ctx.filters && out.length > mark) out = out.slice(0, mark) + through(ctx, 'plain-text', out.slice(mark)); mark = out.length; };
  const is = (k) => { if (ctx.filters) { close(); kind = k; } };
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
    if (c === '\\') {
      if (o.tex && (m = /^\\\((?:[^\\]|\\(?!\)))*\\\)/.exec(rest) ?? /^\\\[(?:[^\\]|\\(?!\]))*\\\]/.exec(rest))) { flush(); is('latex-fragment'); out += escapeHtml(m[0]); i += m[0].length; continue; }
      if (!o.tex && (m = /^\\\((?:[^\\]|\\(?!\)))*\\\)/.exec(rest) ?? /^\\\[(?:[^\\]|\\(?!\]))*\\\]/.exec(rest))) { i += m[0].length; while (s[i] === ' ') i++; continue; }
      if (rest.startsWith('\\\\') && /^\\\\[ \t]*(?:\n|$)/.test(rest)) { flush(); is('line-break'); i += 2; while (s[i] === ' ' || s[i] === '\t') i++; if (!(o.nl && s[i] === '\n')) out += `<br${end(ctx)}`; continue; } // with preserved breaks the line end gives the break
      if (o.e !== false && (m = /^\\(_ +)/.exec(rest)) && ENTITIES[m[1]]) { flush(); is('entity'); out += ENTITIES[m[1]].html; i += m[0].length; continue; }
      if (o.e !== false && (m = /^\\([a-zA-Z]+[0-9]*)(\{\})?/.exec(rest)) && ENTITIES[m[1]] && (m[2] || !/^[a-zA-Z]/.test(s[i + m[0].length] ?? ''))) { flush(); is('entity'); out += ENTITIES[m[1]].html; i += m[0].length; continue; }
      if (o.tex === false && (m = /^\\([a-zA-Z]+)(?:\[[^\][\n{}]*\]|\{[^{}\n]*\})+/.exec(rest)) && !ENTITIES[m[1]]) { i += m[0].length; while (s[i] === ' ') i++; continue; }
      if (rest[1] === '-' && o['-']) { flush(); out += '&#x00ad;'; i += 2; continue; }
    }
    if (c === '$' && o.tex !== undefined && (m = /^\$\$([^$]+?)\$\$/.exec(rest))) { flush(); if (o.tex || o.texVerbatim) is('latex-fragment'); if (o.texVerbatim) out += escapeHtml(m[0]); else if (o.tex) out += escapeHtml(`\\[${m[1]}\\]`); i += m[0].length; if (!o.tex) while (s[i] === ' ') i++; continue; }
    if (c === '$' && o.tex !== undefined && (m = /^\$(?=[^\s$.,;:?!'"-])([^$\n]*?[^\s.,\\$]|[^\s$.,;:?!'"-])\$(?=[\s.,;:?!'")-]|$)/.exec(rest)) && (i === 0 || s[i - 1] !== '$')) {
      flush(); if (o.tex || o.texVerbatim) is('latex-fragment'); if (o.texVerbatim) out += escapeHtml(m[0]); else if (o.tex) out += escapeHtml(`\\(${m[1]}\\)`); i += m[0].length; if (!o.tex) while (s[i] === ' ') i++; continue;
    }
    if (c === '[' && (m = /^\[(?:\d*\/\d*|\d*%)\]/.exec(rest))) { flush(); if (o.stat !== false) { is('statistics-cookie'); out += `<code>${m[0]}</code>`; } i += m[0].length; if (o.stat === false) while (s[i] === ' ') i++; continue; }
    if (c === '<' && (m = /^<%%\(.*?\)>/.exec(rest))) { // a diary expression is a timestamp too
      flush(); is('timestamp'); out += `<span class="timestamp-wrapper"><span class="timestamp">${escapeHtml(m[0])}${/^[ ]*/.exec(rest.slice(m[0].length))[0]}</span></span>`; i += m[0].length; continue;
    }
    if ((c === '<' || c === '[') && (m = TS_RE.exec(rest)) && m.index === 0) {
      let stamp = m[0];
      let tail = rest.slice(m[0].length);
      let range = null;
      const r = /^--(<|\[)(\d{4}-[^>\]]*)(>|\])/.exec(tail);
      if (r && r[1] === m[1]) { range = r[0]; tail = tail.slice(r[0].length); }
      const sp = /^[ ]*/.exec(tail)[0];
      const shown = escapeHtml(stamp) + (range ? `&#x2013;${escapeHtml(range.slice(2))}` : '');
      flush(); is('timestamp');
      out += `<span class="timestamp-wrapper"><span class="timestamp">${shown}${sp}</span></span>`;
      i += m[0].length + (range ? range.length : 0);
      continue;
    }
    if ((c === '_' || c === '^') && i > 0 && !/\s/.test(s[i - 1]) && o['^']) {
      m = /^[_^]\{([^{}]*)\}/.exec(rest);
      if (!m && o['^'] === true) m = /^[_^](\*|[+-]?[\p{L}\p{N}]+(?:[.,][\p{L}\p{N}]+)*)/u.exec(rest);
      if (m) { flush(); is(c === '_' ? 'subscript' : 'superscript'); out += `<${c === '_' ? 'sub' : 'sup'}>${plain(m[1], ctx)}</${c === '_' ? 'sub' : 'sup'}>`; i += m[0].length; continue; }
    }
    if (o['-']) {
      const sp = SPECIALS.find(([re]) => re.test(rest));
      if (sp) { flush(); out += sp[1]; i += /^(-+|\.+)/.exec(rest)[0].length === 3 || sp[1].includes('2014') || sp[1].includes('2026') ? 3 : 2; continue; }
    }
    if (c === 's' && (m = /^src_([^\s[{]+)(?:\[([^\]]*)\])?\{([^}\n]*)\}/.exec(rest)) && (i === 0 || !/[A-Za-z0-9]/.test(s[i - 1]))) {
      flush(); const keep = /:exports\s+(?:code|both)/.test(m[2] ?? ''); if (keep) is('inline-src-block'); if (keep) out += `<code class="src src-${escapeHtml(m[1])}">${escapeHtml(m[3])}</code>`; i += m[0].length; if (!keep) while (s[i] === ' ') i++; continue;
    }
    if (o["'"] && c === "'") { flush(); out += '&rsquo;'; i++; continue; }
    if (o["'"] && c === '"') {
      const prev = i > 0 ? s[i - 1] : '';
      const next = s[i + 1] ?? '';
      if ((prev === '' || /[\s(\[{\-\u2014]/.test(prev)) && next !== '' && !/\s/.test(next)) { flush(); ctx.dq = (ctx.dq ?? 0) + 1; out += '&ldquo;'; i++; continue; }
      if (prev !== '' && !/[\s(\[{]/.test(prev) && (ctx.dq ?? 0) > 0) { flush(); ctx.dq--; out += '&rdquo;'; i++; continue; }
    }
    if (c === '\n' && o.nl) { flush(); out += `<br${end(ctx)}\n`; i++; continue; }
    text += c; i++;
  }
  flush(); close();
  return out;
}

const noteNumber = (ctx, label, def) => {
  const key = label ?? `anon${ctx.notes.length}`;
  let n = ctx.noteIndex.get(key);
  if (n === undefined) { n = ctx.notes.length + 1; ctx.noteIndex.set(key, n); ctx.notes.push({ label, number: n, inline: def }); }
  return n;
};

/** Whether the Org file `href` (as written in a link, seen from the exported file) has a headline with this title. */
function headingIn(ctx, href, title) {
  const got = ctx.o.readFile?.(resolveFrom(ctx.o.base ?? '', href));
  return typeof got === 'string' && got.split('\n').some((x) => /^\*+[ \t]/.test(x) && x.replace(/^\*+[ \t]+/, '').replace(/[ \t]+:[\w@#%:]+:[ \t]*$/, '').trim() === title.trim());
}

function linkHtml(l, text, ctx) {
  if (ctx.inToc) return l.desc !== undefined ? inline(l.desc, ctx) : escapeHtml(l.type === 'fuzzy' ? l.path ?? '' : `${l.type}:${l.path ?? ''}`);
  const type = l.type;
  const withDesc = l.desc !== undefined;
  const path = l.path ?? '';
  if (ctx.lisp) { const own = ctx.lisp.link(type, path, () => (l.desc !== undefined ? inline(l.desc, ctx) : null)); if (own !== null) { ctx.kept = own === ''; return own; } }
  // a description that opens another bracket link is shown as text, with nothing in it made a link
  const render = () => { if (!withDesc) return null; const was = ctx.inDesc; ctx.inDesc = l.desc.includes('[['); try { return inline(l.desc, ctx); } finally { ctx.inDesc = was; } };
  const images = ctx.o.v['org-html-inline-images'];
  const rules = ctx.o.v['org-html-inline-image-rules'];
  const shown = shownImage(rules, l.desc);
  const imgOf = (src) => { const pa = ctx.pAttr ?? {}; return `<img src="${escapeHtml(src)}" alt="${escapeHtml(pa.alt ?? src.replace(/^.*\//, ''))}"${attrString(pa, ['alt'])}${/\.svg$/i.test(src) && !pa.class ? ' class="org-svg"' : ''}${end(ctx)}`; };
  if (type === 'http' || type === 'https' || type === 'ftp') {
    const url = `${type}:${path}`.replace(/ /g, '%20').replace(/"/g, '%22').replace(/\[/g, '%5B').replace(/\]/g, '%5D').replace(/[{}^\\|]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    if (images && !withDesc && isInlineImage(rules, type, path)) return imgOf(url);
    if (images && shown) return `<a href="${escapeHtml(url)}">${imgOf(shown.src)}</a>`;
    return `<a href="${escapeHtml(url)}"${attrString(ctx.pAttr ?? {})}>${withDesc ? render() : escapeHtml(url)}</a>`;
  }
  if (type === 'mailto') { const addr = path.replace(/ /g, '%20'); return `<a href="mailto:${escapeHtml(addr)}">${withDesc ? render() : escapeHtml(`mailto:${addr}`)}</a>`; }
  if (type === 'doi') { const url = `https://doi.org/${path}`; return `<a href="${escapeHtml(url)}">${withDesc ? render() : escapeHtml(url)}</a>`; }
  if (type === 'info') {
    const [manual, node = 'Top'] = path.split('#');
    return `<a href="${escapeHtml(`https://www.gnu.org/software/emacs/manual/html_mono/${manual}.html#${node.replace(/ /g, '-')}`)}">${withDesc ? render() : escapeHtml(path)}</a>`;
  }
  if (type !== 'id' && type !== 'custom-id' && type !== 'fuzzy' && type !== 'file') {
    const url = `${type}:${path}`.replace(/ /g, '%20');
    return `<a href="${escapeHtml(url)}"${attrString(ctx.pAttr ?? {})}>${withDesc ? render() : escapeHtml(type === 'irc' ? path : url)}</a>`;
  }
  if (type === 'file') {
    let href = path.replace(/^file:/, '');
    if (l.search !== undefined && /\.org$/i.test(path)) {
      // a custom id names the place in the other page; a regexp is a reference that cannot be found; anything else is a broken link
      if (/^#./.test(l.search)) href = `${href.replace(/\.org$/i, '.html')}${l.search}`;
      else if (/^\/.+\/$/.test(l.search) || (/^\*./.test(l.search) && headingIn(ctx, href, l.search.slice(1)))) href = `${href.replace(/\.org$/i, '.html')}#MissingReference`;
      else return brokenLink(ctx, `No match for fuzzy expression: ${l.search}`, escapeHtml);
    } else if (l.search !== undefined && l.search !== '') return brokenLink(ctx, `No match for fuzzy expression: ${l.search}`, escapeHtml);
    else if (/\.org$/i.test(href)) href = href.replace(/\.org$/i, '.html');
    if (href.startsWith('//')) href = `file:${href}`; else if (href.startsWith('/')) href = `file://${href}`;
    if (images && !withDesc && isInlineImage(rules, type, href)) return imgOf(href);
    if (images && shown) return `<a href="${escapeHtml(href)}">${imgOf(shown.src)}</a>`;
    return `<a href="${escapeHtml(href)}"${images ? '' : attrString(ctx.pAttr ?? {})}>${withDesc ? render() : escapeHtml(href)}</a>`;
  }
  // internal links
  if (type === 'fuzzy' && /^\(.+\)$/.test(path)) {
    const ref = coderefText(ctx, path);
    if (!ref) return brokenLink(ctx, path, escapeHtml);
    const id = `coderef-${escapeHtml(ref.label)}`;
    return `<a href="#${id}" class="coderef" onmouseover="CodeHighlightOn(this, '${id}');" onmouseout="CodeHighlightOff(this, '${id}');">${withDesc ? render() : escapeHtml(ref.text)}</a>`;
  }
  let target;
  if (type === 'custom-id') target = ctx.byCustomId.get(path);
  else if (type === 'id') target = ctx.byId.get(path);
  else if (type === 'fuzzy') {
    const name = path.startsWith('*') ? path.slice(1) : path;
    if (path.startsWith('*')) target = ctx.byTitle.get(name.trim().toLowerCase());
    else target = ctx.targets.get(name.trim().toLowerCase()) ?? ctx.byTitle.get(name.trim().toLowerCase());
  }
  // an id that differs from a heading's only in case is found by searching the file, so it links to this file
  if (!target && type === 'id' && ctx.byIdFold.has(path.toLowerCase()) && ctx.o.inputFile) return `<a href="${escapeHtml(ctx.o.inputFile.replace(/\.org$/, '.html'))}#ID-${escapeHtml(path)}">${withDesc ? render() : escapeHtml(ctx.o.inputFile)}</a>`;
  if (!target) return brokenLink(ctx, path, escapeHtml);
  if (target.equation && !withDesc) return fillIn(ctx.o.v['org-html-equation-reference-format'], target.id);
  const inner = withDesc ? render() : (target.number ?? 'No description for this link');
  return `<a href="#${target.id}">${inner}</a>`;
}

/** The HTML for a run of text with objects: links, emphasis, footnotes, targets and plain text. */
export function inline(str, ctx) {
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
      if (it.kind === 'snippet') out += it.backend === 'html' ? it.value : '';
      else if (it.kind === 'bracket' || it.kind === 'angle' || it.kind === 'plain') {
        const l = it.kind === 'bracket' ? it : { ...it, desc: undefined };
        out += linkHtml(it.kind === 'bracket' ? l : { type: it.type, path: it.path }, null, ctx);
      } else if (it.kind === 'target') out += `<a ${anchor(ctx.targets.get(it.name.toLowerCase())?.id ?? refOf(it.name), ctx)}></a>`;
      else if (it.kind === 'radio') { const t = ctx.targets.get(it.name.toLowerCase()); out += `<a ${anchor(t?.id ?? refOf(it.name), ctx)}>${plain(it.name, ctx)}</a>`; }
      else if (it.kind === 'radio-link') { const t = ctx.targets.get(it.name.toLowerCase()); out += `<a href="#${t?.id ?? refOf(it.name)}">${plain(s.slice(it.start, it.end), ctx)}</a>`; }
      else if (it.kind === 'footnote') {
        if (!ctx.o.f || ctx.inToc) { pos = it.end; continue; }
        const n = noteNumber(ctx, it.label, it.inline ? it.def : undefined);
        const id = it.label !== undefined && it.label !== null && !/^\d+$/.test(it.label) ? it.label : n; // a numeric label gives way to the number the note got
        const again = (ctx.noteRefs ??= new Set()).has(id); // a later reference to the same note has the number of the note behind it
        ctx.noteRefs.add(id);
        if (ctx.fnEnd?.s === s && ctx.fnEnd.at === it.start) out += ctx.o.v['org-html-footnote-separator'];
        ctx.fnEnd = { s, at: it.end };
        out += fillIn(ctx.o.v['org-html-footnote-format'], `<a ${anchor(`fnr.${id}${again ? `.${n}` : ''}`, ctx)} class="footref" href="#fn.${id}" role="doc-backlink">${n}</a>`);
      }
    } else {
      const body = s.slice(it.inner[0], it.inner[1]);
      if (it.kind === 'verbatim' || it.kind === 'code') out += marked(it.kind, escapeHtml(body), ctx);
      else {
        out += marked(it.kind, inline(body, ctx), ctx);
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

// ---- Rendering elements -------------------------------------------------------------------------------------------------------

const attrString = (a, skip = []) => Object.entries(a).filter(([k]) => !skip.includes(k)).map(([k, v]) => ` ${k}="${escapeHtml(v)}"`).join('');

function renderTable(el, ctx) {
  if (!ctx.o['|']) return null;
  const all = el.rows.map((r) => (/^\|[-+]*\|?$/.test(r) && /^\|-/.test(r) ? 'hline' : r.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())));
  const rows = dropSpecialColumn(all, 'hline');
  // the row that starts with / groups the columns: < starts a group, > ends one, <> does both
  const starts = new Set();
  const groupRow = all.find((r) => r !== 'hline' && r[0] === '/' && r.slice(1).some((c) => /^(?:<|>|<>)$/.test(c)));
  if (groupRow) groupRow.slice(1).forEach((g, j) => { if (g[0] === '<') starts.add(j); if (g.endsWith('>')) starts.add(j + 1); });
  const COOKIE = /^<([lrc])?(\d+)?>$/;
  const isCookie = (r) => r !== 'hline' && r.some((c) => c !== '') && r.every((c) => c === '' || COOKIE.test(c));
  const data = rows.filter((r) => r !== 'hline');
  const cookies = data.filter(isCookie);
  const body = rows.filter((r) => r === 'hline' || !isCookie(r));
  const n = (data.find((r) => !isCookie(r)) ?? []).length; // the width of the first row; a longer row is not given a column of its own
  const align = [];
  for (let j = 0; j < n; j++) {
    let letter = null;
    for (const c of cookies) { const k = COOKIE.exec(c[j] ?? ''); if (k?.[1] && !letter) letter = k[1]; }
    let fields = 0; let numbers = 0;
    for (const r of data) { if (isCookie(r)) continue; fields++; if (NUMBER.test(r[j] ?? '')) numbers++; }
    align.push(letter === 'l' ? 'left' : letter === 'r' ? 'right' : letter === 'c' ? 'center' : fields > 0 && numbers / fields >= 0.5 ? 'right' : 'left');
  }
  // groups: split at rules; a first group followed by a rule is the header
  const groups = [[]];
  for (const r of body) { if (r === 'hline') { if (groups[groups.length - 1].length) groups.push([]); } else groups[groups.length - 1].push(r); }
  if (!groups[groups.length - 1].length) groups.pop();
  const hasHeader = groups.length > 1;
  const v = ctx.o.v;
  const rowHeads = v['org-html-table-use-header-tags-for-first-column'];
  const cell = (c0, tag, j) => {
    const shown = c0 === '' ? '' : inline(c0, ctx);
    const c = shown.trim() === '' ? NBSP : shown;
    const place = v['org-html-table-align-individual-fields'] ? ` class="org-${align[j] ?? 'left'}"` : '';
    const [open, close] = v[tag === 'th' ? 'org-html-table-header-tags' : 'org-html-table-data-tags'];
    if (tag === 'td' && j === 0 && rowHeads) { const [first, last] = v['org-html-table-header-tags']; return through(ctx, 'table-cell', `\n${fillIn(first, 'row', place)}${c}${last}`); }
    return through(ctx, 'table-cell', `\n${tag === 'th' ? fillIn(open, 'col', place) : fillIn(open, place)}${c}${close}`);
  };
  // what a function for the tags of a row gets: the row and its group by number, then whether it starts and ends the group and the table, as Emacs says it
  const place = [];
  body.forEach((r, k) => {
    if (r === 'hline') return;
    const before = body.slice(0, k);
    const group = 1 + before.filter((x, i) => x === 'hline' && before.slice(0, i).some((y) => y !== 'hline') && before[i - 1] !== 'hline').length;
    const edges = [...(body.slice(k + 1).some((x) => x !== 'hline') ? [] : ['bottom']), ...(body[k + 1] === 'hline' ? ['below'] : []), ...(before.some((x) => x !== 'hline') ? [] : ['top']), ...(body[k - 1] === 'hline' ? ['above'] : [])];
    const from = (...names) => { const name = names.find((x) => edges.includes(x)); return name ? edges.slice(edges.indexOf(name)).map((sym) => ({ sym })) : null; };
    place.push([place.length, group, from('top', 'above'), from('bottom', 'below'), edges.join() === 'below,top' ? true : null, edges.join() === 'bottom,above' ? true : null]);
  });
  let rowAt = 0;
  const rowTag = (name, at) => (v[name].fn ? (ctx.lisp.known(v[name]) ? ctx.lisp.text(v[name], ...place[at]) : ctx.lisp.typed('sequencep', v[name].fn)) : v[name]);
  const rowHtml = (r, tag) => { const at = rowAt++; const inside = Array.from({ length: r.length }, (_, j) => cell(r[j] ?? '', tag, j)).join(''); return `${rowTag('org-html-table-row-open-tag', at)}${inside}\n${rowTag('org-html-table-row-close-tag', at)}`; };
  const groupHtml = (g, tag, cellTag) => g.map((r, k) => through(ctx, 'table-row', `${k ? '' : `<${tag}>\n`}${rowHtml(r, cellTag)}\n${k === g.length - 1 ? `</${tag}>\n` : ''}`)).join('\n'); // the tags of a group belong to its first and last row
  const a = attrsOf(el.aff.attr_html);
  const caption = el.aff.caption;
  const id = a.id ? ` id="${escapeHtml(a.id)}"` : el.aff.name ? ` id="${elementId(el, '', ctx)}"` : '';
  let out = `<table${id}${v['org-html-table-default-attributes'].map(([k, x]) => ` ${k}="${a[k] ?? x}"`).join('')}${attrString(a, ['id', ...v['org-html-table-default-attributes'].map(([k]) => k)])}>\n`;
  out += caption ? `<caption class="t-${v['org-html-table-caption-above'] ? 'above' : 'bottom'}"><span class="table-number">${numbered('Table %d:', ++ctx.counters.table, ctx)}</span> ${inline(caption, ctx)}</caption>` : '';
  const columns = [[]];
  align.forEach((x, j) => { if (j && starts.has(j)) columns.push([]); columns[columns.length - 1].push(`<col  class="org-${x}"${end(ctx)}`); });
  out += `\n\n${columns.map((g) => `<colgroup>\n${g.join('\n\n')}\n</colgroup>\n`).join('\n')}`;
  groups.forEach((g, k) => {
    out += k === 0 && hasHeader ? groupHtml(g, 'thead', 'th') : groupHtml(g, 'tbody', 'td');
  });
  return `${ended(out)}</table>`;
}

function renderItems(el, ctx, depth) {
  const first = el.items[0];
  const kind = el.ordered ? 'ol' : /^\s*.+ :: /.test(first.text) || /^.+ ::$/.test(first.text) ? 'dl' : 'ul';
  const la = attrsOf(el.aff?.attr_html);
  let out = `<${kind} class="${escapeHtml(la.class ? `org-${kind} ${la.class}` : `org-${kind}`)}"${attrString(la, ['class'])}>\n`;
  for (const it of el.items) {
    let text = it.text;
    let cls = ''; let box = ''; let value = '';
    let m;
    if ((m = /^\[@(\d+)\][ \t]*/.exec(text))) { value = el.ordered ? ` value="${m[1]}"` : ` id="${m[1]}"`; text = text.slice(m[0].length); }
    if ((m = /^\[([ X-])\][ \t]*/.exec(text))) { cls = m[1] === 'X' ? ' class="on"' : m[1] === '-' ? ' class="trans"' : ' class="off"'; box = ctx.o.v['org-html-checkbox-type'] === 'unicode' ? `&#x${m[1] === 'X' ? 2611 : 2610}; ` : ctx.o.v['org-html-checkbox-type'] === 'html' ? `<input type='checkbox'${m[1] === 'X' ? " checked='checked'" : ''} /> ` : `<code>[${m[1] === ' ' ? NBSP : m[1]}]</code> `; text = text.slice(m[0].length); }
    let term = null;
    if ((m = /^(.*?)[ \t]+::(?:[ \t]+(.*))?$/.exec(text))) { term = m[1]; text = m[2] ?? ''; }
    const strip = it.width;
    const rest = it.lines.map((l) => l.slice(Math.min(indentOf(l), el.base + strip)));
    const bodyLines = [text, ...rest];
    const wasItem = ctx.inItem; ctx.inItem = true; // inside an item an indented star is a bullet
    const els = parseElements(bodyLines, ctx);
    ctx.inItem = wasItem;
    let inner = '';
    els.forEach((e, k) => {
      // the first paragraph of an item goes without <p> only when nothing but a list follows it
      const bare = e.type === 'paragraph' && k === 0 && (els.length === 1 || (els.length === 2 && els[1].type === 'list'));
      const h = bare ? inline(e.lines.map((l) => l.trim()).join('\n') + (ctx.o.nl || ctx.filters ? '\n' : ''), ctx).replace(ctx.filters ? /\n$/ : /$^/, '') : renderElement(e, ctx, els, k);
      if (h === null && ctx.filters) return;
      inner += (inner && !inner.endsWith('\n') ? '\n' : '') + through(ctx, elementKind(e), `${h}\n${'\n'.repeat(e.postBlank)}`).replace(bare ? /\n+$/ : /$^/, '');
    });
    inner = inner.replace(/\s+$/, '');
    const pb = it.post ? '\n'.repeat(it.post) : '';
    out += through(ctx, 'item', kind === 'dl' ? `<dt${cls}>${box}${term !== null ? inline(term, ctx) : '(no term)'}</dt><dd>${inner}</dd>\n${pb}` : `<li${term !== null ? ` id="${ctx.filters ? inline(term, ctx) : escapeHtml(term)}"` : ''}${cls}${value}>${box}${inner}</li>\n${pb}`);
  }
  return `${ctx.filters ? ended(out) : out}</${kind}>`;
}
/** A text that ends in a line break: what a filter gives may not. */
const ended = (t) => (t === '' ? t : `${t.replace(/\n+$/, '')}\n`);

function srcCode(lines, args, ctx, kind = 'src') {
  const code = codeLines(lines, args, ctx.codeState, kind);
  const width = Math.max(0, ...code.map((l) => (l.no === null ? 0 : String(l.no).length)));
  return code.map((l) => {
    const wrap = ctx.o.v['org-html-wrap-src-lines'];
    const shown = l.label !== null && !l.removed ? l.text.slice(0, l.text.length - l.label.length - 2).trimEnd() : l.text;
    const code = wrap ? `<code${l.no !== null ? ` data-ox-html-linenr="${l.no}"` : ''}>${escapeHtml(wrap && l.label !== null ? shown.trimEnd() : l.text)}</code>${l.label !== null && !l.removed ? ` (${escapeHtml(l.label)})` : ''}` : escapeHtml(l.text);
    const inner = (l.no !== null ? `<span class="linenr">${String(l.no).padStart(width)}: </span>` : '') + code;
    return l.label !== null ? `<span id="coderef-${escapeHtml(l.label)}" class="coderef-off">${inner}</span>` : inner;
  }).join('\n') + '\n';
}

/** Code in a text box to edit it in the page (#+ATTR_HTML: :textarea t): 80 columns and as many rows as the code has lines, or :width and :height. */
function textArea(body, el) {
  const a = attrsOf(el.aff.attr_html);
  return a.textarea ? `<p>\n<textarea cols="${escapeHtml(a.width ?? '80')}" rows="${escapeHtml(a.height ?? String(body.length))}">\n${escapeHtml(body.join('\n'))}</textarea>\n</p>` : null;
}

function renderBlock(el, ctx, siblings, k) {
  const { kind, args } = el;
  const body = /^(src|example|export)$/.test(el.kind) ? el.lines.map(unescapeCode) : el.lines;
  const sub = (lines) => renderElements(parseElements(lines, ctx), ctx);
  if (kind === 'src') {
    const lang = args.split(/\s+/)[0];
    const exp = /:exports\s+(\S+)/.exec(args)?.[1] ?? 'code';
    const resultsEl = siblings[k + 1]?.aff?.results ? siblings[k + 1] : null;
    let out = '';
    if (exp === 'code' || exp === 'both') {
      const id = el.aff.name ? ` id="${elementId(el, '', ctx)}"` : '';
      const cap = el.aff.caption ? `<label class="org-src-name"><span class="listing-number">${numbered('Listing %d:', ++ctx.counters.listing, ctx)} </span>${inline(el.aff.caption, ctx)}</label>` : '';
      out += textArea(body, el) ?? `<div class="org-src-container">\n${cap}<pre class="src src-${lang ? escapeHtml(lang) : 'nil'}${id ? '' : ''}"${id}>${srcCode(body, args, ctx)}</pre>\n</div>`;
    }
    if (resultsEl && (exp === 'both' || exp === 'results')) { resultsEl.keep = true; }
    return out === '' ? null : out;
  }
  if (kind === 'example') return textArea(body, el) ?? `<pre class="example" id="${elementId(el, `ex:${body.join('\n')}`, ctx)}">\n${body.length ? srcCode(body, args, ctx, 'example') : '\n'}</pre>`;
  const filled = () => { const t = sub(body); return t.trim() === '' && (!ctx.filters || body.every(isBlank)) ? 'nil' : t; };
  if (kind === 'quote') return `<blockquote${attrString(attrsOf(el.aff.attr_html))}>\n${filled()}</blockquote>`;
  if (kind === 'center') return `<div class="org-center">\n${filled()}</div>`;
  if (kind === 'verse') return `<p class="verse">\n${body.map((l) => inline(l.replace(/^[ ]+/, (sp) => '\u0001'.repeat(sp.length)), ctx).replace(/\u0001/g, NBSP) + `<br${end(ctx)}`).join('\n')}\n</p>`;
  if (kind === 'export') return /^html$/i.test(args) ? body.join('\n') : null;
  if (kind === 'comment') return null;
  const sa = attrsOf(el.aff.attr_html);
  const spId = sa.id ? escapeHtml(sa.id) : elementId(el, `sp:${kind}:${body.join('\n')}`, ctx);
  if (isFancy(ctx.o) && ctx.o.v['org-html-html5-elements'].includes(kind)) return `<${kind}${sa.class ? ` class="${escapeHtml(sa.class)}"` : ''} id="${spId}"${attrString(sa, ['class', 'id'])}>\n${sub(body)}</${kind}>`;
  return `<div class="${escapeHtml(sa.class ? `${sa.class} ${kind}` : kind)}" id="${spId}"${attrString(sa, ['class', 'id'])}>\n${sub(body)}\n</div>`;
}

function renderElement(el, ctx, siblings = [], k = 0) {
  switch (el.type) {
    case 'paragraph': {
      const text = dedent(el.lines).join('\n');
      const a = attrsOf(el.aff.attr_html);
      // a paragraph that is only an image link is a figure
      const only = scanLine(text.trim()).filter((o) => o.kind === 'bracket');
      if (only.length === 1 && only[0].start === 0 && only[0].end === text.trim().length) {
        const l = only[0];
        const rules = ctx.o.v['org-html-inline-image-rules'];
        const shown = shownImage(rules, l.desc)?.src ?? null; // a link that shows an image is a figure too
        const isImg = (shown !== null && ctx.o.v['org-html-inline-images']) || (l.desc === undefined && isInlineImage(rules, l.type, l.path));
        if (isImg) {
          const to = l.type === 'file' ? l.path : `${l.type}:${l.path}`;
          const src = shown ?? to;
          const alt = a.alt ?? src.replace(/^.*\//, '');
          const image = !ctx.o.v['org-html-inline-images'] ? `<a href="${escapeHtml(src)}"${attrString(a)}>${escapeHtml(src)}</a>` : `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"${attrString(a, ['alt'])}${/\.svg$/i.test(src) && !a.class ? ' class="org-svg"' : ''}${end(ctx)}`;
          const img = shown === null ? image : `<a href="${escapeHtml(to)}">${image}</a>`;
          const cap = el.aff.caption ? `<p><span class="figure-number">${numbered('Figure %d:', ++ctx.counters.figure, ctx)} </span>${inline(el.aff.caption, ctx)}</p>\n` : '';
          const figId = elementId(el, `fig:${src}`, ctx);
          if (isFancy(ctx.o)) return `\n<figure id="${figId}">\n${img}\n${cap ? `\n${cap.replace(/^<p>/, '<figcaption>').replace(/<\/p>\n$/, '</figcaption>\n')}` : ''}</figure>`;
          return `\n<div id="${figId}" class="figure">\n<p>${img}${ctx.o.nl ? `<br${end(ctx)}` : ''}\n</p>\n${cap}</div>`;
        }
      }
      ctx.pAttr = a;
      const whole = ctx.o.nl || ctx.filters; // the line break at the end is part of the last text
      const body = inline(whole ? `${text}\n` : text, ctx);
      ctx.pAttr = null;
      return `<p${attrString(a)}>\n${body}${whole ? '' : '\n'}</p>`;
    }
    case 'list': return renderItems(el, ctx, 0);
    case 'inlinetask': { const plan = planningParts(el.lines[0]).length; const inner = `${plan && ctx.o.p ? through(ctx, 'planning', planningHtml(el.lines[0])) : ''}${renderElements(parseElements(plan ? el.lines.slice(1) : el.lines, ctx), ctx)}`.replace(/\n+$/, ''); const fn = ctx.o.v['org-html-format-inlinetask-function']; if (fn.fn) return ctx.lisp.text(fn, ...headArgs(el.head, ctx, false, inline(el.head.title, ctx)), inner ? `${inner}\n` : null, ctx.lisp.info()).replace(/\n+$/, '') || LEFT_OUT; return `<div class="inlinetask">\n<b>${ctx.titleHtml(el.head)}</b><br />\n${inner ? `${inner}\n` : ''}</div>`; }
    // an open clock ends in nil: org-html-clock prints its missing duration (conformance 0.1.246)
    case 'clock': return !ctx.o.c ? null : `<p>\n<span class="timestamp-wrapper">\n<span class="timestamp-kwd">CLOCK:</span> <span class="timestamp">${el.duration ? `${escapeHtml(el.stamp)} </span> <span class="timestamp">(${el.duration})</span>` : `${escapeHtml(el.stamp)}</span>nil`}\n</span>\n</p>`;
    case 'table': return renderTable(el, ctx);
    case 'block': return renderBlock(el, ctx, siblings, k);
    case 'fixed': if (!ctx.o[':'] && !el.keep) return null; return el.keep || !siblings[k - 1]?.aff?.results && !el.aff.results ? `<pre class="example">\n${el.lines.map(escapeHtml).join('\n')}\n</pre>${el.keep || k === siblings.length - 1 ? '' : '\n'}` : (el.keep ? `<pre class="example">\n${el.lines.map(escapeHtml).join('\n')}\n</pre>` : null);
    case 'propdrawer': return el.lines.join('\n');
    case 'drawer': { if (!drawerShown(el.name, ctx.o)) return null; let inner = renderElements(parseElements(el.lines, ctx), ctx).replace(/\n+$/, ''); const fn = ctx.o.v['org-html-format-drawer-function']; if (fn.fn) inner = ctx.lisp.text(fn, el.name, inner === '' ? null : `${inner}\n`).replace(/\n+$/, ''); return inner === '' ? null : inner; }
    case 'hr': return `<hr${end(ctx)}`;
    case 'latex-env': { if (!ctx.o.tex) return null; if (ctx.o.texVerbatim) return escapeHtml(el.lines.join('\n')); ctx.formulas = true; const t = el.aff.name && EQUATION.test(el.lines[0]) ? ctx.targets.get(el.aff.name.toLowerCase()) : null; return (t ? [el.lines[0], `\\label{${t.id}}`, ...el.lines.slice(1)] : el.lines).join('\n'); }
    case 'keyword': return el.key === 'html' ? el.value : null;
    default: return null;
  }
}

/** Renders a list of elements: each followed by a newline and its blank lines. A results element is kept only when its source block says so. */
export function renderElements(els, ctx) {
  let out = '';
  els.forEach((el, k) => {
    if (el.aff?.results) { if (!el.keep) return; }
    if (el.type === 'fndef') { ctx.defs.set(el.label, el); return; }
    const h = renderElement(el, ctx, els, k);
    if (h === LEFT_OUT) return;
    if (h === null) { if (out) out += (el.type === 'comment' && els[k - 1]?.type === 'fixed' && !out.endsWith('\n\n') ? '\n' : '') + '\n'.repeat(el.postBlank); return; }
    out += through(ctx, elementKind(el), `${h}\n${'\n'.repeat(el.postBlank)}`);
  });
  if (ctx.filters && out) out = out.replace(/\n*$/, '\n'); // what a filter gives may end in no line break or in several
  // definitions that end a section leave no blank line behind
  return els.length && els[els.length - 1].type === 'fndef' ? out.replace(/\n+$/, '\n') : out;
}

// ---- The document -------------------------------------------------------------------------------------------------------------

/** @param {string} text @param {{ body?: boolean, subtree?: number | null, visible?: Set<number> | null, user?: string, now?: Date, name?: string }} [opts] */
/** The page set-up that makes a browser's Print to PDF number the pages and put page numbers in the table of contents (paged.js reads it). */
export const PRINT_STYLE = `<style>
#text-table-of-contents li { break-inside: auto; page-break-inside: auto }
@page { size: Letter; margin: 0.6in; @bottom-center { content: counter(page) " / " counter(pages); font-size: 9pt } }
html { font-size: 70% }
#text-table-of-contents a { display: flex; border-bottom: 1px dotted #999; margin-top: 2px; text-decoration: none; color: inherit }
#text-table-of-contents a::after { content: target-counter(attr(href url), page); margin-left: auto; padding-left: 1em }
#text-table-of-contents ul { list-style: none }
#table-of-contents { break-after: page }
pre { white-space: pre-wrap; overflow: visible }
</style>`;

/** The #+HTML_HEAD and #+HTML_HEAD_EXTRA lines of a buffer, each kept as written; lines inside a block (an example that shows them) are text, not keywords. */
function headLines(text, key) {
  const out = [];
  let block = null;
  for (const line of text.split('\n')) {
    const b = /^[ \t]*#\+(begin|end)_(\S+)/i.exec(line);
    if (b) { if (block === null && /^begin$/i.test(b[1])) block = b[2].toLowerCase(); else if (block !== null && /^end$/i.test(b[1]) && b[2].toLowerCase() === block) block = null; continue; }
    if (block !== null) continue;
    const m = new RegExp(`^[ \\t]*#\\+${key}:[ \\t]?(.*)$`, 'i').exec(line);
    if (m) out.push(m[1]);
  }
  return out;
}

export const exportHtml = (text, opts = {}) => exportWith('html', text, opts, htmlDocument);
function htmlDocument(text, opts) {
  const { o, ctx, pre, roots, live } = loadDocument(text, { ...opts, backend: 'html' });
  ctx.lisp.document({ o, vars: o.v, render: (t) => inline(t, ctx), user: opts.user, email: opts.email, body: opts.body });
  o.doctype = (o.keywords.HTML_DOCTYPE ?? '').trim() || o.v['org-html-doctype'];
  const topLevel = o.v['org-html-toplevel-hlevel'];
  // a named table, listing or figure with a caption is linked by its number
  {
    if (o.v['org-html-prefer-user-labels']) {
      for (const h of live) if (h.props.ID && !h.props.CUSTOM_ID) { h.id = `ID-${h.props.ID}`; for (const map of [ctx.byId, ctx.byTitle]) for (const e of map.values()) if (e.ref === h.ref) e.id = h.id; }
      for (const lns of [pre, ...live.map((h) => h.lines)]) {
        for (const e of parseElements(lns, ctx)) if (e.aff?.name && ctx.targets.has(e.aff.name.toLowerCase())) ctx.targets.get(e.aff.name.toLowerCase()).id = escapeHtml(e.aff.name);
        for (const l of lns) for (const t of scanLine(l)) if (t.kind === 'target') ctx.targets.get(t.name.toLowerCase()).id = escapeHtml(t.name);
      }
    }
    const count = { table: 0, listing: 0, figure: 0, special: 0, example: 0 };
    for (const lns of [pre, ...live.map((h) => h.lines)]) {
      for (const e of parseElements(lns, ctx)) {
        let kind = null;
        if (e.type === 'table') kind = 'table';
        else if (e.type === 'block' && e.kind === 'src') kind = 'listing';
        else if (e.type === 'block' && e.kind === 'example') kind = 'example';
        else if (e.type === 'block' && !/^(?:export|comment|quote|center|verse)$/.test(e.kind)) kind = 'special';
        else if (e.type === 'latex-env' && e.aff?.name && EQUATION.test(e.lines[0])) { const t = ctx.targets.get(e.aff.name.toLowerCase()); if (t) t.equation = true; }
        else if (e.type === 'paragraph' && e.aff?.caption) {
          const t = e.lines.join('\n').trim();
          const only = scanLine(t).filter((x) => x.kind === 'bracket');
          const l = only[0];
          if (only.length === 1 && l.start === 0 && l.end === t.length && l.desc === undefined && isInlineImage(o.v['org-html-inline-image-rules'], l.type, l.path)) kind = 'figure';
        }
        if (kind && e.aff?.caption) {
          const n = ++count[kind];
          const target = e.aff.name ? ctx.targets.get(e.aff.name.toLowerCase()) : null;
          if (target) target.number = String(n);
        }
      }
    }
  }
  const ownProps = (els) => { if (ctx.propLines) els[0].type = 'propdrawer'; ctx.propLines = false; return els; }; // the properties are written as an export block that is an element of its own
  const sectionHtml = (lns, h) => {
    ctx.cur = h ?? null;
    let body = lns;
    if (h) {
      // planning line and property drawer come first
      let k = 0;
      const planning = [];
      if (body[k] && /^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(body[k])) { planning.push(body[k]); k++; }
      let props = [];
      if (body[k] && /^[ \t]*:PROPERTIES:[ \t]*$/i.test(body[k])) { const from = k + 1; while (k < body.length && !/^[ \t]*:END:/i.test(body[k])) k++; if (o.prop) props = exportedProperties(body.slice(from, k), o.prop); k++; }
      body = body.slice(k);
      if (props.length) body = ['#+BEGIN_EXPORT html', `<pre class="example">\n${props.map((p) => through(ctx, 'node-property', `${escapeHtml(p)}\n`)).map(ended).join('')}</pre>`, '#+END_EXPORT', ...body];
      ctx.propLines = props.length > 0;
      if (o.p && planning.length) {
        return through(ctx, 'planning', planningHtml(planning[0])) + renderElements(ownProps(parseElements(body, ctx)), ctx);
      }
    }
    const els = h ? ownProps(parseElements(body, ctx)) : parseElements(body, ctx);
    if (h && els.length) els[els.length - 1].postBlank = 0; // the blank lines at the end of a section are not its text
    return renderElements(els, ctx);
  };

  const word = (t) => through(ctx, 'plain-text', escapeHtml(t));
  const titleHtml = (h, toc = false, plain = false) => {
    ctx.cur = h;
    const todo = h.todo && o.todo ? `<span class="${o.doneKw.includes(h.todo) ? 'done' : 'todo'} ${escapeHtml((toc ? '' : o.v['org-html-todo-kwd-class-prefix']) + (ctx.filters ? word(h.todo).replace(/[^A-Za-z0-9_]/g, '_') : h.todo))}">${ctx.filters ? word(h.todo) : escapeHtml(h.todo)}</span> ` : '';
    const pri = h.priority && o.pri ? `<span class="priority">[${escapeHtml(h.priority)}]</span> ` : '';
    const tags = o.tags && !(toc && o.notInToc) && h.tags.length ? `${NBSP}${NBSP}${NBSP}<span class="tag">${h.tags.map((t) => `<span class="${escapeHtml((toc ? '' : o.v['org-html-tag-class-prefix']) + t)}">${escapeHtml(t)}</span>`).join(NBSP)}</span>` : '';
    ctx.inToc = toc;
    const title = inline(toc && h.props?.ALT_TITLE ? h.props.ALT_TITLE : h.title, ctx);
    ctx.inToc = false;
    const fn = o.v['org-html-format-headline-function'];
    const args = fn.fn && !plain ? headArgs(h, ctx, false, title) : null;
    if (args && toc && o.notInToc) args[4] = null;
    const all = args ? ctx.lisp.text(fn, ...args, toc ? { sym: ':section-number' } : ctx.lisp.info()) : `${todo}${pri}${title}${tags}`;
    return !toc && !plain && o.v['org-html-self-link-headlines'] ? `<a href="#${h.id}">${all}</a>` : all;
  };

  ctx.titleHtml = (h) => { const cur = ctx.cur; const t = titleHtml(h, false, true); ctx.cur = cur; return t; };
  const topContainer = (o.keywords.HTML_CONTAINER ?? '').trim() || o.v['org-html-container-element'];
  const fancy = isFancy(o);
  const lang = (o.keywords.LANGUAGE ?? 'en').trim();
  const T = (k) => translate(k, lang, 'html');
  const numberOf = (h) => (h.isNumbered ? `<span class="section-number-${h.depth + topLevel - 1}">${h.number}.</span> ` : '');
  const headlineHtml = (h) => { const t = headlineText(h); return t === null ? null : through(ctx, 'headline', t); };
  const headlineText = (h) => {
    const lvl = h.depth + topLevel - 1;
    const container = h.depth === 1 ? topContainer : 'div'; // only the outermost sections take it (conformance 0.1.220)
    if (h.archived) return `<${container} id="outline-container-${h.id}" class="outline-${lvl}">\n<h${lvl} id="${h.id}">${numberOf(h)}${titleHtml(h)}</h${lvl}>\n</${container}>\n`;
    const kids = h.children.filter((c) => !c.dropped);
    const textHtml = sectionHtml(h.lines, h);
    const numSpan = numberOf(h);
    if (h.low) return null;
    const lowKids = kids.filter((c) => c.low);
    const highKids = kids.filter((c) => !c.low);
    const hasText = h.lines.some((l) => !isBlank(l)) && !(textHtml === '' && !kids.length);
    const tid = h.props.CUSTOM_ID ? h.props.CUSTOM_ID : h.numPath ? h.numPath.join('-') : h.id;
    let out = `<${container} id="outline-container-${h.id}" class="outline-${lvl}">\n<h${lvl} id="${h.id}">${numSpan}${titleHtml(h)}</h${lvl}>\n`;
    const lowHtml = lowKids.length ? lowList(lowKids, h.numPath ? h.numPath.join('-') : h.id, lvl) : '';
    if (h.lines.some((l) => !isBlank(l)) || kids.length) out += through(ctx, 'section', `<div class="outline-text-${lvl}" id="text-${tid}">\n${textHtml}</div>\n`);
    out += lowHtml;
    for (const c of highKids) out += headlineHtml(c);
    return `${ctx.filters ? ended(out) : out}</${container}>\n`;
  };
  const lowList = (list, parentTid, parentLvl) => {
    const tag = o.num === true || (typeof o.num === 'number' && list[0].depth <= o.num) ? 'ol' : 'ul'; // numbered headlines make a numbered list
    let out = `<${tag} class="org-${tag}">\n`;
    list.filter((x) => !x.dropped).forEach((c, k) => {
      const own = sectionHtml(c.lines, c).replace(/\s+$/, '');
      const subs = c.children.filter((x) => !x.dropped);
      const tid = `${parentTid}-${k + 1}`;
      out += through(ctx, 'headline', `<li><a ${anchor(c.id, ctx)}></a>${titleHtml(c)}<br${end(ctx)}${own ? `\n<div class="outline-text-${parentLvl + 1}" id="text-${tid}">\n${own}\n</div>\n` : subs.length ? '\n' : ''}${subs.length ? lowList(subs, tid, parentLvl + 1) : ''}</li>\n`);
    });
    return `${out}</${tag}>\n`;
  };

  // table of contents
  const tocDepth = o.toc === false ? 0 : o.toc === true ? o.H : Math.min(o.toc, o.H);
  const tocList = (list, parent) => {
    const items = list.filter((h) => !h.dropped && h.depth <= tocDepth && !h.low && !h.notoc);
    if (!items.length) return '';
    let out = '<ul>\n';
    for (const h of items) {
      const sub = h.archived ? '' : tocList(h.children, h.depth);
      let li = `<li><a href="#${h.id}">${h.isNumbered ? `${h.number}. ` : ''}${titleHtml(h, true)}</a>${sub ? `\n${sub}</li>\n` : '</li>\n'}`;
      // a skipped level is an empty item holding a list
      for (let d = h.depth - 1; d > parent; d--) li = `<li>\n<ul>\n${li}</ul>\n</li>\n`;
      out += li;
    }
    return `${out}</ul>\n`;
  };
  let toc = '';
  if (tocDepth > 0) {
    const list = tocList(roots, 0);
    if (list) toc = `<${fancy ? 'nav' : 'div'} id="table-of-contents" role="doc-toc">\n<h${topLevel}>${T('Table of Contents')}</h${topLevel}>\n<div id="text-table-of-contents" role="doc-toc">\n${list.replace(/\n$/, '')}\n</div>\n</${fancy ? 'nav' : 'div'}>\n`;
  }

  // content: the text before the first headline, then the headlines
  const preEls = parseElements(pre, ctx);
  if (preEls.length) preEls[preEls.length - 1].postBlank = 0;
  let content = preEls.length ? through(ctx, 'section', renderElements(preEls, ctx)) : '';
  for (const h of roots) if (!h.dropped) content += headlineHtml(h) ?? '';
  // footnote definitions are rendered after the references are known
  const defHtml = (n) => {
    const def = ctx.defs.get(n.label ?? '');
    if (n.inline !== undefined) return `<p class="footpara">${inline(n.inline, ctx)}</p>`;
    if (!def) return `<p class="footpara">${NBSP}</p>`;
    const els = parseElements(def.lines, ctx);
    return els.map((e) => { const whole = ctx.o.nl || ctx.filters; const t = e.type === 'paragraph' ? `<p class="footpara">\n${inline(e.lines.map((l) => l.trim()).join('\n') + (whole ? '\n' : ''), ctx)}${whole ? '' : '\n'}</p>` : renderElement(e, ctx, els, 0); return ctx.filters && t !== null ? through(ctx, elementKind(e), `${t}\n`).replace(/\n+$/, '') : t; }).map((x, i) => x + (i < els.length - 1 ? '\n'.repeat(els[i].postBlank ?? 0) : '')).join('\n');
  };
  let notes = '';
  if (ctx.notes.length && o.f) {
    const defs = [];
    for (let k = 0; k < ctx.notes.length; k++) { const n = ctx.notes[k]; const id = n.label !== undefined && n.label !== null && !/^\d+$/.test(n.label) ? n.label : n.number; defs.push(`<div class="footdef">${fillIn(o.v['org-html-footnote-format'], `<a ${anchor(`fn.${id}`, ctx)} class="footnum" href="#fnr.${id}" role="doc-backlink">${n.number}</a>`)} <div class="footpara" role="doc-footnote">${defHtml(n)}</div></div>`); }
    notes = fillIn(o.v['org-html-footnotes-section'], T('Footnotes'), `\n${defs.join('\n\n')}\n\n`);
  }
  if (opts.subtree !== undefined && opts.subtree !== null) content = content.replace(/\n<\/p>\n(<\/div>\n<\/div>\n)$/, '</p>\n$1');
  const trimmed = content === '' ? '' : `${content.replace(/\n+$/, '')}\n`;
  const inner = through(ctx, 'body', `${toc}${trimmed}${notes}`);
  if (opts.body) return inner;
  return page(inner, o, opts, text, ctx);
}

// The page draws formulas with MathJax when it is online; without it the LaTeX shows as written.

/** The meta tags of org-html-meta-tags: a list of (LABEL IDENTITY CONTENT), or a function that gives one. */
function ownTags(value, ctx) {
  const notList = (x) => ctx.lisp.typed('listp', x);
  if (value.fn && !ctx.lisp.known(value)) notList(value.fn);
  const tags = value.fn ? ctx.lisp.call(value, ctx.lisp.info()) : value.tags;
  if (tags !== null && !Array.isArray(tags)) notList(tags);
  return (tags ?? []).map((t) => { if (!Array.isArray(t)) notList(t); const [label, id, content] = t; return `<meta ${label}="${id}" content="${escapeHtml(content ?? '')}" />\n`; }).join('');
}

function page(inner, o, opts, text, ctx) {
  const lang = (o.keywords.LANGUAGE ?? 'en').trim();
  const fancy = isFancy(o);
  const T = (k) => translate(k, (o.keywords.LANGUAGE ?? 'en').trim(), 'html');
  const title = typeof o.title === 'string' ? o.title : '';
  const author = o.author ?? opts.user ?? '';
  const v = o.v;
  const when = (d) => formatTime(v['org-html-metadata-timestamp-format'], d);
  const lone = /^[<[](\d{4})-(\d\d)-(\d\d)(?:[^\d>\]]*(\d{1,2}):(\d\d))?[^>\]]*[>\]]$/.exec(typeof o.date === 'string' ? o.date.trim() : ''); // a lone timestamp is written as the setting says
  const date = lone ? when(new Date(+lone[1], lone[2] - 1, +lone[3], +(lone[4] ?? 0), +(lone[5] ?? 0))) : typeof o.date === 'string' ? o.date : '';
  const stamp = opts.now ? when(opts.now) : '';
  const email = o.email || opts.email || '';
  const mail = email ? `<a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>` : '';
  const say = (x) => inline(x, ctx);
  const style = o.htmlOpts['html-style'] === false || (o.htmlOpts['html-style'] === undefined && !v['org-html-head-include-default-style']) ? '' : `<style type="text/css">
body { font-family: sans-serif; line-height: 1.5; }
#content { margin: auto; padding: 0 1em; max-width: 60em; }
img { max-width: 100%; }
.title, .figure p, .org-center { text-align: center; }
.org-left { text-align: left; }
.org-right { text-align: right; }
.figure { padding: 1em; }
.todo, .done, .priority, .tag { font-family: monospace; }
.todo { color: red; }
.done { color: green; }
.priority { color: orange; }
.tag { padding: 2px; font-size: 80%; font-weight: normal; background: #eee; }
.timestamp { color: rgb(190, 190, 190); }
.timestamp-kwd { color: cadetblue; }
.underline { text-decoration: underline; }
pre { overflow: auto; padding: 8pt; border: 1px solid #e6e6e6; border-radius: 3px; background: #f2f2f2; font-family: monospace; }
table { border-collapse: collapse; }
tr > * { vertical-align: top; }
dt { font-weight: bold; }
.footdef { margin-bottom: 1em; }
.footpara { display: inline; }
</style>`;
  // Emacs builds the head from org-html-head (the setting, or the #+HTML_HEAD lines instead of it) and then #+HTML_HEAD_EXTRA.
  const print = opts.print || o.print;
  if (print && typeof opts.pagedJs !== 'string') throw new ExportError('Printing needs the paged.js script (opts.pagedJs)');
  const keyHead = headLines(text, 'HTML_HEAD');
  const head = [keyHead.length ? keyHead.join('\n') : (opts.head ?? ''), headLines(text, 'HTML_HEAD_EXTRA').length ? headLines(text, 'HTML_HEAD_EXTRA').join('\n') : v['org-html-head-extra']].filter((x) => x.trim() !== '');
  const headBlock = [...(print ? [`<script>${opts.pagedJs.replace(/<\/script/gi, '<\\/script')}</script>`, PRINT_STYLE] : []), ...head].join('\n');
  const checker = v['org-html-validation-link'];
  const validate = o.htmlOpts['html-validation-link'] === false ? '' : typeof checker === 'string' ? checker : checker === true || o.htmlOpts['html-validation-link'] === true ? `<a href="https://validator.w3.org/check?uri=referer">${T('Validate')}</a>` : '';
  const postParts = [
    date ? `<p class="date">${T('Date')}: ${escapeHtml(date)}</p>\n` : '',
    o.author !== false && o.author !== undefined && author ? `<p class="author">${T('Author')}: ${escapeHtml(author)}</p>\n` : '',
    o.emailOn && mail ? `<p class="email">${T('Email')}: ${mail}</p>\n` : '',
    o.creator ? `<p class="creator">${escapeHtml(o.creatorText ?? 'Serita')}</p>\n` : '',
    stamp ? `<p class="date">${T('Created')}: ${stamp}</p>\n` : '',
    validate ? `<p class="validation">${validate}</p>\n` : '', // Emacs shows it by default; an exported page here does not send readers to a third party unless asked
  ].join('');
  // a preamble or postamble of the user's own: %t title, %s subtitle, %a author, %e email, %d date, %c creator, %T now
  const own = (format) => fillNamed(format, { t: escapeHtml(title), s: o.subtitle ? say(o.subtitle) : '', a: escapeHtml(typeof author === 'string' ? author : ''), e: mail, d: escapeHtml(date), c: escapeHtml(o.creatorText ?? 'Serita'), C: opts.modified ? when(opts.modified) : stamp, T: stamp, v: validate });
  // t takes the text for the language from the -format variable
  const formatFor = (list) => (list.find(([l]) => l === lang) ?? list.find(([l]) => l === 'en'))?.[1] ?? '';
  const part = (name, inside) => { const [tag, id] = v['org-html-divs'][name]; return `<${tag} id="${escapeHtml(id)}" class="status">\n${inside}</${tag}>\n`; };
  const block = (value, list) => { const t = own(value === true ? formatFor(list) : value); return t === '' ? '' : `${t}\n`; };
  // a function's string is the block; anything else it gives leaves the block out
  const made = (fn) => { const t = ctx.lisp.call(fn, ctx.lisp.info()); return typeof t === 'string' && t !== '' ? `${t.replace(/\n+$/, '')}\n` : ''; };
  const postFn = v['org-html-postamble']?.fn ? (ctx.lisp.known(v['org-html-postamble']) ? 'call' : 'missing') : null; // a name that has no function counts as t
  const postText = postFn === 'call' ? made(v['org-html-postamble']) : postFn === 'missing' ? block(true, v['org-html-postamble-format']) : v['org-html-postamble'] === 'auto' ? postParts : v['org-html-postamble'] === null ? '' : block(v['org-html-postamble'], v['org-html-postamble-format']);
  const post = o.htmlOpts['html-postamble'] === false || postText === '' ? '' : part('postamble', postText);
  const preFn = v['org-html-preamble']?.fn ? (ctx.lisp.known(v['org-html-preamble']) ? 'call' : 'missing') : null;
  const preText = v['org-html-preamble'] === null || o.htmlOpts['html-preamble'] === false ? '' : preFn === 'call' ? made(v['org-html-preamble']) : preFn === 'missing' ? block(true, v['org-html-preamble-format']) : block(v['org-html-preamble'], v['org-html-preamble-format']);
  const before = preText ? part('preamble', preText) : '';
  const [mainTag, mainId] = v['org-html-divs'].content;
  const subtitle = o.subtitle ? `\n<br${/^xhtml/.test(o.doctype) ? ' />' : '>'}\n<span class="subtitle">${say(o.subtitle)}</span>\n` : '';
  const titleText = title ? say(title) : '';
  const heading = o.title === false || o.title === null && !title ? '' : title ? (fancy ? `<header>\n<h1 class="title">${titleText}${subtitle}</h1>\n</header>` : `<h1 class="title">${titleText}${subtitle}</h1>\n`) : '';
  // #+HTML_LINK_UP and #+HTML_LINK_HOME: a missing one takes the other's address
  const upKey = o.keywords.HTML_LINK_UP?.trim(); const homeKey = o.keywords.HTML_LINK_HOME?.trim();
  const up = upKey ?? (v['org-html-link-up'] || (homeKey ?? '')); const home = homeKey ?? (v['org-html-link-home'] || (upKey ?? ''));
  const homeUp = up === '' && home === '' ? '' : fillIn(v['org-html-home/up-format'], escapeHtml(up || upKey === '' ? up || home : up), escapeHtml(home || homeKey === '' ? home || up : home));
  const code = escapeHtml((o.keywords.LANGUAGE ?? 'en').trim());
  const declared = DOCTYPES[o.doctype] ?? o.doctype;
  const root = o.doctype === 'html5' ? `<html lang="${code}">` : /^xhtml/.test(o.doctype) ? `<html xmlns="http://www.w3.org/1999/xhtml" lang="${code}" xml:lang="${code}">` : '<html>';
  const xml = /^xhtml(?!5)/.test(o.doctype) ? fillIn(v['org-html-xml-declaration'], 'utf-8') : '';
  const view = v['org-html-viewport'].filter(([, x]) => x !== '').map(([k, x]) => `${k}=${x}`).join(', ');
  const meta = (name, content) => (typeof content === 'string' && content ? `<meta name="${name}" content="${escapeHtml(content)}" />\n` : '');
  const metaTags = v['org-html-meta-tags'].usual ? `${meta('author', author)}${meta('description', o.description)}${meta('keywords', o.keywordList)}<meta name="generator" content="Serita" />\n` : ownTags(v['org-html-meta-tags'], ctx);
  return `${xml ? `${xml}\n` : ''}${declared}
${root}
<head>
${/^x?html5$/.test(o.doctype) ? '<meta charset="utf-8" />' : '<meta http-equiv="Content-Type" content="text/html;charset=utf-8" />'}
${view ? `<meta name="viewport" content="${escapeHtml(view)}" />\n` : ''}<title>${escapeHtml(title)}</title>
${metaTags}${style}
${headBlock ? `${headBlock}\n` : ''}${o.tex && (ctx.formulas || /\\[(\[]/.test(inner)) ? `${mathjaxScript(v, headLines(text, 'HTML_MATHJAX'))}\n` : ''}
</head>
<body>
${homeUp}${before}<${mainTag} id="${escapeHtml(mainId)}" class="${escapeHtml(v['org-html-content-class'])}">
${heading}${inner}</${mainTag}>
${post}</body>
</html>
`;
}
