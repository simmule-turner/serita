// Remembers the answer for the text a function was last given, for a function of one text that is asked again and again about the same text
// (the #+STARTUP lines of a file are read for every image link drawn). The text is compared as a whole, so an edit is never answered with an old result.
export function lastText(fn) {
  let seen;
  let answer;
  return (text) => {
    if (seen === undefined || text !== seen) { answer = fn(text); seen = text; }
    return answer;
  };
}
