// Diff mode for the *Diff* buffer: which face each line has, and the hunk movement keys.
// Written from the Emacs 30.1 conformance answers (0.1.146, 0.1.149): the faces of every line of a *Diff* buffer (command and file lines diff-header,
// the file names diff-file-header, "@@" lines diff-hunk-header, "+" lines diff-indicator-added then diff-added, other lines diff-context)
// and the bindings of n, p, TAB, M-n, M-p and q. No Emacs source was read.

/**
 * The face of each line: { line, spans } with `line` one of header, hunk, added, removed, context and `spans` the parts with another face:
 * { from, to, cls } in the line's columns. A hunk is followed by its line counts, so a "--- x" line inside a hunk is a removed line.
 * @param {string} text
 * @returns {{ line: string, spans: { from: number, to: number, cls: string }[] }[]}
 */
export function diffFaces(text) {
  const rows = text.split('\n');
  const out = [];
  let old = 0;
  let neu = 0;
  for (const row of rows) {
    const inHunk = old > 0 || neu > 0;
    const hunk = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(row);
    if (hunk && !inHunk) {
      old = hunk[1] === undefined ? 1 : Number(hunk[1]);
      neu = hunk[2] === undefined ? 1 : Number(hunk[2]);
      out.push({ line: 'hunk', spans: [] });
    } else if (inHunk && row.startsWith('+')) { neu--; out.push({ line: 'added', spans: [{ from: 0, to: 1, cls: 'df-ind-added' }] }); }
    else if (inHunk && row.startsWith('-')) { old--; out.push({ line: 'removed', spans: [{ from: 0, to: 1, cls: 'df-ind-removed' }] }); }
    else if (inHunk && row.startsWith(' ')) { old--; neu--; out.push({ line: 'context', spans: [] }); }
    else if (!inHunk && /^(?:--- |\+\+\+ )/.test(row)) out.push({ line: 'header', spans: [{ from: 4, to: row.length, cls: 'df-file' }] });
    else if (!inHunk && /^diff /.test(row)) out.push({ line: 'header', spans: [] });
    else out.push({ line: 'context', spans: [] });
  }
  return out;
}

const HUNK = /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/;
/**
 * The places the movement keys look for: each hunk as { start, match, end } (the start of its "@@" line, the end of the "@@ ... @@" text, and the start of
 * the line after its last line, as the counts of the "@@" line say) and each file as { start, match } (its "---" line, and the end of the "@@ ... @@" text
 * of its first hunk, where the "---", "+++" and "@@" lines end).
 */
const targets = (text) => {
  const hunks = [];
  const files = [];
  let at = 0;
  let old = 0;
  let neu = 0;
  let open = null;
  const rows = text.split('\n');
  rows.forEach((row, i) => {
    const header = HUNK.exec(row);
    if (open === null && header) {
      const m = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(row);
      old = m[1] === undefined ? 1 : Number(m[1]);
      neu = m[2] === undefined ? 1 : Number(m[2]);
      open = { start: at, match: at + header[0].length, end: at + row.length + 1 };
      hunks.push(open);
      const f = files.at(-1);
      if (f && f.match === null) f.match = open.match;
    } else if (open !== null) {
      const c = row[0];
      if (c === '+') neu--; else if (c === '-') old--; else if (c === ' ') { old--; neu--; }
      open.end = at + row.length + 1;
      if (old <= 0 && neu <= 0) open = null;
    } else if (row.startsWith('--- ') && (rows[i + 1] ?? '').startsWith('+++ ')) files.push({ start: at, match: null });
    at += row.length + 1;
  });
  return { hunks, files: files.filter((f) => f.match !== null) };
};
const forwardIn = (list, endOf, p) => {
  const next = list.find((h) => h.start > p);
  if (next) return next.start;
  const last = list[list.length - 1];
  return last && p === last.start ? endOf : null; // at the very start of the last one: to the end of it
};

/** diff-hunk-next: the start of the next "@@" line after point; at the very start of the last hunk's "@@" line, the end of that hunk; otherwise null ("No next hunk"). */
export const nextHunk = (text, p) => { const t = targets(text); return forwardIn(t.hunks, t.hunks.at(-1)?.end, p); };
/** diff-hunk-prev: the start of the nearest "@@" line whose "@@ ... @@" text ends at or before point, or null ("No previous hunk"). */
export const prevHunk = (text, p) => [...targets(text).hunks].reverse().find((h) => h.match <= p)?.start ?? null;
/** diff-file-next: the start of the next "---" line after point; at the very start of the last one, the end of the last hunk; otherwise null ("No next file"). */
export const nextFile = (text, p) => { const t = targets(text); return forwardIn(t.files, t.hunks.at(-1)?.end, p); };
/** diff-file-prev: the start of the nearest "---" line whose "---", "+++" and first "@@" lines end at or before point, or null ("No previous file"). */
export const prevFile = (text, p) => [...targets(text).files].reverse().find((f) => f.match <= p)?.start ?? null;
