// How many columns text takes on a screen of fixed-width characters.

const WIDE = [[0x1100, 0x115f], [0x2e80, 0xa4cf], [0xac00, 0xd7a3], [0xf900, 0xfaff], [0xfe30, 0xfe6f], [0xff00, 0xff60], [0xffe0, 0xffe6], [0x1f300, 0x1f64f], [0x20000, 0x3fffd]];
/** A character two columns wide. */
export const isWide = (cp) => WIDE.some(([a, b]) => cp >= a && cp <= b);
/** The columns a text takes: Chinese, Japanese and Korean characters take two. */
export const swidth = (s) => { let w = 0; for (const c of s) { const cp = c.codePointAt(0); w += isWide(cp) ? 2 : (cp >= 0x300 && cp <= 0x36f ? 0 : 1); } return w; };
