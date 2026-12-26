import { emacsRegexp, hasUpper } from '../../core/regexp.js';

// Incremental search, as Emacs does it by default: case is ignored unless the query
// contains an uppercase letter. Positions are UTF-16 offsets into the text.

/** Lowercases without changing the length of the text, so offsets stay valid. */
const fold = (s) => Array.from(s, (c) => { const l = c.toLowerCase(); return l.length === c.length ? l : c; }).join('');

export const isCaseSensitive = (query) => query !== fold(query);

/** Whether the query is looked for as a regexp, because its spaces or letters stand for more than themselves. */
export const isLoose = (query, { lax, folding }) => folding || (lax && query.includes(' '));

const quoted = (s) => s.replace(/[\\.*+?[^$]/g, '\\$&');
const bare = (c) => c.normalize('NFKD').replace(/\p{M}/gu, '');
const QUOTES = { "'": '‘’‚‛', '"': '“”„‟«»', '`': '‘‛' };
/** The Emacs regexp a plain query stands for: its spaces as any run of spaces and tabs (lax), its letters with or without accents (folding, for the letters of `text`). */
export function looseRegexp(query, text, { lax, folding }) {
  const plain = folding && bare(query) === query; // a query that has an accent itself is looked for as it is
  const others = plain ? [...new Set(text)].filter((c) => c > '\u007f') : [];
  const like = isCaseSensitive(query) ? (o, c) => bare(o) === c : (o, c) => bare(o).toLowerCase() === c.toLowerCase();
  const one = (c) => {
    if (!plain) return quoted(c);
    const same = others.filter((o) => like(o, c) || (QUOTES[c] ?? '').includes(o));
    return `${same.length ? `\\(?:${[quoted(c), ...same].join('\\|')}\\)` : quoted(c)}${/\p{L}/u.test(c) && others.some((o) => /\p{M}/u.test(o)) ? '[\u0300-\u036f]*' : ''}`;
  };
  return query.split(/( +)/).map((part) => (lax && part.startsWith(' ') ? '[ \t]+' : [...part].map(one).join(''))).join('');
}

/**
 * The next match of an Emacs regexp. Forward: the first match starting at or after `from`. Backward: the last match starting before `from`.
 * Throws the regexp's error message when the pattern is not valid.
 */
function searchRegexp(text, pattern, { from, backward, wrap, asked = null, limit = Infinity }) {
  const re = emacsRegexp(pattern, !(asked ?? hasUpper(pattern)));
  const found = (m, wrapped) => (m ? { start: m.index, end: m.index + m[0].length, wrapped } : null);
  if (!backward) {
    re.lastIndex = from;
    const m = re.exec(text);
    if (m || !wrap) return found(m, false);
    re.lastIndex = 0;
    return found(re.exec(text), true);
  }
  const at = new RegExp(re.source, re.flags.replace('g', '') + 'y');
  const back = (hi, lo, wrapped) => {
    for (let i = hi; i >= lo; i--) { at.lastIndex = i; const m = at.exec(text); if (m && m.index + m[0].length <= limit) return found(m, wrapped); }
    return null;
  };
  return back(from - 1, 0, false) ?? (wrap ? back(text.length, from, true) : null);
}

/**
 * Finds the next match. Forward: the first match starting at or after `from`.
 * Backward: the last match ending at or before `from`. When there is none, the result is null, as in Emacs where the search
 * fails first; with `wrap` it goes on from the other end of the text and says so. Null also when the text does not contain the query.
 * With `lax`, spaces and tabs in the query match any run of them; with `folding`, a letter matches the same letter with an accent.
 * `limit` is where a match for loose text searched backward has to end by.
 * @param {string} text
 * @param {string} query
 * @param {{ from: number, backward?: boolean, wrap?: boolean, regexp?: boolean, exact?: boolean | null, lax?: boolean, folding?: boolean, limit?: number }} o  `exact` true or false says whether case counts; null goes by the query
 * @returns {{ start: number, end: number, wrapped: boolean } | null}
 */
export function search(text, query, { from, backward = false, wrap = false, regexp = false, exact: asked = null, lax = false, folding = false, limit = Infinity }) {
  if (query === '') return null;
  if (!regexp && isLoose(query, { lax, folding })) return searchRegexp(text, looseRegexp(query, text, { lax, folding }), { from, backward, wrap, limit, asked: asked ?? isCaseSensitive(query) });
  if (regexp) return searchRegexp(text, query, { from, backward, wrap, asked });
  const exact = asked ?? isCaseSensitive(query);
  const hay = exact ? text : fold(text);
  const q = exact ? query : fold(query);
  const hit = (i, wrapped) => (i < 0 ? null : { start: i, end: i + q.length, wrapped });
  const again = (i) => (wrap ? hit(i, true) : null);
  if (backward) {
    const first = from - q.length;
    const i = first < 0 ? -1 : hay.lastIndexOf(q, first);
    return i >= 0 ? hit(i, false) : again(hay.lastIndexOf(q));
  }
  const i = hay.indexOf(q, from);
  return i >= 0 ? hit(i, false) : again(hay.indexOf(q));
}
