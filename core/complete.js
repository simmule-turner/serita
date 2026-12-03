// M-TAB (completion-at-point) in Org: what can be completed where the cursor is. Pure; the app asks for candidates and inserts the choice.
import { ENTITIES } from './entities.js';

// The lists are Org 9.7's own (pcomplete-completions-at-point in Emacs 30.1): keywords, block names, #+OPTIONS keys, #+STARTUP values, property names.
export const KEYWORDS = ['ARCHIVE', 'ATTR_CENTER', 'ATTR_COMMENT', 'ATTR_EXAMPLE', 'ATTR_EXPORT', 'ATTR_QUOTE', 'ATTR_SRC', 'ATTR_VERSE', 'AUTHOR', 'BIBLIOGRAPHY', 'BIND', 'CAPTION', 'CATEGORY', 'CITE_EXPORT', 'COLUMNS', 'CREATOR', 'DATA', 'DATE', 'DESCRIPTION', 'DRAWERS', 'EMAIL', 'EXCLUDE_TAGS', 'EXPORT_FILE_NAME', 'FILETAGS', 'HEADER', 'HEADERS', 'INCLUDE', 'INDEX', 'KEYWORDS', 'LABEL', 'LANGUAGE', 'MACRO', 'NAME', 'OPTIONS', 'PLOT', 'PRINT_BIBLIOGRAPHY', 'PRIORITIES', 'PROPERTY', 'RESNAME', 'RESULT', 'RESULTS', 'SELECT_TAGS', 'SEQ_TODO', 'SETUPFILE', 'SOURCE', 'SRCNAME', 'STARTUP', 'TAGS', 'TBLNAME', 'TITLE', 'TODO', 'TYP_TODO'];
export const BLOCKS = ['CENTER', 'COMMENT', 'EXAMPLE', 'EXPORT', 'QUOTE', 'SRC', 'VERSE'];
export const OPTIONS = ['\'', '*', '-', ':', '<', 'H', '\\\\n', '^', 'arch', 'author', 'c', 'creator', 'd', 'date', 'e', 'email', 'f', 'inline', 'num', 'p', 'pri', 'stat', 'tags', 'tasks', 'tex', 'timestamp', 'toc', 'todo', '|'];
export const STARTUP = ['align', 'beamer', 'constSI', 'constcgs', 'content', 'customtime', 'descriptivelinks', 'entitiesplain', 'entitiespretty', 'fnadjust', 'fnanon', 'fnauto', 'fnconfirm', 'fninline', 'fnlocal', 'fnplain', 'fnprompt', 'fold', 'hideblocks', 'hidedrawers', 'hidestars', 'indent', 'inlineimages', 'latexpreview', 'literallinks', 'logdone', 'logdrawer', 'lognoteclock-out', 'lognotedone', 'lognoteredeadline', 'lognoterefile', 'lognoterepeat', 'lognotereschedule', 'logredeadline', 'logrefile', 'logrepeat', 'logreschedule', 'logstatesreversed', 'noalign', 'nofnadjust', 'nofninline', 'nofold', 'nohideblocks', 'nohidedrawers', 'noindent', 'noinlineimages', 'nolatexpreview', 'nologdone', 'nologdrawer', 'nolognoteclock-out', 'nologredeadline', 'nologrefile', 'nologrepeat', 'nologreschedule', 'nologstatesreversed', 'nonum', 'noptag', 'num', 'odd', 'oddeven', 'overview', 'show2levels', 'show3levels', 'show4levels', 'show5levels', 'showall', 'showeverything', 'showstars', 'shrink'];
export const PROPERTIES = ['ARCHIVE', 'CLOCK_MODELINE_TOTAL', 'COLUMNS', 'COOKIE_DATA', 'CUSTOM_ID', 'DESCRIPTION', 'EFFORT', 'EXPORT_AUTHOR', 'EXPORT_DATE', 'EXPORT_FILE_NAME', 'EXPORT_OPTIONS', 'EXPORT_TEXT', 'EXPORT_TITLE', 'HTML_CONTAINER_CLASS', 'LOCATION', 'LOGGING', 'LOG_INTO_DRAWER', 'NOBLOCKING', 'ORDERED', 'ORG-IMAGE-ACTUAL-WIDTH', 'REPEAT_TO_STATE', 'STYLE', 'SUMMARY', 'TABLE_EXPORT_FILE', 'TABLE_EXPORT_FORMAT', 'UNNUMBERED', 'VISIBILITY'];

