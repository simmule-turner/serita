// Indentation written with tabs. Emacs writes eight columns of indentation as a tab, so a list can hold both; the list commands count columns, so they work on the text with
// spaces in place of those tabs, and the lines they did not change get their own indentation back.
// Written from the Emacs manual ("Indentation") and lists recorded from Emacs 30.1 (conformance 0.1.213, 0.1.269); no Emacs source was read.

const LEAD = /^[ \t]*/;
/** The column the text of a line starts at: a tab goes to the next eighth one. */
export function indentColumns(s) {
  let n = 0;
  for (const c of LEAD.exec(s)[0]) n = c === '\t' ? n + 8 - (n % 8) : n + 1;
  return n;
}
/** A line whose indentation reaches eight columns gets a tab for each eight, as Emacs's indent-tabs-mode writes it (conformance 0.1.213). */
export const tabbed = (t) => { const w = /^ +/.exec(t)?.[0].length ?? 0; return w >= 8 ? '\t'.repeat(Math.floor(w / 8)) + ' '.repeat(w % 8) + t.slice(w) : t; };
/** A line with spaces in place of the tabs of its indentation. */
export const spaced = (t) => { const lead = LEAD.exec(t)[0]; return lead.includes('\t') ? ' '.repeat(indentColumns(t)) + t.slice(lead.length) : t; };

/**
 * A list command that counts columns, for text whose indentation may hold tabs. `fn` takes (text, line, col or direction, …) and gives { text, line, col } or null; `cols` says
 * that the third argument is the cursor's column.
 */
export const countingColumns = (fn, { cols = false } = {}) => (text, line, third, ...rest) => {
  if (!/^ *\t/m.test(text)) return fn(text, line, third, ...rest);
  const own = text.split('\n');
  const flat = own.map(spaced);
  const at = cols && own[line] !== undefined && third >= LEAD.exec(own[line])[0].length ? third + flat[line].length - own[line].length : third;
  const r = fn(flat.join('\n'), line, at, ...rest);
  const given = typeof r === 'string' ? r : r?.text;
  if (typeof given !== 'string') return r;
  const known = new Map();
  own.forEach((l, i) => { if (!known.has(flat[i])) known.set(flat[i], l); });
  const now = given.split('\n');
  const back = now.map((l, i) => (l === flat[i] ? own[i] : known.get(l) ?? tabbed(l)));
  if (typeof r === 'string') return back.join('\n');
  const out = { ...r, text: back.join('\n') };
  if (typeof r.col === 'number' && back[r.line] !== undefined) {
    const wide = LEAD.exec(now[r.line])[0].length; const lead = LEAD.exec(back[r.line])[0].length;
    out.col = r.col >= wide ? r.col - wide + lead : Math.min(r.col, lead);
  }
  return out;
};
