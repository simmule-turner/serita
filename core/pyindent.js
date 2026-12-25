// Where a line of Python code goes with TAB and RET, in a source block and in its edit buffer. No DOM here.
// Written from Python's own grammar and from observed Emacs results (conformance 0.1.258 and 0.1.259); no Emacs source was read.

const STEP = 4;
const widthOf = (l) => /^[ \t]*/.exec(l)[0].length;
/** The line without its strings and comment, so that a bracket or a colon in them does not count (their columns stay). */
const bare = (l) => l.replace(/("""|'''|"|')(?:\\.|(?!\1).)*(?:\1|$)/g, (m) => 'x'.repeat(m.length)).replace(/#.*$/, '');
const MIDDLE = { else: /^(?:if|elif|for|while|try|except)\b/, elif: /^(?:if|elif)\b/, except: /^(?:try|except)\b/, finally: /^(?:try|except|else)\b/ };

/** The column for line `at` of `code`; `again` is a TAB right after a TAB, which goes one level out and then starts over. */
export function pythonIndent(code, at, again = false) {
  const lines = code.split('\n');
  // inside an open bracket: after it, or one step in when nothing follows it on its line
  const open = [];
  for (let i = 0; i < at; i++) {
    const s = bare(lines[i]);
    for (let c = 0; c < s.length; c++) { if ('([{'.includes(s[c])) open.push([i, c]); else if (')]}'.includes(s[c])) open.pop(); }
  }
  if (open.length) {
    const [i, c] = open.at(-1);
    const rest = bare(lines[i]).slice(c + 1);
    if (rest.trim() !== '') return c + 1 + (rest.length - rest.trimStart().length);
    return widthOf(lines[i]) + (/^[ \t]*[)\]}]/.test(lines[at] ?? '') ? 0 : STEP);
  }
  let k = at - 1;
  while (k >= 0 && bare(lines[k]).trim() === '') k--;
  if (k < 0) return 0;
  const above = bare(lines[k]).trim();
  const base = widthOf(lines[k]);
  const most = above.endsWith(':') ? base + STEP : /^(?:return|raise|break|continue|pass)\b/.test(above) ? Math.max(0, base - STEP) : base;
  const word = /^[ \t]*(else|elif|except|finally)\b/.exec(lines[at] ?? '')?.[1];
  if (word) for (let i = k; i >= 0; i--) if (bare(lines[i]).trim() !== '' && widthOf(lines[i]) <= most && MIDDLE[word].test(lines[i].trim())) return widthOf(lines[i]);
  if (!again) return most;
  const now = widthOf(lines[at] ?? '');
  return now > 0 ? Math.max(0, Math.ceil(now / STEP) * STEP - STEP) : most;
}

/** M-; on a line of code: a comment after it, at column 32 of the code (the block's own indentation, `margin`, not counted) when the code ends before that; on an empty line the comment starts there. As { text, pos }. */
export function hashComment(text, pos, margin = 0) {
  const from = text.lastIndexOf('\n', pos - 1) + 1;
  const to = text.indexOf('\n', pos) < 0 ? text.length : text.indexOf('\n', pos);
  const line = text.slice(from, to);
  const at = bare(line).trimEnd().length;
  const has = line.slice(0).search(/#/);
  if (has >= 0 && bare(line).indexOf('#') < 0 && /^#/.test(line.slice(bare(line).length))) return { text, pos: from + bare(line).length + /^#+[ \t]*/.exec(line.slice(bare(line).length))[0].length }; // the comment that is there
  if (line.trim() === '') return { text: `${text.slice(0, from)}${line}# ${text.slice(to)}`, pos: to + 2 };
  const next = `${line.slice(0, at)}${' '.repeat(Math.max(1, 32 + margin - at))}# `;
  return { text: text.slice(0, from) + next + text.slice(to), pos: from + next.length };
}
