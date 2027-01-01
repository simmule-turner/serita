// Where the question bar stands when sheets are open. A question asked from a sheet is answered in front of it, and the sheet stands above the
// question, so its last row can be read. A question that was there before a sheet opened waits behind it, out of sight, and is back when the sheet closes.

/**
 * @param {{ layer: HTMLElement, bar: HTMLElement, list: HTMLElement, message: HTMLElement }} parts  the sheets, the question, its completions and the message line
 * @returns {{ asked: () => void, settle: () => void, waiting: () => boolean }}  `asked` is called as a question opens and `settle` when a sheet opened or closed
 */
export function createPromptPlace({ layer, bar, list, message }) {
  const root = document.documentElement;
  let level = 0; // how many sheets were open when the question was asked
  const sheets = () => layer.querySelectorAll('.scrim').length;
  const shown = (el) => el.getClientRects().length > 0;
  const waiting = () => !bar.hidden && sheets() > level;
  /** The room at the bottom that the sheets leave free: from the top of the lowest lines to the end of the app, so with what the system keeps free under them (the navigation bar). */
  const room = () => {
    const front = sheets() > 0 && !bar.hidden && !waiting();
    const lines = (front ? [bar, list, message] : [message]).filter(shown).map((el) => el.getBoundingClientRect().top);
    return lines.length ? document.body.getBoundingClientRect().bottom - Math.min(...lines) : 0;
  };
  const measure = () => root.style.setProperty('--message-h', `${room()}px`);
  const settle = () => {
    level = Math.min(level, sheets());
    root.classList.toggle('waiting', waiting());
    measure();
  };
  const sizes = new ResizeObserver(measure);
  for (const el of [bar, list, message, document.body]) sizes.observe(el);
  new MutationObserver(settle).observe(layer, { childList: true });
  new MutationObserver(settle).observe(bar, { attributes: true, attributeFilter: ['hidden'] });
  // The field keeps the focus while an on-screen keyboard is open, so that the keyboard stays; what is typed then is not an answer to a question out of sight.
  for (const ev of ['keydown', 'beforeinput']) bar.addEventListener(ev, (e) => { if (waiting()) { e.preventDefault(); e.stopPropagation(); } }, true);
  return { asked: () => { level = sheets(); settle(); }, settle, waiting };
}
