// org-clock-display (C-c C-x C-d): the time clocked under each heading, shown at the end of the headline until the buffer changes.
// Written from the Org manual's description and the overlays Emacs 30.1 made in conformance probes (0.1.138); no Org source was read.

import { analyze } from './outline.js';
import { clockSum } from './clocktable.js';
import { fromMinutes } from './duration.js';
import { splitLines } from './parse.js';

/** The width Emacs filled the line to when its window was 80 columns wide: nine columns less. */
export const DEFAULT_WIDTH = 71;

/**
 * For each heading whose subtree has clocked time: the line, the minutes, and the text that replaces the last character of the headline
 * (that character, dots up to the time, and the time right-aligned in ten columns with a space after it), so the line is `width` wide.
 * `range` is { from, to } (dates) when only the time inside a block counts.
 * @returns {{ line: number, minutes: number, display: string }[]}
 */
export function clockDisplay(text, width = DEFAULT_WIDTH, range = {}) {
  const lines = splitLines(text);
  const { sub } = clockSum(text, range);
  const out = [];
  for (const h of analyze(text).heads) {
    const minutes = sub.get(h.line);
    if (!minutes || h.isDrawer) continue;
    const title = lines[h.line].text;
    const last = title.slice(-1);
    const tail = `${fromMinutes(minutes).padStart(10)} `;
    const dots = Math.max(1, width - (title.length - 1) - 1 - tail.length);
    out.push({ line: h.line, minutes, display: `${last}${'·'.repeat(dots)}${tail}` });
  }
  return out;
}
