// The entity table is our own (core/entities.js), so a character can be written in another way than in a recorded answer of Emacs. same() makes the
// differences that are meant equal, on both sides; everything else still has to match.
const SAME = [
  ['&vert;', '|'], ['\\vert{}', '\\vert'], // the character itself, and the command without braces
];
export const same = (text) => SAME.reduce((t, [a, b]) => t.replaceAll(a, b), text);
