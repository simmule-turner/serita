// Keyboard macro helpers: how the macro counter is printed, and which lines a region covers for apply-macro-to-region-lines.
// Written from the answers Emacs 30.1 gave in conformance 0.1.163; no Emacs source was read.

/** The text a counter format makes of the counter: "%d", "%03d", "x%02d-" and "%d%%" work; a format with no % in it is printed as it is; an empty one is "%d". */
export function formatCounter(format, counter) {
  const f = format === '' ? '%d' : format;
  return f.replace(/%([-0]?)(\d*)([dxXoc%])/g, (_, flag, width, kind) => {
    if (kind === '%') return '%';
    const digits = kind === 'c' ? String.fromCodePoint(Math.max(0, counter)) : (kind === 'd' ? String(counter) : Math.abs(counter).toString({ x: 16, X: 16, o: 8 }[kind])) ;
    const text = kind === 'X' ? digits.toUpperCase() : digits;
    const w = Number(width || 0);
    if (flag === '-') return text.padEnd(w);
    if (flag === '0') return counter < 0 && kind === 'd' ? `-${text.slice(1).padStart(w - 1, '0')}` : text.padStart(w, '0');
    return text.padStart(w);
  });
}

/** The offsets where a line begins that lie in [top, bottom): the lines apply-macro-to-region-lines runs the macro on. A line that begins at `bottom` is not one. */
export function lineStartsIn(text, top, bottom) {
  const starts = [];
  let at = top === 0 || text[top - 1] === '\n' ? top : text.indexOf('\n', top) + 1;
  if (at === 0 && top !== 0) return starts;
  while (at < bottom && at <= text.length) {
    starts.push(at);
    const nl = text.indexOf('\n', at);
    if (nl < 0) break;
    at = nl + 1;
  }
  return starts;
}
