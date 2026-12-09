// Diff mode for the *Diff* buffer: which face each line has, and the hunk movement keys.
// Written from the Emacs 30.1 conformance answers (0.1.146): the faces of every line of a *Diff* buffer (command and file lines diff-header,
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

const hunkStarts = (text) => {
  const faces = diffFaces(text);
  const starts = [];
  let at = 0;
  text.split('\n').forEach((row, i) => { if (faces[i].line === 'hunk') starts.push(at); at += row.length + 1; });
  return starts;
};

/** diff-hunk-next: the start of the next "@@" line after point, or null. */
export const nextHunk = (text, p) => hunkStarts(text).find((s) => s > p) ?? null;
/** diff-hunk-prev: the start of the nearest "@@" line before the line point is on, or null. */
export const prevHunk = (text, p) => {
  const here = text.lastIndexOf('\n', p - 1) + 1;
  return [...hunkStarts(text)].reverse().find((s) => s < here) ?? null;
};
