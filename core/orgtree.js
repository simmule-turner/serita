// An element tree of an Org buffer, fitted to the answers of Emacs 30.1 for M-{, M-}, C-M-a, C-M-e and C-M-h (conformance 0.1.141 to 0.1.145).
// Written from those answers only; no Emacs source was read.
import { withBullets } from './editsettings.js';
const HEAD = /^(\*+)[ \t]/;
const ITEM = withBullets((b) => new RegExp(`^([ \\t]*)(${b})([ \\t]|$)`));
const BLANK = /^[ \t]*$/;
// What precedes an item's first element: the bullet, then an optional counter, checkbox and "tag ::" (Emacs 30.1, conformance 0.1.150).
const LEAD = withBullets((b) => new RegExp(`^[ \\t]*(?:${b})(?:[ \\t]+|$)(?:\\[@\\d+\\][ \\t]+)?(?:\\[[ X-]\\][ \\t]+)?(?:[^\\n]*?[ \\t]::(?:[ \\t]+|$))?`));

// The parts of Org's syntax that start an element, as the public syntax description (orgmode.org/worg/org-syntax.html) gives them.
const AFFILIATED = /^[ \t]*#\+(?:caption|data|headers?|label|name|plot|resname|results?|source|srcname|tblname|attr_[-_A-Za-z0-9]+)(?:\[.*\])?:/i;
const KEYWORD = /^[ \t]*#\+\S+:/;
const COMMENT = /^[ \t]*#( |$)/;
const TABLE = /^[ \t]*\|/;
const TBLFM = /^[ \t]*#\+TBLFM:/i;
const FIXED = /^[ \t]*:( |$)/;
const RULE = /^[ \t]*-{5,}[ \t]*$/;
const FNDEF = /^\[fn:[-_\p{L}\p{N}]+\]/u;
const CLOCK = /^[ \t]*CLOCK:/;
const PLANNING = /^[ \t]*(?:SCHEDULED|DEADLINE|CLOSED):/;
const DRAWER = /^[ \t]*:([-_\p{L}\p{N}]+):[ \t]*$/u;
const DRAWER_END = /^[ \t]*:END:[ \t]*$/i;
const BLOCK = /^[ \t]*#\+BEGIN_(\S+)/i;
const LATEX = /^[ \t]*\\begin\{([A-Za-z0-9*]+)\}/;
const VERBATIM = /^(?:src|example|export|comment|verse)$/i;

function lineTable(text) {
  const ls = []; let o = 0;
  for (const s of text.split('\n')) { ls.push({ s: o, e: o + s.length, t: s }); o += s.length + 1; }
  if (ls.length && ls.at(-1).t === '' && text.endsWith('\n')) ls.pop();
  return ls;
}
const indent = (t) => /^[ \t]*/.exec(t)[0].length;

