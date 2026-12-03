// M-TAB (completion-at-point) in Org: what can be completed where the cursor is. Pure; the app asks for candidates and inserts the choice.
import { ENTITIES } from './entities.js';

export const KEYWORDS = ['ARCHIVE', 'AUTHOR', 'CAPTION', 'CATEGORY', 'COLUMNS', 'CONSTANTS', 'DATE', 'DESCRIPTION', 'EMAIL', 'EXCLUDE_TAGS', 'EXPORT_FILE_NAME',
  'FILETAGS', 'HEADER', 'INCLUDE', 'LANGUAGE', 'LINK', 'MACRO', 'NAME', 'OPTIONS', 'PRIORITIES', 'PROPERTY', 'RESULTS', 'SELECT_TAGS', 'SEQ_TODO', 'SETUPFILE',
  'STARTUP', 'TAGS', 'TBLFM', 'TITLE', 'TODO', 'TYP_TODO'];
export const PROPERTIES = ['ARCHIVE', 'CATEGORY', 'CLOCK_MODELINE_TOTAL', 'COLUMNS', 'COOKIE_DATA', 'Effort', 'ID', 'LOGGING', 'ORDERED', 'STYLE', 'TIMESTAMP', 'VISIBILITY'];

const unique = (xs) => [...new Set(xs)];
const common = (xs, fold) => {
  let p = xs[0];
  for (const x of xs) { let i = 0; while (i < p.length && i < x.length && (fold ? p[i].toLowerCase() === x[i].toLowerCase() : p[i] === x[i])) i++; p = p.slice(0, i); }
  return p;
};

/**
 * What M-TAB completes at `offset`: { kind, from, to, candidates } where text from..to is replaced, or null when nothing here completes.
 * Candidates are already filtered by what is typed; `suffix` is what follows a sole completion (":" for names).
 * @param {string} text @param {number} offset @param {{ tags?: string[] }} [o] tags known to the buffer
 */
export function completionAt(text, offset, { tags = [] } = {}) {
  const ls = text.lastIndexOf('\n', offset - 1) + 1;
  const before = text.slice(ls, offset);
  const pick = (kind, from, all, { fold = false, suffix = '' } = {}) => {
    const typed = text.slice(from, offset);
    const ok = (c) => (fold ? c.toLowerCase().startsWith(typed.toLowerCase()) : c.startsWith(typed));
    return { kind, from, to: offset, typed, candidates: unique(all).filter(ok).sort(), suffix, fold };
  };
  let m;
  if (/^\*+ /.test(before) && (m = /[ \t]:([\w@#%:]*)$/.exec(before))) {
    const seg = m[1].slice(m[1].lastIndexOf(':') + 1);
    return pick('tag', offset - seg.length, tags, { suffix: ':' });
  }
  if ((m = /^[ \t]*#\+(\w*)$/.exec(before))) return pick('keyword', offset - m[1].length, KEYWORDS, { fold: true, suffix: ':' });
  if ((m = /^[ \t]*:([\w-]*)$/.exec(before))) {
    const up = text.slice(0, ls).split('\n');
    let inside = false;
    for (let i = up.length - 1; i >= 0; i--) { if (/^[ \t]*:END:[ \t]*$/i.test(up[i])) break; if (/^[ \t]*:PROPERTIES:[ \t]*$/i.test(up[i])) { inside = true; break; } }
    if (inside) {
      const used = [...text.matchAll(/^[ \t]*:([^\s:]+):/gm)].map((x) => x[1]).filter((k) => !/^(PROPERTIES|END|LOGBOOK)$/i.test(k));
      return pick('property', offset - m[1].length, [...PROPERTIES, ...used], { suffix: ':' });
    }
  }
  if ((m = /\\([A-Za-z]*)$/.exec(before))) return pick('entity', offset - m[1].length, Object.keys(ENTITIES));
  return null;
}

/** The text to put in place of from..to for the candidates: the sole completion, or the longest prefix they share. */
export function completeWith(r) {
  if (r.candidates.length === 0) return null;
  if (r.candidates.length === 1) return r.candidates[0] + r.suffix;
  return common(r.candidates, r.fold);
}
