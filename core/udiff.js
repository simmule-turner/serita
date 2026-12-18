// A unified diff (diff -u) of two texts, in the format GNU diff prints, as `diff-buffer-with-file` shows it.
// Written from the output Emacs 30.1 gave for the probe cases; no diff source was read.

const split = (t) => {
  if (t === '') return { lines: [], noEol: false };
  const noEol = !t.endsWith('\n');
  const lines = (noEol ? t : t.slice(0, -1)).split('\n');
  if (noEol) lines[lines.length - 1] += '\0'; // a last line with no newline differs from the same line with one
  return { lines, noEol };
};

/** Pairs [i, j] of equal lines of a and b: a longest common subsequence, between the shared head and tail. */
function common(a, b) {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const n = a.length - head - tail;
  const m = b.length - head - tail;
  const pairs = [];
  for (let i = 0; i < head; i++) pairs.push([i, i]);
  const t = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[head + i] === b[head + j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[head + i] === b[head + j]) { pairs.push([head + i, head + j]); i++; j++; } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
  }
  for (let k = 0; k < tail; k++) pairs.push([a.length - tail + k, b.length - tail + k]);
  return pairs;
}

/**
 * The hunks of `diff -u` between `a` and `b`, each line prefixed with ' ', '-' or '+'; '' when the texts are equal.
 * A last line with no newline is followed by "\ No newline at end of file".
 * `settle(aLines, bLines, same)` may return another list of equal-line pairs (git moves a change up or down among equal lines).
 */
export function unifiedDiff(a, b, context = 3, settle = (x, y, pairs) => pairs) {
  const A = split(a);
  const B = split(b);
  const same = settle(A.lines, B.lines, common(A.lines, B.lines));
  // edit script as runs: [type, ai, bi]
  const ops = [];
  let i = 0;
  let j = 0;
  for (const [x, y] of [...same, [A.lines.length, B.lines.length]]) {
    while (i < x) ops.push(['-', i++, j]);
    while (j < y) ops.push(['+', i, j++]);
    if (x < A.lines.length) ops.push([' ', i++, j++]);
  }
  const changes = ops.map((o, k) => (o[0] === ' ' ? -1 : k)).filter((k) => k >= 0);
  if (changes.length === 0) return '';
  const groups = [];
  for (const k of changes) {
    const g = groups[groups.length - 1];
    if (g && k - g.last - 1 <= 2 * context) g.last = k; else groups.push({ first: k, last: k });
  }
  const out = [];
  for (const g of groups) {
    const from = Math.max(0, g.first - context);
    const to = Math.min(ops.length - 1, g.last + context);
    const seg = ops.slice(from, to + 1);
    const na = seg.filter((o) => o[0] !== '+').length;
    const nb = seg.filter((o) => o[0] !== '-').length;
    const startA = seg.find((o) => o[0] !== '+')?.[1] ?? seg[0][1];
    const startB = seg.find((o) => o[0] !== '-')?.[2] ?? seg[0][2];
    const range = (start, n) => (n === 0 ? `${start},0` : n === 1 ? `${start + 1}` : `${start + 1},${n}`);
    out.push(`@@ -${range(startA, na)} +${range(startB, nb)} @@`);
    for (const [t, x, y] of seg) {
      const line = t === '+' ? B.lines[y] : A.lines[x];
      const bare = line.endsWith('\0');
      out.push(t + (bare ? line.slice(0, -1) : line));
      if (bare) out.push('\\ No newline at end of file');
    }
  }
  return `${out.join('\n')}\n`;
}

/** The text of a *Diff* buffer for the file `name` against `text`; `now` is the current-time-string. */
export function diffBufferText(name, title, saved, text, now, temp = 'buffer-content-AAAAAA') {
  const body = unifiedDiff(saved, text);
  const esc = (s) => s.replace(/([^A-Za-z0-9_./:@%+=,-])/g, '\\$1');
  const cmd = `diff -u --label ${esc(name)} --label ${esc(`#<buffer ${title}>`)} ${esc(name)} /tmp/${temp}`;
  const head = `${cmd}\n--- ${name}\n+++ #<buffer ${title}>\n`;
  return body === '' ? `${head}\nDiff finished (no differences).  ${now}\n` : `${head}${body}\nDiff finished.  ${now}\n`;
}
