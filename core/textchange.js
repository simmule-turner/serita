// What changed between two versions of a text, and where a position goes with it. Pure.

/** The one stretch that differs: old[from, oldEnd) became text[from, newEnd). The text before and after it is the same. */
export function changedSpan(old, text) {
  const most = Math.min(old.length, text.length);
  let from = 0;
  while (from < most && old[from] === text[from]) from++;
  let tail = 0;
  while (tail < most - from && old[old.length - 1 - tail] === text[text.length - 1 - tail]) tail++;
  return { from, oldEnd: old.length - tail, newEnd: text.length - tail };
}

/** Where a position of the old text is in the new one, as a marker in Emacs moves: text put in at the position goes after it, and a position in deleted text goes to where that text was. */
export function moveMarker(old, text, at) {
  if (old === text) return at;
  const { from, oldEnd, newEnd } = changedSpan(old, text);
  if (at <= from) return at;
  return at >= oldEnd ? at + newEnd - oldEnd : from;
}