export function parseTree(text) {
  const L = lineTable(text);
  const N = L.length, endOf = (i) => (i >= N ? text.length : L[i].s);
  const mk = (type, begin, end, extra = {}) => ({ type, begin, end, children: [], parent: null, ...extra });
  const adopt = (p, kids) => { for (const k of kids) k.parent = p; p.children = kids; return p; };

  // Elements of lines [a, b) ; firstCol = the offset the first line's element starts at.
  function elements(a, b, firstCol = 0, ctxIndent = -1) {
    const out = []; let i = a, first = true;
    while (i < b) {
      if (BLANK.test(i === a && firstCol ? L[i].t.slice(firstCol) : L[i].t)) { i++; first = false; continue; }
      const col = first ? firstCol : 0; first = false;
      const t = i === a && col ? L[i].t.slice(col) : L[i].t, begin = L[i].s + (i === a ? col : 0);
      let el, j;
      const until = (from, re) => { for (let k = from; k < b; k++) if (re.test(L[k].t)) return k; return -1; };
      const endOfBlock = (k, name) => until(k + 1, new RegExp(`^[ \\t]*#\\+END_${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[ \\t]*$`, 'i'));
      const endOfLatex = (k, name) => until(k, new RegExp(`\\\\end\\{${name.replace(/\*/g, '\\*')}\\}[ \\t]*$`));
      // a line in a paragraph that begins another element ends it
      const starts = (k) => { const x = L[k].t; let m;
        if (BLANK.test(x) || HEAD.test(x) || ITEM().test(x) || TABLE.test(x) || KEYWORD.test(x) || COMMENT.test(x) || FIXED.test(x) || RULE.test(x) || FNDEF.test(x) || CLOCK.test(x)) return true;
        if ((m = DRAWER.exec(x)) && !DRAWER_END.test(x)) return until(k + 1, DRAWER_END) >= 0;
        if ((m = BLOCK.exec(x))) return endOfBlock(k, m[1]) >= 0;
        if ((m = LATEX.exec(x))) return endOfLatex(k, m[1]) >= 0;
        return false; };
      const run = (re, from) => { let k = from + 1; while (k < b && re.test(L[k].t)) k++; return k; };
      // #+name: and its like belong to the element right below them
      let at = i; const from = i;
      if (AFFILIATED.test(t)) { let k = i; while (k < b && AFFILIATED.test(L[k].t)) k++; if (k < b && !BLANK.test(L[k].t) && !HEAD.test(L[k].t) && !KEYWORD.test(L[k].t) && !ITEM().test(L[k].t)) at = k; }
      i = at;
      const u = at === from ? t : L[at].t;
      const m = DRAWER.exec(u); const bl = BLOCK.exec(u); const tx = LATEX.exec(u);
      if (m && !DRAWER_END.test(u) && (j = until(i + 1, DRAWER_END)) >= 0) {
        const own = m[1].toUpperCase() === 'PROPERTIES';
        el = mk(own ? 'property-drawer' : 'drawer', begin, 0);
        adopt(el, own ? props(i + 1, j) : elements(i + 1, j)); el.ce = L[j].s; j++;
      } else if (bl && (j = endOfBlock(i, bl[1])) >= 0) {
        el = mk('block', begin, 0);
        if (!VERBATIM.test(bl[1])) { adopt(el, elements(i + 1, j)); el.ce = L[j].s; }
        j++;
      } else if (tx && (j = endOfLatex(i, tx[1])) >= 0) { el = mk('latex-environment', begin, 0); j++; }
      else if (FNDEF.test(u)) {
        let blanks = 0; j = i + 1;
        while (j < b && !FNDEF.test(L[j].t)) { if (BLANK.test(L[j].t)) { if (++blanks >= 2) break; } else blanks = 0; j++; }
        while (j > i + 1 && BLANK.test(L[j - 1].t)) j--;
        el = mk('footnote-definition', begin, 0);
        adopt(el, elements(i, j, /^\[[^\]]*\][ \t]*/.exec(u)[0].length)); el.ce = endOf(j);
      } else if (KEYWORD.test(u)) { el = mk('keyword', begin, 0); j = i + 1; }
      else if (COMMENT.test(u)) { j = run(COMMENT, i); el = mk('comment', begin, 0); }
      else if (FIXED.test(u)) { j = run(FIXED, i); el = mk('fixed-width', begin, 0); }
      else if (RULE.test(u)) { j = i + 1; el = mk('horizontal-rule', begin, 0); }
      else if (CLOCK.test(u)) { j = i + 1; el = mk('clock', begin, 0); }
      else if (TABLE.test(u)) {
        j = run(TABLE, i); el = mk('table', begin, 0);
        adopt(el, Array.from({ length: j - i }, (_, k) => mk('table-row', L[i + k].s, endOf(i + k + 1)))); el.ce = endOf(j);
        while (j < b && TBLFM.test(L[j].t)) j++;
      } else if (PLANNING.test(u) && i > 0 && HEAD.test(L[i - 1].t)) { el = mk('planning', begin, 0); j = i + 1; }
      else if (ITEM().test(u) && !(HEAD.test(u))) {
        const ind = indent(u); const items = []; j = i;
        while (j < b && ITEM().test(L[j].t) && !HEAD.test(L[j].t) && indent(L[j].t) === ind) {
          let k = j + 1, blanks = 0;
          while (k < b) {
            const inside = BLOCK.exec(L[k].t) && indent(L[k].t) > ind ? endOfBlock(k, BLOCK.exec(L[k].t)[1]) : -1; // the lines of a block count as its first one
            if (inside >= 0) { blanks = 0; k = inside + 1; continue; }
            if (BLANK.test(L[k].t)) { blanks++; if (blanks >= 2) break; k++; continue; }
            if (indent(L[k].t) <= ind) break;
            blanks = 0; k++;
          }
          let ke = k; while (ke > j + 1 && BLANK.test(L[ke - 1].t)) ke--;
          const it = mk('item', L[j].s, 0);
          adopt(it, elements(j, ke, LEAD().exec(L[j].t)[0].length));
          it.iend = ke; it.ce = endOf(ke); items.push(it); j = ke;
          while (j < b && BLANK.test(L[j].t) && j < k) j++;
          if (blanks >= 2 && j === k) { /* two blank lines end the list */ break; }
          if (j >= b || !ITEM().test(L[j]?.t ?? '') || indent(L[j].t) !== ind) break;
        }
        el = mk('plain-list', begin, 0); adopt(el, items); el.ce = items.at(-1).ce;
        // `j` is the line after the last item; trailing blanks are consumed below
      } else {
        j = i + 1;
        while (j < b && !starts(j)) j++;
        el = mk('paragraph', begin, 0);
      }
      // trailing blank lines belong to the element
      let k = j; while (k < b && BLANK.test(L[k].t)) k++;
      const endLine = k;
      setEnd(el, endOf(endLine));
      out.push(el); i = endLine;
    }
    return out;
  }
  function props(a, b) { const out = []; for (let i = a; i < b; i++) out.push(mk('node-property', L[i].s, endOf(i + 1))); return out; }
  function setEnd(el, end) { el.end = end; if (el.type === 'plain-list') { const it = el.children; for (let q = 0; q < it.length; q++) it[q].end = q + 1 < it.length ? it[q + 1].begin : end; } }

  // Headlines.
  const root = mk('root', 0, text.length);
  const heads = []; L.forEach((l, i) => { if (HEAD.test(l.t)) heads.push(i); });
  const firstHead = heads[0] ?? N;
  const kids = [];
  if (firstHead > 0) { const sec = mk('section', 0, endOf(firstHead)); adopt(sec, elements(0, firstHead)); kids.push(sec); }
  function headline(idx, limitIdx) { // heads[idx]; its subtree ends at heads[limitIdx]
    const hi = heads[idx]; const lvl = HEAD.exec(L[hi].t)[1].length;
    let nxt = idx + 1; while (nxt < heads.length && HEAD.exec(L[heads[nxt]].t)[1].length > lvl) nxt++;
    const h = mk('headline', L[hi].s, endOf(nxt < heads.length ? heads[nxt] : N), { level: lvl });
    const sub = []; const bodyEnd = idx + 1 < heads.length && idx + 1 < nxt ? heads[idx + 1] : (nxt < heads.length ? heads[nxt] : N);
    if (hi + 1 < bodyEnd) { const sec = mk('section', L[hi + 1].s, endOf(bodyEnd)); adopt(sec, elements(hi + 1, bodyEnd)); if (sec.children.length) sub.push(sec); }
    for (let q = idx + 1; q < nxt;) { const c = headline(q); sub.push(c); let r = q + 1; while (r < nxt && HEAD.exec(L[heads[r]].t)[1].length > HEAD.exec(L[heads[q]].t)[1].length) r++; q = r; }
    adopt(h, sub); return h;
  }
  for (let q = 0; q < heads.length;) { const h = headline(q); kids.push(h); let r = q + 1; while (r < heads.length && HEAD.exec(L[heads[r]].t)[1].length > h.level) r++; q = r; }
  adopt(root, kids);
  return root;
}

