// Who gets a key press. One listener at the top of the document decides, in this order: a sheet, a question or a field that has taken the keys
// gets them untouched, except that god-mode reads the characters typed in a search or a question; otherwise god-mode, when it is on, reads the key; otherwise the view in front answers to it with its own keys.
// Nothing else listens for keys at the document to guess what god-mode is doing: a sheet or a question that opens calls takeKeys(), and when the last
// one closes giveKeys() gives them back.

/**
 * @param {{ overlay: () => boolean, view: () => ({ nativeKey?: (e: KeyboardEvent) => void } | null) }} deps
 *   `overlay` says a sheet, the minibuffer or a field other than the editor has the keys; `view` is the view in front.
 */
export function createKeyRouter({ overlay, view }) {
  /** @type {{ active(): boolean, ignores(e: KeyboardEvent): boolean, asks(e: KeyboardEvent): boolean, key(e: KeyboardEvent): void, canEnter(): boolean, enter(): void, hold(o?: { sheet?: boolean }): void, release(): void, settle(): void } | null} */
  let god = null;
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
  /** A command that is reading keys (C-q reads the character to insert): while it is set, every key press goes to it, before god-mode and the views. */
  let reader = null;
  const route = (e) => {
    if (reader) {
      if (['Control', 'Alt', 'Meta', 'Shift'].includes(e.key)) return;
      stop(e);
      reader(e);
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey) { view()?.nativeKey?.(e); return; }
    if (god?.active()) {
      if (god.ignores(e)) return;
      if (overlay()) { if (god.asks(e)) { stop(e); god.key(e); } return; }
      stop(e);
      god.key(e);
      return;
    }
    if (e.key === 'Escape' && god?.canEnter() && !overlay()) { stop(e); god.enter(); return; }
    view()?.nativeKey?.(e);
  };
  document.addEventListener('keydown', route, true);
  return {
    /** Connects god-mode: the router asks it whether it is on and hands it the keys it reads. */
    attach(g) { god = g; },
    /** Sends the next key presses to `fn` until it is cleared with read(null). */
    read(fn) { reader = fn; },
    /** The command that reads the next key press, or null: a keyboard macro that plays gives it its keys. */
    reading: () => reader,
    /** A sheet opens and takes the keys: god-mode waits. */
    takeKeys() { god?.hold(); },
    /** A search or a question opens: god-mode reads the keys for it. */
    askKeys() { god?.hold({ sheet: false }); },
    /** One closed: god-mode goes on, unless another is open or opens at once, as in a chain of sheets. */
    giveKeys() { if (overlay()) return; god?.release(); setTimeout(() => { if (!overlay()) god?.settle(); }, 0); },
    overlay,
  };
}
