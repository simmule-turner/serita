// An element tree of an Org buffer, fitted to the answers of Emacs 30.1 for M-{, M-}, C-M-a, C-M-e and C-M-h (conformance 0.1.141 to 0.1.145).
// Written from those answers only; no Emacs source was read.
const HEAD = /^(\*+)[ \t]/;
const ITEM = /^([ \t]*)([-+*]|\d+[.)])([ \t]|$)/;
const BLANK = /^[ \t]*$/;
// What precedes an item's first element: the bullet, then an optional counter, checkbox and "tag ::" (Emacs 30.1, conformance 0.1.150).
const LEAD = /^[ \t]*(?:[-+*]|\d+[.)])(?:[ \t]+|$)(?:\[@\d+\][ \t]+)?(?:\[[ X-]\][ \t]+)?(?:[^\n]*?[ \t]::(?:[ \t]+|$))?/;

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
      const m = /^[ \t]*:(\S+):[ \t]*$/.exec(t);
      const bl = /^[ \t]*#\+BEGIN_(\S+)/i.exec(t);
      if (m && m[1].toUpperCase() !== 'END' && (j = [...Array(b - i - 1).keys()].map((k) => i + 1 + k).find((k) => /^[ \t]*:END:[ \t]*$/i.test(L[k].t))) !== undefined) {
        el = mk(m[1].toUpperCase() === 'PROPERTIES' ? 'property-drawer' : 'drawer', begin, 0);
        const inner = m[1].toUpperCase() === 'PROPERTIES' ? props(i + 1, j) : elements(i + 1, j);
        adopt(el, inner); j++;
      } else if (bl && (j = [...Array(b - i - 1).keys()].map((k) => i + 1 + k).find((k) => new RegExp('^[ \\t]*#\\+END_' + bl[1] + '\\b', 'i').test(L[k].t))) !== undefined) {
        el = mk('block', begin, 0); j++;
      } else if (/^[ \t]*#\+\S+:/.test(t)) { el = mk('keyword', begin, 0); j = i + 1; }
      else if (/^[ \t]*(#|#[ \t].*)$/.test(t) || /^[ \t]*# /.test(t)) { j = i + 1; while (j < b && /^[ \t]*#( |$)/.test(L[j].t)) j++; el = mk('comment', begin, 0); }
      else if (/^[ \t]*\|/.test(t)) { j = i + 1; while (j < b && /^[ \t]*\|/.test(L[j].t)) j++; el = mk('table', begin, 0); }
      else if (/^[ \t]*(SCHEDULED|DEADLINE|CLOSED):/.test(t)) { el = mk('planning', begin, 0); j = i + 1; }
      else if (ITEM.test(t) && !(HEAD.test(t))) {
        const ind = indent(t); const items = []; j = i;
        while (j < b && ITEM.test(L[j].t) && !HEAD.test(L[j].t) && indent(L[j].t) === ind) {
          let k = j + 1, blanks = 0;
          while (k < b) {
            if (BLANK.test(L[k].t)) { blanks++; if (blanks >= 2) break; k++; continue; }
            if (indent(L[k].t) <= ind) break;
            blanks = 0; k++;
          }
          let ke = k; while (ke > j + 1 && BLANK.test(L[ke - 1].t)) ke--;
          const mm = ITEM.exec(L[j].t); const it = mk('item', L[j].s, 0);
          adopt(it, elements(j, ke, LEAD.exec(L[j].t)[0].length));
          it.iend = ke; items.push(it); j = ke;
          while (j < b && BLANK.test(L[j].t) && j < k) j++;
          if (blanks >= 2 && j === k) { /* two blank lines end the list */ break; }
          if (j >= b || !ITEM.test(L[j]?.t ?? '') || indent(L[j].t) !== ind) break;
        }
        el = mk('plain-list', items[0].begin, 0); adopt(el, items);
        // `j` is the line after the last item; trailing blanks are consumed below
      } else {
        j = i + 1;
        while (j < b && !BLANK.test(L[j].t) && !HEAD.test(L[j].t) && !ITEM.test(L[j].t) && !/^[ \t]*\|/.test(L[j].t)) j++; // a table row ends a paragraph (Emacs 30.1, 0.1.154)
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
    if (kid.type !== 'headline') { let ce = kid.end; while (ce > kid.begin && /^[ \t]*$/.test(text.slice(text.lastIndexOf('\n', ce - 2) + 1, ce - 1)) && text[ce - 1] === '\n') ce = text.lastIndexOf('\n', ce - 2) + 1; if (p >= ce) return kid; }
    cur = kid;
  }
}
const sib = (e) => (e.type === 'headline' ? e.parent.children.filter((k) => k.type === 'headline') : e.parent.children);
const owner = (e) => { let q = e.parent; while (q && (q.type === 'section')) q = q.parent; return q; };

/** A point in the blank lines right after a heading: the heading for moving back, the section's first element for moving forward. */
function afterHeading(root, text, p, forward) {
  const head = root.children.length ? (function find(n) { for (const k of n.children) { if (k.type === 'headline') { const sec = k.children[0]; if (sec && sec.type === 'section' && p >= sec.begin && p < (sec.children[0]?.begin ?? sec.end) && sec.begin === k.begin + text.slice(k.begin).indexOf('\n') + 1) return forward ? sec.children[0] ?? null : k; const r = find(k); if (r) return r; } } return null; })(root) : null;
  return head;
}
export function backward(text, p) {
  const root = parseTree(text); const h = afterHeading(root, text, p, false); if (h) return { pos: h.begin };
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
  const root = parseTree(text); const e = afterHeading(root, text, p, true) ?? elementAtP(root, p, text);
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
    if (blanks === 1 && ITEM.test(after) && !HEAD.test(after)) return { pos: par.end }; // one blank line, then another item: the list goes on
    return { pos: ce };
  }
  return { pos: par.end };
}

