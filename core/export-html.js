// HTML export (C-c C-e h). Written from the observed output of Emacs 30.1 / Org 9.7.11 (conformance v0.1.95: the exh-* fixture) and the Org manual's description
// of export options; no Emacs or Org source was read. The page around the body (head, style, postamble) is our own.
// exportHtml(text, options) returns the HTML for one buffer; `body: true` is the part inside <body>'s content div.

import { ENTITIES } from './entities.js';
import { scanLine } from './links.js';
import { translate } from './dictionary.js';
import { dropSpecialColumn, expandAbbrev, drawerShown, exportedProperties, codeLines, coderefText, ExportError, HEADING, KEYWORD, NUMBER, TS_RE, attrsOf, expandMacros, indentOf, isBlank, isImageUrl, brokenLink, expandDocument, resolveFrom, loadDocument, unescapeCode, parseElements, refOf, resolveAttachments } from './export-common.js';
export { ExportError, exportSettings } from './export-common.js';
import { literalOverPlain, scanEmphasis } from './emphasis.js';

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const NBSP = '&#xa0;';

// ---- Objects ------------------------------------------------------------------------------------------------------------------

const SPECIALS = [[/^---/, '&#x2014;'], [/^--/, '&#x2013;'], [/^\.\.\./, '&#x2026;']];

