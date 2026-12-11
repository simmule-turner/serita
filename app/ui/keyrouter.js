// Who gets a key press. One listener at the top of the document decides, in this order: a sheet, a question or a field that has taken the keys
// gets them untouched; otherwise god-mode, when it is on, reads the key; otherwise the view in front answers to it with its own keys.
// Nothing else listens for keys at the document to guess what god-mode is doing, and nothing calls god-mode off by hand: a sheet or a question
// that opens calls takeKeys().

/**
 * @param {{ overlay: () => boolean, view: () => ({ nativeKey?: (e: KeyboardEvent) => void } | null) }} deps
 *   `overlay` says a sheet, the minibuffer or a field other than the editor has the keys; `view` is the view in front.
 */
export function createKeyRouter({ overlay, view }) {
  /** @type {{ active(): boolean, ignores(e: KeyboardEvent): boolean, key(e: KeyboardEvent): void, canEnter(): boolean, enter(): void, end(): void } | null} */
  let god = null;
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
  const route = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) { view()?.nativeKey?.(e); return; }
    if (god?.active()) {
      if (god.ignores(e) || overlay()) return;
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
    /** A sheet, a question or a prompt opens and takes the keys, so god-mode ends. */
    takeKeys() { god?.end(); },
    overlay,
  };
}
