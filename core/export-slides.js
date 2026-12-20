// HTML slides: one self-contained page from an Org buffer, shaped like Emacs's Beamer export (conformance v0.1.97): the frame level (#+OPTIONS: H:n, 1 when
// not set), BEAMER_ENV, BEAMER_COL, BEAMER_OPT, BEAMER_ACT, notes, themes and the title and outline slides. The page has its own style and its own small
// script (arrow keys, swipe, tap, steps, notes); it prints one slide to a page. No Emacs or Org source was read.

import { ExportError, expandDocument, isBlank, loadDocument, parseElements, resolveAttachments } from './export-common.js';
import { inline, renderElements } from './export-html.js';

export { ExportError };

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const THEMES = {
  default: { bg: '#ffffff', fg: '#222222', accent: '#1f4e8c', bar: '#e9eef6', muted: '#667' },
  dark: { bg: '#15181d', fg: '#e8eaed', accent: '#7fb0ff', bar: '#222831', muted: '#9aa4b2' },
  madrid: { bg: '#ffffff', fg: '#1b1b1b', accent: '#3333b2', bar: '#3333b2', barText: '#ffffff', muted: '#555' },
  berlin: { bg: '#fafafa', fg: '#1b1b1b', accent: '#2b6f6a', bar: '#2b6f6a', barText: '#ffffff', muted: '#555' },
  warsaw: { bg: '#ffffff', fg: '#1b1b1b', accent: '#7a1f3d', bar: '#7a1f3d', barText: '#ffffff', muted: '#555' },
};
const THEME_NAMES = { madrid: 'madrid', berlin: 'berlin', warsaw: 'warsaw', dark: 'dark', default: 'default' };

const BLOCKS = { block: ['block', null], alertblock: ['block alert', null], exampleblock: ['block example', null] };
const THEOREMS = new Set(['theorem', 'definition', 'example', 'proof']);
// The environments Emacs accepts; any other name is an error.
const ENVS = new Set(['frame', 'fullframe', 'columns', 'column', 'block', 'alertblock', 'exampleblock', 'ignoreheading', 'appendix', 'note', 'notenh', 'againframe', 'quote', 'verse', ...THEOREMS]);

const keywordOf = (text, key) => new RegExp(`^[ \\t]*#\\+${key}:[ \\t]*(.*)$`, 'im').exec(text)?.[1].trim();

const column = (v) => {
  const m = /^([0-9]*\.?[0-9]+)/.exec(v ?? '');
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 && n <= 1 ? `${Math.round(n * 1000) / 10}%` : null;
};
const step = (act) => { const m = /<\s*\+?(\d+)?/.exec(act ?? ''); return m && m[1] ? Number(m[1]) - 1 : null; };

/** The deck's inline script. The page's Content-Security-Policy lists its hash, so a slide preview may run it and nothing else. */
export const SLIDE_SCRIPT = `(()=>{const S=[...document.querySelectorAll('.slide')],B=document.getElementById('bar'),C=document.getElementById('count'),P=document.getElementById('prog');let i=Math.max(0,Math.min(S.length-1,(parseInt(location.hash.slice(1))||1)-1)),k=0;
const maxStep=s=>Math.max(0,...[...s.querySelectorAll('[data-step]')].map(e=>+e.dataset.step));
function show(){S.forEach((s,n)=>s.classList.toggle('current',n===i));S[i].querySelectorAll('[data-step]').forEach(e=>e.classList.toggle('hidden',+e.dataset.step>k));C.textContent=(i+1)+' / '+S.length;P.style.width=(S.length>1?i/(S.length-1)*100:100)+'%';try{history.replaceState(null,'','#'+(i+1))}catch(e){}}
const next=()=>{if(k<maxStep(S[i]))k++;else if(i<S.length-1){i++;k=0}show()},prev=()=>{if(k>0)k--;else if(i>0){i--;k=maxStep(S[i])}show()};
const go=n=>{i=Math.max(0,Math.min(S.length-1,n));k=0;show()};
const fs=()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()};
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const m={ArrowRight:next,PageDown:next,' ':next,Enter:next,ArrowDown:next,ArrowLeft:prev,PageUp:prev,Backspace:prev,ArrowUp:prev,Home:()=>go(0),End:()=>go(S.length-1),n:()=>document.body.classList.toggle('notes-on'),o:()=>document.body.classList.toggle('overview'),f:fs,Escape:()=>document.body.classList.remove('overview','notes-on')}[e.key];if(m){e.preventDefault();m()}});
let x0=null;addEventListener('touchstart',e=>{x0=e.touches[0].clientX},{passive:true});addEventListener('touchend',e=>{if(x0===null)return;const d=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(d)>50)d<0?next():prev()});
document.getElementById('deck').addEventListener('click',e=>{if(e.target.closest('a,button,summary'))return;if(document.body.classList.contains('overview')){const s=e.target.closest('.slide');if(s){go(S.indexOf(s));document.body.classList.remove('overview')}return}const w=innerWidth;if(e.clientX<w/3)prev();else next()});
document.getElementById('b-prev').onclick=prev;document.getElementById('b-next').onclick=next;document.getElementById('b-over').onclick=()=>document.body.classList.toggle('overview');document.getElementById('b-notes').onclick=()=>document.body.classList.toggle('notes-on');
show()})();`;

