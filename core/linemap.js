// Where a line of a text is after an edit: the lines before the change and after it are found by comparing the two texts line by line.

/**
 * The line a line of `before` becomes in `after`, or null when the edit took its place away: a line inside the changed lines is kept only
 * when the edit left the number of lines as it was (a line changed in place).
 * @param {string} before
 * @param {string} after
 * @param {number} line  zero-based
 * @returns {number | null}
 */
export function remapLine(before, after, line) {
  if (before === after) return line;
  const a = before.split('\n');
  const b = after.split('\n');
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  if (line < head) return line;
  if (line >= a.length - tail) return line + (b.length - a.length);
  return a.length === b.length ? line : null;
}
