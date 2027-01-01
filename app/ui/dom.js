// Small helpers for building page elements.

/** Flattens children and leaves out anything empty. */
export const kept = (kids) => kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false);

/** An element with properties (on* are listeners, class is the class name) and children. */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...(tag === 'button' ? kept(kids).map(labelOf) : kept(kids)));
  return el;
}

/** The signs that are drawn (app.css, .sign) and the name of each one's shape. */
const SHAPES = { '×': 'x', '✕': 'x', '✓': 'check', '✎': 'pen', '▸': 'right', '▾': 'down', '▲': 'up', '▼': 'fall', '☐': 'box', '☑': 'boxon', '☰': 'menu', '⋯': 'more', '⠿': 'grip', '⌨': 'keyboard', '⏎': 'wrap', '⚠': 'warn', '●': 'dot', '•': 'bullet', '◦': 'ring', '‹': 'back', '›': 'on', '↑': 'aup', '↓': 'adown', '←': 'aleft', '→': 'aright', '−': 'minus', '+': 'plus' };
/** One of those signs, as a shape of the height of the text and in its color. */
export const sign = (ch) => h('span', { class: `sign s-${SHAPES[ch]}` }, ch);
/** A label with the signs in it drawn; a label with none stays the text it is. */
export const signs = (text) => { const parts = String(text).split(/([‹›←→↑↓✓✎])/); return parts.length === 1 ? [text] : parts.filter((x) => x !== '').map((x) => (SHAPES[x] ? sign(x) : x)); };
/** What a button says: a sign alone, or a ‹ before the name of where it goes back to, is drawn. */
const labelOf = (x) => (typeof x !== 'string' ? x : Object.hasOwn(SHAPES, x) ? sign(x) : x.startsWith('‹ ') ? h('span', { class: 'goback' }, sign('‹'), x.slice(1)) : x);