/** The element at p: the outermost one that starts at p, else the innermost one that contains it. */
export function elementAtP(root, p, text) {
  let cur = root;
  for (;;) {
    const kid = cur.children.find((k) => p >= k.begin && p < k.end);
    if (!kid) return cur;
    if (kid.type === 'section') { cur = kid; continue; }
    if (p === kid.begin) return kid;
    if (kid.type === 'headline') { const hb = kid.children[0]?.begin ?? kid.end; if (p < hb) return kid; }
    if (!kid.children.length) return kid;
    if (kid.type !== 'headline' && p >= (kid.ce ?? kid.end)) return kid; // the lines after its contents: a last line, formulas, blank lines
    cur = kid;
  }
}
const sib = (e) => (e.type === 'headline' ? e.parent.children.filter((k) => k.type === 'headline') : e.parent.children);
const owner = (e) => { let q = e.parent; while (q && (q.type === 'section')) q = q.parent; return q; };

/** The heading when `p` is in the blank lines right under it, else null. */
function afterHeading(root, text, p) {
  const head = root.children.length ? (function find(n) { for (const k of n.children) { if (k.type === 'headline') { const sec = k.children[0]; if (sec && sec.type === 'section' && p >= sec.begin && p < (sec.children[0]?.begin ?? sec.end) && sec.begin === k.begin + text.slice(k.begin).indexOf('\n') + 1) return k; const r = find(k); if (r) return r; } } return null; })(root) : null;
  return head;
}
/** The element at `p` as M-h and the other element commands take it: on the blank lines under a heading it is the heading, after the last character the last element. */
export function treeElement(text, p) {
  const root = parseTree(text);
  return afterHeading(root, text, p) ?? elementAtP(root, p >= text.length && p > 0 ? p - 1 : p, text);
}
export function backward(text, p) {
  const root = parseTree(text);
  if (p >= text.length && p > 0) { const last = elementAtP(root, p - 1, text); if (last.type !== 'root' && last.type !== 'section' && last.begin < p) return { pos: last.begin }; }
  const h = afterHeading(root, text, p); if (h) return { pos: h.begin };
  let e = elementAtP(root, p >= text.length && text.length > 1 && text.endsWith('\n') ? text.lastIndexOf('\n', text.length - 2) + 1 : p, text);
  if (e.type === 'root' || e.type === 'section') return { error: 'Cannot move further up', pos: p };
  const s = sib(e), i = s.indexOf(e);
  const before = i > 0 && !(e.type === 'headline' && s[i - 1].level !== e.level); // a heading goes back to the one before it of the same level, else to its parent
  if (p > e.begin && !(e.type === 'headline' && before)) return { pos: e.begin };
  if (before) return { pos: s[i - 1].begin };
  const par = owner(e);
  if (par && par.type !== 'root') return { pos: par.begin };
  return { error: 'Cannot move further up', pos: p };
}
export function forward(text, p) {
  const root = parseTree(text); const e = afterHeading(root, text, p) ?? elementAtP(root, p, text);
  if (e.type === 'root' || e.type === 'section') return { error: 'Cannot move further down', pos: p };
  const s = sib(e), i = s.indexOf(e);
  if (i + 1 < s.length) return { pos: s[i + 1].begin };
  const par = e.parent;
  if (e.type === 'headline' && par.end >= text.length) return { error: 'Cannot move further down', pos: p }; // the last heading of the buffer has nothing after it, whatever it is under
  if (par.type === 'root') return { error: 'Cannot move further down', pos: p };
  if (par.type === 'item') {
    const after = text.slice(par.end);
    let ce = par.end; while (ce > par.begin && ce >= 2 && text[ce - 1] === '\n' && /^[ \t]*$/.test(text.slice(text.lastIndexOf('\n', ce - 2) + 1, ce - 1))) ce = text.lastIndexOf('\n', ce - 2) + 1;
    const blanks = text.slice(ce, par.end).split('\n').length - 1;
    if (blanks === 1 && ITEM().test(after) && !HEAD.test(after)) return { pos: par.end }; // one blank line, then another item: the list goes on
    return { pos: ce };
  }
  return { pos: par.end };
}