/** Plain text of a run (no links or emphasis inside): entities, scripts, special strings, line breaks, timestamps, LaTeX. */
function plain(s, ctx) {
  const o = ctx.o;
  let out = '';
  let i = 0;
  let text = '';
  const flush = () => { if (text) { out += escapeHtml(text); text = ''; } };
  while (i < s.length) {
    const rest = s.slice(i);
    const c = s[i];
    let m;
    if (c === '\\') {
      if (o.tex && (m = /^\\\((?:[^\\]|\\(?!\)))*\\\)/.exec(rest) ?? /^\\\[(?:[^\\]|\\(?!\]))*\\\]/.exec(rest))) { flush(); out += escapeHtml(m[0]); i += m[0].length; continue; }
      if (!o.tex && (m = /^\\\((?:[^\\]|\\(?!\)))*\\\)/.exec(rest) ?? /^\\\[(?:[^\\]|\\(?!\]))*\\\]/.exec(rest))) { i += m[0].length; while (s[i] === ' ') i++; continue; }
      if (rest.startsWith('\\\\') && /^\\\\[ \t]*(?:\n|$)/.test(rest)) { flush(); i += 2; while (s[i] === ' ' || s[i] === '\t') i++; if (!(o.nl && s[i] === '\n')) out += '<br />'; continue; } // with preserved breaks the line end gives the break
      if (o.e !== false && (m = /^\\(_ +)/.exec(rest)) && ENTITIES[m[1]]) { flush(); out += ENTITIES[m[1]].html; i += m[0].length; continue; }
      if (o.e !== false && (m = /^\\([a-zA-Z]+[0-9]*)(\{\})?/.exec(rest)) && ENTITIES[m[1]] && (m[2] || !/^[a-zA-Z]/.test(s[i + m[0].length] ?? ''))) { flush(); out += ENTITIES[m[1]].html; i += m[0].length; continue; }
      if (rest[1] === '-' && o['-']) { flush(); out += '&#x00ad;'; i += 2; continue; }
    }
    if (c === '$' && o.tex !== undefined && (m = /^\$\$([^$]+?)\$\$/.exec(rest))) { flush(); if (o.texVerbatim) out += escapeHtml(m[0]); else if (o.tex) out += escapeHtml(`\\[${m[1]}\\]`); i += m[0].length; continue; }
    if (c === '$' && o.tex !== undefined && (m = /^\$(?=[^\s$.,;:?!'"-])([^$\n]*?[^\s.,\\$]|[^\s$.,;:?!'"-])\$(?=[\s.,;:?!'")-]|$)/.exec(rest)) && (i === 0 || s[i - 1] !== '$')) {
      flush(); if (o.texVerbatim) out += escapeHtml(m[0]); else if (o.tex) out += escapeHtml(`\\(${m[1]}\\)`); i += m[0].length; if (!o.tex) while (s[i] === ' ') i++; continue;
    }
    if (c === '[' && (m = /^\[(?:\d*\/\d*|\d*%)\]/.exec(rest))) { flush(); if (o.stat !== false) out += `<code>${m[0]}</code>`; i += m[0].length; if (o.stat === false) while (s[i] === ' ') i++; continue; }
    if (c === '<' && (m = /^<%%\(.*?\)>/.exec(rest))) { // a diary expression is a timestamp too
      flush(); out += `<span class="timestamp-wrapper"><span class="timestamp">${escapeHtml(m[0])}${/^[ ]*/.exec(rest.slice(m[0].length))[0]}</span></span>`; i += m[0].length; continue;
    }
    if ((c === '<' || c === '[') && (m = TS_RE.exec(rest)) && m.index === 0) {
      let stamp = m[0];
      let tail = rest.slice(m[0].length);
      let range = null;
      const r = /^--(<|\[)(\d{4}-[^>\]]*)(>|\])/.exec(tail);
      if (r && r[1] === m[1]) { range = r[0]; tail = tail.slice(r[0].length); }
      const sp = /^[ ]*/.exec(tail)[0];
      const shown = escapeHtml(stamp) + (range ? `&#x2013;${escapeHtml(range.slice(2))}` : '');
      flush();
      out += `<span class="timestamp-wrapper"><span class="timestamp">${shown}${sp}</span></span>`;
      i += m[0].length + (range ? range.length : 0);
      continue;
    }
    if ((c === '_' || c === '^') && i > 0 && !/\s/.test(s[i - 1]) && o['^']) {
      m = /^[_^]\{([^{}]*)\}/.exec(rest);
      if (!m && o['^'] === true) m = /^[_^](\*|[+-]?[\p{L}\p{N}]+(?:[.,][\p{L}\p{N}]+)*)/u.exec(rest);
      if (m) { flush(); out += `<${c === '_' ? 'sub' : 'sup'}>${plain(m[1], ctx)}</${c === '_' ? 'sub' : 'sup'}>`; i += m[0].length; continue; }
    }
    if (o['-']) {
      const sp = SPECIALS.find(([re]) => re.test(rest));
      if (sp) { flush(); out += sp[1]; i += /^(-+|\.+)/.exec(rest)[0].length === 3 || sp[1].includes('2014') || sp[1].includes('2026') ? 3 : 2; continue; }
    }
    if (c === 's' && (m = /^src_([^\s[{]+)(?:\[([^\]]*)\])?\{([^}\n]*)\}/.exec(rest)) && (i === 0 || !/[A-Za-z0-9]/.test(s[i - 1]))) {
      flush(); const keep = /:exports\s+(?:code|both)/.test(m[2] ?? ''); if (keep) out += `<code class="src src-${escapeHtml(m[1])}">${escapeHtml(m[3])}</code>`; i += m[0].length; if (!keep) while (s[i] === ' ') i++; continue;
    }
    if (o["'"] && c === "'") { flush(); out += '&rsquo;'; i++; continue; }
    if (o["'"] && c === '"') {
      const prev = i > 0 ? s[i - 1] : '';
      const next = s[i + 1] ?? '';
      if ((prev === '' || /[\s(\[{\-\u2014]/.test(prev)) && next !== '' && !/\s/.test(next)) { flush(); ctx.dq = (ctx.dq ?? 0) + 1; out += '&ldquo;'; i++; continue; }
      if (prev !== '' && !/[\s(\[{]/.test(prev) && (ctx.dq ?? 0) > 0) { flush(); ctx.dq--; out += '&rdquo;'; i++; continue; }
    }
    if (c === '\n' && o.nl) { flush(); out += '<br />\n'; i++; continue; }
    text += c; i++;
  }
  flush();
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
  // a description that opens another bracket link is shown as text, with nothing in it made a link
  const render = () => { if (!withDesc) return null; const was = ctx.inDesc; ctx.inDesc = l.desc.includes('[['); try { return inline(l.desc, ctx); } finally { ctx.inDesc = was; } };
  const imgOf = (src) => { const pa = ctx.pAttr ?? {}; return `<img src="${escapeHtml(src)}" alt="${escapeHtml(pa.alt ?? src.replace(/^.*\//, ''))}"${attrString(pa, ['alt'])}${/\.svg$/i.test(src) && !pa.class ? ' class="org-svg"' : ''} />`; };
  if (type === 'http' || type === 'https' || type === 'ftp') {
    const url = `${type}:${path}`.replace(/ /g, '%20').replace(/"/g, '%22').replace(/\[/g, '%5B').replace(/\]/g, '%5D').replace(/[{}^\\|]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
    if (!withDesc && isImageUrl(path)) return imgOf(url);
    if (withDesc && /^file:[^\s]+$/.test(l.desc) && isImageUrl(l.desc)) return `<a href="${escapeHtml(url)}">${imgOf(l.desc.slice(5))}</a>`;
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
    if (!withDesc && isImageUrl(href)) return imgOf(href);
    if (withDesc && /^file:[^\s]+$/.test(l.desc) && isImageUrl(l.desc)) return `<a href="${escapeHtml(href)}">${imgOf(l.desc.slice(5))}</a>`;
    return `<a href="${escapeHtml(href)}">${withDesc ? render() : escapeHtml(href)}</a>`;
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
  const inner = withDesc ? render() : (target.number ?? 'No description for this link');
  return `<a href="#${target.id}">${inner}</a>`;
}

/** The HTML for a run of text with objects: links, emphasis, footnotes, targets and plain text. */
export function inline(str, ctx) {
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
      if (it.kind === 'bracket' || it.kind === 'angle' || it.kind === 'plain') {
        const l = it.kind === 'bracket' ? it : { ...it, desc: undefined };
        out += linkHtml(it.kind === 'bracket' ? l : { type: it.type, path: it.path }, null, ctx);
      } else if (it.kind === 'target') out += `<a id="${ctx.targets.get(it.name.toLowerCase())?.id ?? refOf(it.name)}"></a>`;
      else if (it.kind === 'radio') { const t = ctx.targets.get(it.name.toLowerCase()); out += `<a id="${t?.id ?? refOf(it.name)}">${plain(it.name, ctx)}</a>`; }
      else if (it.kind === 'radio-link') { const t = ctx.targets.get(it.name.toLowerCase()); out += `<a href="#${t?.id ?? refOf(it.name)}">${plain(s.slice(it.start, it.end), ctx)}</a>`; }
      else if (it.kind === 'footnote') {
        if (!ctx.o.f || ctx.inToc) { pos = it.end; continue; }
        const n = noteNumber(ctx, it.label, it.inline ? it.def : undefined);
        const id = it.label !== undefined && it.label !== null && !/^\d+$/.test(it.label) ? it.label : n; // a numeric label gives way to the number the note got
        const seen = ((ctx.noteRefs ??= new Map()).get(id) ?? 0); // a later reference to the same note gets a suffix of its own
        ctx.noteRefs.set(id, seen + 1);
        out += `<sup><a id="fnr.${id}${seen ? `.${seen}` : ''}" class="footref" href="#fn.${id}" role="doc-backlink">${n}</a></sup>`;
      }
    } else {
      const body = s.slice(it.inner[0], it.inner[1]);
      if (it.kind === 'verbatim' || it.kind === 'code') out += `<code>${escapeHtml(body)}</code>`;
      else {
        const inner = inline(body, ctx);
        out += it.kind === 'bold' ? `<b>${inner}</b>` : it.kind === 'italic' ? `<i>${inner}</i>` : it.kind === 'underline' ? `<span class="underline">${inner}</span>` : `<del>${inner}</del>`;
      }
    }
    pos = it.end;
    if (it.obj && out.length === before) pos += /^[ \t]*/.exec(s.slice(pos))[0].length; // a removed link takes its trailing spaces with it
  }
  if (pos < s.length) out += plain(s.slice(pos), ctx);
  return out;
}

// ---- Rendering elements -------------------------------------------------------------------------------------------------------

const attrString = (a, skip = []) => Object.entries(a).filter(([k]) => !skip.includes(k)).map(([k, v]) => ` ${k}="${escapeHtml(v)}"`).join('');

function renderTable(el, ctx) {
  if (!ctx.o['|']) return null;
  const rows = dropSpecialColumn(el.rows.map((r) => (/^\|[-+]*\|?$/.test(r) && /^\|-/.test(r) ? 'hline' : r.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim()))), 'hline');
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
  const hasHeader = body.some((r) => r === 'hline') && groups.length > 1 && body.findIndex((r) => r === 'hline') > 0 && body[0] !== 'hline';
  const cell = (c, tag, j) => `<${tag}${tag === 'th' ? ' scope="col"' : ''} class="org-${align[j] ?? 'left'}">${c === '' ? NBSP : inline(c, ctx)}</${tag}>`;
  const rowHtml = (r, tag) => `<tr>\n${Array.from({ length: r.length }, (_, j) => cell(r[j] ?? '', tag, j)).join('\n')}\n</tr>`;
  const a = attrsOf(el.aff.attr_html);
  const caption = el.aff.caption;
  const id = a.id ? ` id="${escapeHtml(a.id)}"` : el.aff.name ? ` id="${refOf(`name:${el.aff.name}`)}"` : '';
  let out = `<table${id} border="${a.border ?? 2}" cellspacing="${a.cellspacing ?? 0}" cellpadding="${a.cellpadding ?? 6}" rules="${a.rules ?? 'groups'}" frame="${a.frame ?? 'hsides'}"${attrString(a, ['id', 'border', 'cellspacing', 'cellpadding', 'rules', 'frame'])}>\n`;
  out += caption ? `<caption class="t-above"><span class="table-number">Table ${++ctx.counters.table}:</span> ${inline(caption, ctx)}</caption>` : '';
  out += `\n\n<colgroup>\n${align.map((x) => `<col  class="org-${x}" />`).join('\n\n')}\n</colgroup>\n`;
  groups.forEach((g, k) => {
    if (k === 0 && hasHeader) out += `<thead>\n${g.map((r) => rowHtml(r, 'th')).join('\n\n')}\n</thead>\n`;
    else out += `<tbody>\n${g.map((r) => rowHtml(r, 'td')).join('\n\n')}\n</tbody>\n`;
  });
  return `${out}</table>`;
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
    if ((m = /^\[([ X-])\][ \t]*/.exec(text))) { cls = m[1] === 'X' ? ' class="on"' : m[1] === '-' ? ' class="trans"' : ' class="off"'; box = `<code>[${m[1] === ' ' ? NBSP : m[1]}]</code> `; text = text.slice(m[0].length); }
    let term = null;
    if ((m = /^(.*?)[ \t]+::(?:[ \t]+(.*))?$/.exec(text))) { term = m[1]; text = m[2] ?? ''; }
    const strip = it.width;
    const rest = it.lines.map((l) => l.slice(Math.min(indentOf(l), el.base + strip)));
    const bodyLines = [text, ...rest];
    const els = parseElements(bodyLines, ctx);
    let inner = '';
    els.forEach((e, k) => {
      // the first paragraph of an item goes without <p> only when nothing but a list follows it
      const bare = e.type === 'paragraph' && k === 0 && (els.length === 1 || (els.length === 2 && els[1].type === 'list'));
      const h = bare ? inline(e.lines.map((l) => l.trim()).join('\n') + (ctx.o.nl ? '\n' : ''), ctx) : renderElement(e, ctx, els, k);
      inner += (inner && !inner.endsWith('\n') ? '\n' : '') + h + (bare ? '' : '\n' + '\n'.repeat(e.postBlank));
    });
    inner = inner.replace(/\s+$/, '');
    const pb = it.post ? '\n'.repeat(it.post) : '';
    if (kind === 'dl') out += `<dt${cls}>${box}${term !== null ? inline(term, ctx) : '(no term)'}</dt><dd>${inner}</dd>\n${pb}`;
    else out += `<li${term !== null ? ` id="${escapeHtml(term)}"` : ''}${cls}${value}>${box}${inner}</li>\n${pb}`;
  }
  return `${out}</${kind}>`;
}

function srcCode(lines, args, ctx, kind = 'src') {
  const code = codeLines(lines, args, ctx.codeState, kind);
  const width = Math.max(0, ...code.map((l) => (l.no === null ? 0 : String(l.no).length)));
  return code.map((l) => {
    const inner = (l.no !== null ? `<span class="linenr">${String(l.no).padStart(width)}: </span>` : '') + escapeHtml(l.text);
    return l.label !== null ? `<span id="coderef-${escapeHtml(l.label)}" class="coderef-off">${inner}</span>` : inner;
  }).join('\n') + '\n';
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
      const id = el.aff.name ? ` id="${refOf(`name:${el.aff.name}`)}"` : '';
      const cap = el.aff.caption ? `<label class="org-src-name"><span class="listing-number">Listing ${++ctx.counters.listing}: </span>${inline(el.aff.caption, ctx)}</label>` : '';
      out += `<div class="org-src-container">\n${cap}<pre class="src src-${lang ? escapeHtml(lang) : 'nil'}${id ? '' : ''}"${id}>${srcCode(body, args, ctx)}</pre>\n</div>`;
    }
    if (resultsEl && (exp === 'both' || exp === 'results')) { resultsEl.keep = true; }
    return out === '' ? null : out;
  }
  if (kind === 'example') return `<pre class="example" id="${refOf(`ex:${body.join('\n')}`)}">\n${body.length ? srcCode(body, args, ctx, 'example') : '\n'}</pre>`;
  if (kind === 'quote') return `<blockquote${attrString(attrsOf(el.aff.attr_html))}>\n${sub(body).trim() === '' ? 'nil' : sub(body)}</blockquote>`;
  if (kind === 'center') return `<div class="org-center">\n${sub(body).trim() === '' ? 'nil' : sub(body)}</div>`;
  if (kind === 'verse') return `<p class="verse">\n${body.map((l) => inline(l.replace(/^[ ]+/, (sp) => '\u0001'.repeat(sp.length)), ctx).replace(/\u0001/g, NBSP) + '<br />').join('\n')}\n</p>`;
  if (kind === 'export') return /^html$/i.test(args) ? body.join('\n') : null;
  if (kind === 'comment') return null;
  const sa = attrsOf(el.aff.attr_html);
  return `<div class="${escapeHtml(sa.class ? `${sa.class} ${kind}` : kind)}" id="${refOf(`sp:${kind}:${body.join('\n')}`)}"${attrString(sa, ['class', 'id'])}>\n${sub(body)}\n</div>`;
}