const unique = (xs) => [...new Set(xs)];
const common = (xs) => {
  let p = xs[0];
  for (const x of xs) { let i = 0; while (i < p.length && i < x.length && p[i] === x[i]) i++; p = p.slice(0, i); }
  return p;
};
/** Org offers every keyword and property name in both capitals and lower case, and matches what you typed exactly. */
const bothCases = (xs) => xs.flatMap((x) => [x, x.toLowerCase()]);
const blockNames = () => BLOCKS.flatMap((b) => [`BEGIN_${b}`, `END_${b}`]).map((b) => (b === 'BEGIN_SRC' || b === 'BEGIN_EXPORT' ? b + ' ' : b));

/**
 * What M-TAB completes at `offset`: { kind, from, to, typed, candidates } where text from..to is replaced, or null when nothing here completes.
 * Candidates carry their own ending (": " after a keyword or property name, ":" after a tag) and are already filtered by what is typed.
 * @param {string} text @param {number} offset @param { tags?: string[], todo?: string[] } [o] tags and TODO keywords known to the buffer
 */
export function completionAt(text, offset, { tags = [], todo = [] } = {}) {
  const ls = text.lastIndexOf('\n', offset - 1) + 1;
  const before = text.slice(ls, offset);
  const pick = (kind, from, all) => {
    const typed = text.slice(from, offset);
    return { kind, from, to: offset, typed, candidates: unique(all).filter((c) => c.startsWith(typed)).sort() };
  };
  let m;
  if (/^\*+ /.test(before) && (m = /[ \t]:([\w@#%:]*)$/.exec(before))) {
    const seg = m[1].slice(m[1].lastIndexOf(':') + 1);
    return pick('tag', offset - seg.length, tags.map((t) => t + ':'));
  }
  if ((m = /^[ \t]*#\+(options|startup):[ \t]+(?:\S+[ \t]+)*(\S*)$/i.exec(before))) {
    return m[1].toLowerCase() === 'options' ? pick('option', offset - m[2].length, OPTIONS.map((o) => o + ':')) : pick('startup', offset - m[2].length, STARTUP);
  }
  if ((m = /^[ \t]*#\+(\w*)$/.exec(before))) return pick('keyword', offset - m[1].length, bothCases([...KEYWORDS.map((k) => k + ': '), ...blockNames()]));
  if ((m = /^[ \t]*:([\w-]*)$/.exec(before))) {
    const up = text.slice(0, ls).split('\n');
    let inside = false;
    for (let i = up.length - 1; i >= 0; i--) { if (/^[ \t]*:END:[ \t]*$/i.test(up[i])) break; if (/^[ \t]*:PROPERTIES:[ \t]*$/i.test(up[i])) { inside = true; break; } }
    if (inside) {
      const used = [...text.matchAll(/^[ \t]*:([^\s:]+):/gm)].map((x) => x[1]).filter((k) => !/^(PROPERTIES|END|LOGBOOK)$/i.test(k));
      return pick('property', offset - m[1].length, [...bothCases(PROPERTIES), ...used].map((p) => p + ': '));
    }
  }
  if ((m = /^\*+ (\w*)$/.exec(before)) && todo.length) return pick('todo', offset - m[1].length, todo);
  if ((m = /\\([A-Za-z]*)$/.exec(before))) return pick('entity', offset - m[1].length, Object.keys(ENTITIES));
  return null;
}

/** The text to put in place of from..to: the sole candidate, or the longest prefix the candidates share. */
export function completeWith(r) {
  if (r.candidates.length === 0) return null;
  return r.candidates.length === 1 ? r.candidates[0] : common(r.candidates);
}