/**
 * @param {string} text
 * @param {{ subtree?: number | null, visible?: Set<number> | null, user?: string, now?: Date, theme?: string }} [opts]
 * @returns {string} the whole page
 */
export function exportSlides(text, opts = {}) {
  text = resolveAttachments(expandDocument(text, opts));
  const { o, ctx, pre, roots, live } = loadDocument(text, opts);
  ctx.fnDefs = new Map();
  for (const lns of [pre, ...live.map((h) => h.lines)]) for (const e of parseElements(lns, ctx)) if (e.type === 'fndef') ctx.fnDefs.set(e.label, e);
  const explicit = /^[ \t]*#\+OPTIONS:.*\bH:(\d+)/im.exec(text);
  const frameLevel = explicit ? Number(explicit[1]) : 1;
  const asSubtree = opts.subtree !== undefined && opts.subtree !== null;
  const slides = [];
  const sections = [];
  let section = '';

  const own = (h) => {
    // The lines of a headline: its drawers and planning are not content; #+BEAMER: \pause and an overlay on a list become marks in the HTML.
    let lines = h.lines;
    let k = 0;
    if (lines[k] && /^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/.test(lines[k])) k++;
    if (lines[k] && /^[ \t]*:PROPERTIES:[ \t]*$/i.test(lines[k])) { while (k < lines.length && !/^[ \t]*:END:/i.test(lines[k])) k++; k++; }
    lines = lines.slice(k).map((l) => (/^[ \t]*#\+BEAMER:[ \t]*\\pause[ \t]*$/i.test(l) ? '#+HTML: <span class="pause"></span>'
      : /^[ \t]*#\+ATTR_BEAMER:.*:overlay[ \t]+<?\+-?>?/i.test(l) ? '#+HTML: <!--incremental-->' : l));
    return lines;
  };
  const body = (h, notes) => {
    const lines = own(h);
    // notes written as a block are speaker notes, not slide content
    const kept = [];
    for (let i = 0; i < lines.length; i++) {
      if (/^[ \t]*#\+begin_notes[ \t]*$/i.test(lines[i])) {
        let j = i + 1;
        while (j < lines.length && !/^[ \t]*#\+end_notes[ \t]*$/i.test(lines[j])) j++;
        notes.push(renderElements(parseElements(lines.slice(i + 1, j), ctx), ctx));
        i = j;
      } else kept.push(lines[i]);
    }
    return steps(renderElements(parseElements(kept, ctx), ctx));
  };
  /** Marks from #+BEAMER: \pause split the text into steps; an overlay mark makes the items of the next list appear one at a time. */
  const steps = (html) => {
    let out = html.replace(/<!--incremental-->\n?([\s\S]*)/, (all, rest) => {
      const m = /^<(ul|ol|dl)[^>]*>/.exec(rest);
      if (!m) return rest;
      let depth = 0; let end = rest.length;
      for (const t of rest.matchAll(new RegExp(`<(/?)${m[1]}\\b`, 'g'))) { depth += t[1] ? -1 : 1; if (depth === 0) { end = t.index + m[1].length + 3; break; } }
      let n = 0; let d = 0;
      const list = rest.slice(0, end).replace(/<(\/?)(ul|ol|dl)\b[^>]*>|<li(?=[ >])/g, (t, close, name) => { if (name) { d += close ? -1 : 1; return t; } return d === 1 ? `<li data-step="${n++}"` : t; });
      return list + rest.slice(end);
    });
    const parts = out.split('<span class="pause"></span>');
    if (parts.length > 1) out = parts.map((p, k) => (k === 0 ? p : `<div data-step="${k}">${p}</div>`)).join('');
    return out;
  };
  const children = (h) => h.children.filter((c) => !c.dropped);
  const titleOf = (h) => inline(h.title, ctx);
  const colorOf = (h) => (h.props.BEAMER_ENV ?? '').toLowerCase();

  const blockHtml = (h, notes) => {
    const env = colorOf(h);
    if (env && !ENVS.has(env)) throw new ExportError(`Wrong block type at a headline named "${h.title}"`);
    const a = step(h.props.BEAMER_ACT);
    const at = a !== null ? ` data-step="${a}"` : '';
    const inner = () => body(h, notes) + children(h).map((c) => blockHtml(c, notes)).join('');
    if (env === 'note' || env === 'notenh') { notes.push(`${env === 'note' ? `<p><b>${titleOf(h)}</b></p>` : ''}${inner()}`); return ''; }
    if (env === 'ignoreheading') return `<div${at}>${inner()}</div>`;
    if (env === 'columns') {
      const cols = children(h).map((c) => {
        const w = column(c.props.BEAMER_COL);
        const e = colorOf(c);
        const content = e && e !== 'column' ? blockHtml({ ...c, props: { ...c.props, BEAMER_COL: undefined } }, notes) : body(c, notes) + children(c).map((x) => blockHtml(x, notes)).join('');
        return `<div class="column"${w ? ` style="flex:0 0 ${w}"` : ''}>${content}</div>`;
      }).join('');
      return `<div class="columns"${at}>${cols}</div>`;
    }
    if (h.props.BEAMER_COL && env !== 'column') return `<div class="column" style="flex:0 0 ${column(h.props.BEAMER_COL) ?? 'auto'}">${blockHtml({ ...h, props: { ...h.props, BEAMER_COL: undefined } }, notes)}</div>`;
    if (env === 'column') return `<div class="column"${column(h.props.BEAMER_COL) ? ` style="flex:0 0 ${column(h.props.BEAMER_COL)}"` : ''}>${inner()}</div>`;
    if (env === 'quote' || env === 'verse') return `<blockquote${env === 'verse' ? ' class="verse"' : ''}${at}>${inner()}</blockquote>`;
    const [cls] = BLOCKS[env] ?? (THEOREMS.has(env) ? [`block theorem ${env}`] : ['block']);
    const label = THEOREMS.has(env) ? `<span class="kind">${env[0].toUpperCase()}${env.slice(1)}</span> ${titleOf(h)}` : titleOf(h);
    return `<div class="${cls}"${at}><h3>${label}</h3><div class="blockbody">${inner()}</div></div>`;
  };

  const frame = (h) => {
    const notes = [];
    const env = colorOf(h);
    const opt = (h.props.BEAMER_OPT ?? '').replace(/^\[|\]$/g, '').split(',').map((x) => x.trim()).filter(Boolean);
    const plain = env === 'fullframe' || opt.includes('plain');
    const a = step(h.props.BEAMER_ACT);
    const content = body(h, notes) + children(h).map((c) => blockHtml(c, notes)).join('');
    slides.push({ kind: 'frame', h, section, id: h.id, plain, top: opt.includes('t'), title: titleOf(h), html: content, notes, act: a });
  };
  // a subtree exported as a deck: its headline is the title and the headlines below it count from level 1
  const base = asSubtree ? 1 : 0;
  const walk = (list) => {
    for (const h of list) {
      if (h.dropped) continue;
      const env = colorOf(h);
      if (env === 'appendix') {
        // what follows is the appendix: its own text gets a slide, and the frames after it carry its name
        section = 'Appendix';
        const notes = [];
        const html = body(h, notes);
        if (html.trim()) slides.push({ kind: 'frame', cls: 'appendix', h, section, id: h.id, plain: false, top: false, title: titleOf(h), html, notes, act: null });
        walk(children(h));
        continue;
      }
      if (env === 'againframe') {
        // the same frame again with more on it; the frame it repeats is looked up once every frame is known
        const raw = h.props.BEAMER_REF ?? '';
        const notes = [];
        slides.push({ kind: 'again', cls: 'frame again', h, ref: raw, section, id: h.id, plain: false, top: false, title: '', html: '', notes, act: step(h.props.BEAMER_ACT) });
        continue;
      }
      // a headline with a frame inside it is a section, whatever its level
      const hasFrame = (x) => children(x).some((c) => ['frame', 'fullframe'].includes(colorOf(c)) || hasFrame(c));
      if (env === 'frame' || env === 'fullframe' || (h.depth - base >= frameLevel && !hasFrame(h))) { if (h.depth === 1 && frameLevel === 1) section = ''; frame(h); continue; }
      sections.push({ title: titleOf(h), id: h.id });
      section = titleOf(h);
      walk(children(h));
    }
  };
  walk(asSubtree && roots.length === 1 ? children(roots[0]) : roots);
  if (asSubtree && roots.length === 1 && slides.length === 0) frame(roots[0]);
  for (const s of slides) {
    if (s.kind !== 'again') continue;
    const target = s.ref.startsWith('#') ? live.find((x) => x.props.CUSTOM_ID === s.ref.slice(1)) : live.find((x) => x.title.trim().toLowerCase() === s.ref.replace(/^\*/, '').trim().toLowerCase());
    const of = target && slides.find((x) => x.kind === 'frame' && x.h === target);
    if (!of) throw new ExportError(`Unable to resolve link: "${s.ref.startsWith('#') ? s.ref : s.ref.startsWith('*') ? s.ref : `*${s.ref}`}"`);
    Object.assign(s, { kind: 'frame', cls: 'frame again', plain: of.plain, top: of.top, title: of.title, html: of.html });
  }

  // title, outline
  const title = asSubtree ? roots[0]?.title ?? '' : o.title ?? '';
  const subtitle = keywordOf(text, 'SUBTITLE');
  const author = typeof o.author === 'string' ? o.author : o.author === false ? '' : opts.user ?? '';
  const institute = /\\institute\{([^}]*)\}/.exec(text)?.[1] ?? '';
  const date = o.date === false ? '' : typeof o.date === 'string' ? o.date : (opts.now ?? new Date()).toISOString().slice(0, 10);
  const themeName = THEME_NAMES[(opts.theme ?? keywordOf(text, 'BEAMER_THEME') ?? 'default').toLowerCase()] ?? 'default';
  const th = THEMES[themeName];
  const lead = [];
  if (title) lead.push(`<section class="slide title"><h1>${inline(title, ctx)}</h1>${subtitle ? `<h2>${escapeHtml(subtitle)}</h2>` : ''}${author ? `<p class="author">${escapeHtml(author)}</p>` : ''}${institute ? `<p class="institute">${escapeHtml(institute)}</p>` : ''}${date ? `<p class="date">${escapeHtml(date)}</p>` : ''}</section>`);
  if (o.toc !== false) {
    const items = sections.length ? sections.map((s) => s.title) : slides.map((s) => s.title);
    if (items.length) lead.push(`<section class="slide outline"><header><h2>Outline</h2></header><ol>${items.map((t) => `<li>${t}</li>`).join('')}</ol></section>`);
  }
  const frames = slides.map((s) => {
    const fnotes = ctx.notes.splice(0).map((n) => {
      const def = n.inline !== undefined ? n.inline : (ctx.fnDefs.get(n.label ?? '')?.lines ?? []).join(' ').trim();
      return `<p class="footnote"><sup>${n.number}</sup> ${inline(def, ctx)}</p>`;
    }).join('');
    return `<section class="slide ${s.cls ?? 'frame'}${s.plain ? ' plain' : ''}${s.top ? ' top' : ''}"${s.section ? ` data-section="${escapeHtml(s.section.replace(/<[^>]*>/g, ''))}"` : ''}>${s.plain ? '' : `<header><h2>${s.title}</h2></header>`}<div class="content"${s.act !== null ? ` data-step="${s.act}"` : ''}>${s.html}</div>${fnotes}${s.notes.length ? `<aside class="notes">${s.notes.join('')}</aside>` : ''}</section>`;
  });
  const css = `:root{--bg:${th.bg};--fg:${th.fg};--accent:${th.accent};--bar:${th.bar};--bar-fg:${th.barText ?? th.fg};--muted:${th.muted}}
*{box-sizing:border-box}html,body{margin:0;height:100%;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;overflow:hidden}
#deck{height:100%}.slide{display:none;position:absolute;inset:0 0 28px 0;padding:4vmin 6vw;overflow:auto;font-size:clamp(16px,3.2vmin,34px);line-height:1.4}
.slide.current{display:block}.slide.title{text-align:center;display:none;flex-direction:column;justify-content:center}.slide.title.current{display:flex}
.slide.title h1{font-size:2.2em;margin:.2em 0;color:var(--accent)}.slide.title h2{font-weight:400;margin:0 0 1em}.slide .author,.slide .institute,.slide .date{margin:.2em 0;color:var(--muted)}
.slide header{margin:-4vmin -6vw 1em;padding:.5em 6vw;background:var(--bar);color:var(--bar-fg)}.slide header h2{margin:0;font-size:1.3em;color:inherit}
.slide.plain header{display:none}.slide.top .content{align-self:flex-start}
.block{margin:.8em 0;border-radius:6px;overflow:hidden;border:1px solid color-mix(in srgb,var(--accent) 40%,transparent)}.block>h3{margin:0;padding:.25em .7em;background:var(--accent);color:#fff;font-size:1em}.blockbody{padding:.4em .8em}
.block.alert>h3{background:#b3261e}.block.example>h3{background:#2e7d32}.block .kind{font-weight:600}
.columns{display:flex;gap:2vw;align-items:flex-start}.column{min-width:0}
pre{background:color-mix(in srgb,var(--fg) 8%,transparent);padding:.5em .7em;border-radius:6px;overflow:auto;font-size:.8em}code{font-family:ui-monospace,Menlo,Consolas,monospace}
img{max-width:100%;max-height:60vh}table{border-collapse:collapse}td,th{padding:.15em .6em}.org-right{text-align:right}.org-center{text-align:center}
.slide blockquote{margin:.8em 0 .8em 1.5em;font-style:italic}.slide blockquote.verse{white-space:pre-line}
.hidden{visibility:hidden}a{color:var(--accent)}.footnote{font-size:.6em;color:var(--muted);margin:.2em 0}
.notes{display:none}body.notes-on .slide.current .notes{display:block;position:fixed;left:0;right:0;bottom:28px;max-height:35vh;overflow:auto;padding:.6em 6vw;background:var(--bar);color:var(--bar-fg);font-size:.7em}
#bar{position:fixed;left:0;right:0;bottom:0;height:28px;display:flex;align-items:center;justify-content:space-between;padding:0 12px;font-size:13px;background:var(--bar);color:var(--bar-fg)}
#bar i{position:absolute;left:0;top:0;height:3px;background:var(--accent);width:0}#bar button{border:0;background:transparent;color:inherit;font:inherit;padding:2px 8px}
body.overview #deck{overflow:auto;position:absolute;inset:0 0 28px 0;display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px;padding:12px}
body.overview .slide{display:block;position:relative;inset:auto;height:170px;overflow:hidden;font-size:9px;border:1px solid var(--muted);cursor:pointer}body.overview .slide.current{outline:3px solid var(--accent)}body.overview .hidden{visibility:visible}
@media print{@page{size:landscape;margin:0}html,body{height:auto;overflow:visible}#bar{display:none}.slide{display:block!important;position:relative;inset:auto;height:100vh;page-break-after:always;overflow:hidden}.hidden{visibility:visible}.notes{display:none!important}}`;
  const script = SLIDE_SCRIPT;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title.replace(/<[^>]*>/g, ''))}</title>
${author ? `<meta name="author" content="${escapeHtml(author)}" />\n` : ''}<meta name="generator" content="Serita" />
<style>
${css}
</style>
</head>
<body class="theme-${themeName}">
<main id="deck">
${[...lead, ...frames].join('\n')}
</main>
<div id="bar"><i id="prog"></i><span><button id="b-prev" aria-label="Previous">‹</button><button id="b-next" aria-label="Next">›</button></span><span id="count"></span><span><button id="b-notes">Notes</button><button id="b-over">Overview</button></span></div>
<script>
${script}
</script>
</body>
</html>
`;
}

export const slideThemes = Object.keys(THEMES);
void isBlank;