function renderElement(el, ctx, siblings = [], k = 0) {
  switch (el.type) {
    case 'paragraph': {
      const text = el.lines.map((l) => l.replace(/^[ \t]+/, '')).join('\n');
      const a = attrsOf(el.aff.attr_html);
      // a paragraph that is only an image link is a figure
      const only = scanLine(text.trim()).filter((o) => o.kind === 'bracket');
      if (only.length === 1 && only[0].start === 0 && only[0].end === text.trim().length) {
        const l = only[0];
        const isImg = (l.type === 'file' && l.desc === undefined && isImageUrl(l.path)) || ((l.type === 'http' || l.type === 'https') && l.desc === undefined && isImageUrl(l.path));
        if (isImg) {
          const src = l.type === 'file' ? l.path : `${l.type}:${l.path}`;
          const alt = a.alt ?? src.replace(/^.*\//, '');
          const img = `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"${attrString(a, ['alt'])}${/\.svg$/i.test(src) && !a.class ? ' class="org-svg"' : ''} />`;
          const cap = el.aff.caption ? `<p><span class="figure-number">Figure ${++ctx.counters.figure}: </span>${inline(el.aff.caption, ctx)}</p>\n` : '';
          return `\n<div id="${refOf(`fig:${src}`)}" class="figure">\n<p>${img}${ctx.o.nl ? '<br />' : ''}\n</p>\n${cap}</div>`;
        }
      }
      ctx.pAttr = a;
      const body = inline(ctx.o.nl ? `${text}\n` : text, ctx);
      ctx.pAttr = null;
      return `<p${attrString(a)}>\n${body}${ctx.o.nl ? '' : '\n'}</p>`;
    }
    case 'list': return renderItems(el, ctx, 0);
    case 'table': return renderTable(el, ctx);
    case 'block': return renderBlock(el, ctx, siblings, k);
    case 'fixed': if (!ctx.o[':'] && !el.keep) return null; return el.keep || !siblings[k - 1]?.aff?.results && !el.aff.results ? `<pre class="example">\n${el.lines.map(escapeHtml).join('\n')}\n</pre>${el.keep || k === siblings.length - 1 ? '' : '\n'}` : (el.keep ? `<pre class="example">\n${el.lines.map(escapeHtml).join('\n')}\n</pre>` : null);
    case 'drawer': { if (!drawerShown(el.name, ctx.o)) return null; const inner = renderElements(parseElements(el.lines, ctx), ctx).replace(/\n+$/, ''); return inner === '' ? null : inner; }
    case 'hr': return '<hr />';
    case 'latex-env': return ctx.o.tex ? el.lines.join('\n') : null;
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
    if (h === null) { if (out) out += (el.type === 'comment' && els[k - 1]?.type === 'fixed' && !out.endsWith('\n\n') ? '\n' : '') + '\n'.repeat(el.postBlank); return; }
    out += h + '\n' + '\n'.repeat(el.postBlank);
  });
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

export function exportHtml(text, opts = {}) {
  text = resolveAttachments(expandDocument(text, opts));
  const { o, ctx, pre, roots, live } = loadDocument(text, opts);
  // a named table, listing or figure with a caption is linked by its number
  {
    const count = { table: 0, listing: 0, figure: 0 };
    for (const lns of [pre, ...live.map((h) => h.lines)]) {
      for (const e of parseElements(lns, ctx)) {
        let kind = null;
        if (e.type === 'table') kind = 'table';
        else if (e.type === 'block' && e.kind === 'src') kind = 'listing';
        else if (e.type === 'paragraph' && e.aff?.caption) {
          const t = e.lines.join('\n').trim();
          const only = scanLine(t).filter((x) => x.kind === 'bracket');
          const l = only[0];
          if (only.length === 1 && l.start === 0 && l.end === t.length && l.desc === undefined && isImageUrl(l.path) && ['file', 'http', 'https'].includes(l.type)) kind = 'figure';
        }
        if (kind && e.aff?.caption) {
          const n = ++count[kind];
          const target = e.aff.name ? ctx.targets.get(e.aff.name.toLowerCase()) : null;
          if (target) target.number = String(n);
        }
      }
    }
  }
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
      if (props.length) body = ['#+BEGIN_EXPORT html', `<pre class="example">\n${props.map(escapeHtml).join('\n')}\n</pre>`, '#+END_EXPORT', ...body];
      if (o.p && planning.length) {
        const order = ['CLOSED', 'DEADLINE', 'SCHEDULED'];
        const parts = [...planning[0].matchAll(/(SCHEDULED|DEADLINE|CLOSED):[ \t]*([<[][^>\]]*[>\]])( ?)/g)].sort((x, y) => order.indexOf(x[1]) - order.indexOf(y[1]));
        const spans = parts.map((p) => `<span class="timestamp-kwd">${p[1]}:</span> <span class="timestamp">${escapeHtml(p[2])}${p[3]}</span>`);
        return `<p><span class="timestamp-wrapper">${spans.join(' ')}</span></p>\n` + renderElements(parseElements(body, ctx), ctx);
      }
    }
    return renderElements(parseElements(body, ctx), ctx);
  };

  const titleHtml = (h, toc = false) => {
    ctx.cur = h;
    const todo = h.todo && o.todo ? `<span class="${o.doneKw.includes(h.todo) ? 'done' : 'todo'} ${escapeHtml(h.todo)}">${escapeHtml(h.todo)}</span> ` : '';
    const pri = h.priority && o.pri ? `<span class="priority">[${escapeHtml(h.priority)}]</span> ` : '';
    const tags = o.tags && !(toc && o.notInToc) && h.tags.length ? `${NBSP}${NBSP}${NBSP}<span class="tag">${h.tags.map((t) => `<span class="${escapeHtml(t)}">${escapeHtml(t)}</span>`).join(NBSP)}</span>` : '';
    ctx.inToc = toc;
    const title = inline(h.title, ctx);
    ctx.inToc = false;
    return `${todo}${pri}${title}${tags}`;
  };

  const container = (o.keywords.HTML_CONTAINER ?? '').trim() || 'div';
  const fancy = o.htmlOpts['html5-fancy'] === true && /^x?html5$/i.test((o.keywords.HTML_DOCTYPE ?? '').trim());
  const lang = (o.keywords.LANGUAGE ?? 'en').trim();
  const T = (k) => translate(k, lang, 'html');
  const numberOf = (h) => (h.isNumbered ? `<span class="section-number-${h.depth + 1}">${h.number}.</span> ` : '');
  const headlineHtml = (h) => {
    const lvl = h.depth + 1;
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
    if (h.lines.some((l) => !isBlank(l)) || kids.length) out += `<div class="outline-text-${lvl}" id="text-${tid}">\n${textHtml}</div>\n`;
    out += lowHtml;
    for (const c of highKids) out += headlineHtml(c);
    return `${out}</${container}>\n`;
  };
  const lowList = (list, parentTid, parentLvl) => {
    const tag = o.num === true || (typeof o.num === 'number' && list[0].depth <= o.num) ? 'ol' : 'ul'; // numbered headlines make a numbered list
    let out = `<${tag} class="org-${tag}">\n`;
    list.filter((x) => !x.dropped).forEach((c, k) => {
      const own = sectionHtml(c.lines, c).replace(/\s+$/, '');
      const subs = c.children.filter((x) => !x.dropped);
      const tid = `${parentTid}-${k + 1}`;
      out += `<li><a id="${c.id}"></a>${titleHtml(c)}<br />${own ? `\n<div class="outline-text-${parentLvl + 1}" id="text-${tid}">\n${own}\n</div>\n` : subs.length ? '\n' : ''}${subs.length ? lowList(subs, tid, parentLvl + 1) : ''}</li>\n`;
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
    if (list) toc = `<${fancy ? 'nav' : 'div'} id="table-of-contents" role="doc-toc">\n<h2>${T('Table of Contents')}</h2>\n<div id="text-table-of-contents" role="doc-toc">\n${list.replace(/\n$/, '')}\n</div>\n</${fancy ? 'nav' : 'div'}>\n`;
  }

  // content: the text before the first headline, then the headlines
  const preEls = parseElements(pre, ctx);
  if (preEls.length) preEls[preEls.length - 1].postBlank = 0;
  let content = renderElements(preEls, ctx);
  for (const h of roots) if (!h.dropped) content += headlineHtml(h) ?? '';
  // footnote definitions are rendered after the references are known
  const defHtml = (n) => {
    const def = ctx.defs.get(n.label ?? '');
    if (n.inline !== undefined) return `<p class="footpara">${inline(n.inline, ctx)}</p>`;
    if (!def) return `<p class="footpara">${NBSP}</p>`;
    const els = parseElements(def.lines, ctx);
    return els.map((e) => (e.type === 'paragraph' ? `<p class="footpara">\n${inline(e.lines.map((l) => l.trim()).join('\n') + (ctx.o.nl ? '\n' : ''), ctx)}${ctx.o.nl ? '' : '\n'}</p>` : renderElement(e, ctx, els, 0))).map((x, i) => x + (i < els.length - 1 ? '\n'.repeat(els[i].postBlank ?? 0) : '')).join('\n');
  };
  let notes = '';
  if (ctx.notes.length && o.f) {
    const defs = [];
    for (let k = 0; k < ctx.notes.length; k++) { const n = ctx.notes[k]; const id = n.label !== undefined && n.label !== null && !/^\d+$/.test(n.label) ? n.label : n.number; defs.push(`<div class="footdef"><sup><a id="fn.${id}" class="footnum" href="#fnr.${id}" role="doc-backlink">${n.number}</a></sup> <div class="footpara" role="doc-footnote">${defHtml(n)}</div></div>`); }
    notes = `<div id="footnotes">\n<h2 class="footnotes">${T('Footnotes')}: </h2>\n<div id="text-footnotes">\n\n${defs.join('\n\n')}\n\n\n</div>\n</div>`;
  }
  if (opts.subtree !== undefined && opts.subtree !== null) content = content.replace(/\n<\/p>\n(<\/div>\n<\/div>\n)$/, '</p>\n$1');
  const trimmed = content === '' ? '' : `${content.replace(/\n+$/, '')}\n`;
  const inner = `${toc}${trimmed}${notes}`;
  if (opts.body) return inner;
  return page(inner, o, opts, text);
}

// The page draws formulas with MathJax when it is online; without it the LaTeX shows as written.
const MATHJAX = '<script async="async" src="https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js"></script>\n';

function page(inner, o, opts, text) {
  const fancy = o.htmlOpts['html5-fancy'] === true && /^x?html5$/i.test((o.keywords.HTML_DOCTYPE ?? '').trim());
  const T = (k) => translate(k, (o.keywords.LANGUAGE ?? 'en').trim(), 'html');
  const title = typeof o.title === 'string' ? o.title : '';
  const author = o.author ?? opts.user ?? '';
  const date = (typeof o.date === 'string' ? o.date : '').replace(/^[<[](\d{4}-\d\d-\d\d[^>\]]*)[>\]]$/, '$1'); // a lone timestamp shows without its brackets
  const stamp = opts.now ? `${opts.now.toISOString().slice(0, 10)}` : '';
  const style = o.htmlOpts['html-style'] === false ? '' : `<style type="text/css">
body { font-family: sans-serif; line-height: 1.5; }
#content { max-width: 60em; margin: auto; padding: 0 1em; }
.title { text-align: center; }
.todo { font-family: monospace; color: red; }
.done { font-family: monospace; color: green; }
.priority { font-family: monospace; color: orange; }
.tag { background-color: #eee; font-family: monospace; padding: 2px; font-size: 80%; font-weight: normal; }
.timestamp { color: #bebebe; }
.timestamp-kwd { color: #5f9ea0; }
.org-right { text-align: right; } .org-left { text-align: left; } .org-center { text-align: center; }
.underline { text-decoration: underline; }
pre { border: 1px solid #e6e6e6; border-radius: 3px; background-color: #f2f2f2; padding: 8pt; font-family: monospace; overflow: auto; }
table { border-collapse: collapse; }
td, th { vertical-align: top; }
dt { font-weight: bold; }
.footpara { display: inline; }
.footdef { margin-bottom: 1em; }
.figure { padding: 1em; }
.figure p { text-align: center; }
img { max-width: 100%; }
</style>`;
  // Emacs builds the head from org-html-head (the setting, or the #+HTML_HEAD lines instead of it) and then #+HTML_HEAD_EXTRA.
  const print = opts.print || o.print;
  if (print && typeof opts.pagedJs !== 'string') throw new ExportError('Printing needs the paged.js script (opts.pagedJs)');
  const keyHead = headLines(text, 'HTML_HEAD');
  const head = [keyHead.length ? keyHead.join('\n') : (opts.head ?? ''), headLines(text, 'HTML_HEAD_EXTRA').join('\n')].filter((x) => x.trim() !== '');
  const headBlock = [...(print ? [`<script>${opts.pagedJs.replace(/<\/script/gi, '<\\/script')}</script>`, PRINT_STYLE] : []), ...head].join('\n');
  const postParts = [
    date ? `<p class="date">${T('Date')}: ${escapeHtml(date)}</p>\n` : '',
    o.author !== false && o.author !== undefined && author ? `<p class="author">${T('Author')}: ${escapeHtml(author)}</p>\n` : '',
    o.creator ? `<p class="creator">${escapeHtml(o.creatorText ?? 'Serita')}</p>\n` : '',
    stamp ? `<p class="date">${T('Created')}: ${stamp}</p>\n` : '',
    o.htmlOpts['html-validation-link'] === true ? `<p class="validation"><a href="https://validator.w3.org/check?uri=referer">${T('Validate')}</a></p>\n` : '', // Emacs shows it by default; an exported page here does not send readers to a third party unless asked
  ].join('');
  const post = o.htmlOpts['html-postamble'] === false || postParts === '' ? '' : `<div id="postamble" class="status">\n${postParts}</div>\n`;
  const subtitle = o.subtitle ? `\n<br />\n<span class="subtitle">${escapeHtml(o.subtitle)}</span>\n` : '';
  const heading = o.title === false || o.title === null && !title ? '' : title ? (fancy ? `<header>\n<h1 class="title">${escapeHtml(title)}${subtitle}</h1>\n</header>` : `<h1 class="title">${escapeHtml(title)}${subtitle}</h1>\n`) : '';
  // #+HTML_LINK_UP and #+HTML_LINK_HOME: a missing one takes the other's address
  const up = (o.keywords.HTML_LINK_UP ?? '').trim(); const home = (o.keywords.HTML_LINK_HOME ?? '').trim();
  const homeUp = up === '' && home === '' ? '' : `<div id="org-div-home-and-up">\n <a accesskey="h" href="${escapeHtml(up || home)}"> UP </a>\n |\n <a accesskey="H" href="${escapeHtml(home || up)}"> HOME </a>\n</div>`;
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN"
"http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en" xml:lang="en">
<head>
<meta http-equiv="Content-Type" content="text/html;charset=utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
${author ? `<meta name="author" content="${escapeHtml(author)}" />\n` : ''}<meta name="generator" content="Serita" />
${style}
${headBlock ? `${headBlock}\n` : ''}${o.tex && /\\[(\[]/.test(inner) ? MATHJAX : ''}
</head>
<body>
${homeUp}<div id="content" class="content">
${heading}${inner}</div>
${post}</body>
</html>
`;
}
