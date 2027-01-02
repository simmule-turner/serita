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
    const lines = (front ? [bar, list, message] : [message]).filter(shown).map((el) => el.getBoundingClientRect().top + (el === message ? over : 0));
    return lines.length ? document.body.getBoundingClientRect().bottom - Math.min(...lines) : 0;
  };
  /** Under a sheet a message of more than one line grows up over the empty edge of the sheet: making room for it would move the whole sheet up, and down again with the next tap. */
  let over = 0;
  const fitMessage = () => {
    message.style.marginTop = ''; message.classList.remove('long'); over = 0;
    if (!sheets() || !shown(message)) return;
    const line = parseFloat(getComputedStyle(message).minHeight);
    if (message.offsetHeight <= line) return;
    message.classList.add('long');
    over = message.offsetHeight - line;
    message.style.marginTop = `${-over}px`;
  };
  const measure = () => { fitMessage(); layer.style.setProperty('--message-h', `${room()}px`); };
  const settle = () => {
    document.body.classList.toggle('sheets', sheets() > 0);
    document.body.classList.toggle('asking', !bar.hidden);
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
