// Keeps the app inside the part of the screen the user can see. Android Chrome shrinks the page when the on-screen keyboard opens
// (the viewport meta asks for it); iOS Safari instead slides the page up under the keyboard, so the minibuffer vanishes and the whole
// screen scrolls. This follows the visual viewport (a standard browser API) and sizes the app to it, which gives iOS the Android behavior.

/** Gives the body the height and the top of the visual viewport (on the body itself: a variable on the root would make the browser style the whole document again at every step of the keyboard) and keeps the page from scrolling; returns a function that stops it. */
/**
 * The height of the phone's keyboard, by the width of the screen, kept between starts. A sheet that opens with the cursor in a field is then drawn above the keyboard from its first picture;
 * without it the sheet is drawn at the bottom and jumps when the keyboard has come.
 */
export const keyboardSize = (store) => {
  const all = () => { try { return JSON.parse(store.getItem('serita.keyboard')) ?? {}; } catch { return {}; } };
  return { at: (width) => all()[width] ?? 0, keep: (width, height) => { try { store.setItem('serita.keyboard', JSON.stringify({ ...all(), [width]: height })); } catch { /* no room: asked again next time */ } } };
};
const WAIT = 1200; // how long a keyboard may take to come, in milliseconds

export function followViewport(win = window, onKeyboard = () => {}, report = null, size = null) {
  const vv = win.visualViewport;
  if (!vv) return () => {};
  const root = win.document.documentElement;
  let open = false;
  let tallest = vv.height; // the height with no keyboard: an installed iPhone app shrinks the window too, so the window alone does not show the keyboard
  let width = vv.width;
  let last = '';
  let coming = null; // the height that is left when the keyboard that is on its way has come
  let missed = 0; // how often in a row it did not come: a phone with a keyboard of its own
  let arrived = false;
  let asked = 0;
  let began = -Infinity; // when a field got the focus
  let there = null; // the height that the keyboard has left since then
  let again = null;
  let wait = null;
  let pressed = null;
  let sized = null;
  let polls = null;
  // `report` gets the numbers each time they change, and for two seconds after an event, so a viewport that iOS settles late shows in the debug log
  const note = () => {
    if (!report) return;
    const body = win.document.body.getBoundingClientRect();
    const m = win.document.getElementById('message')?.getBoundingClientRect();
    const text = `viewport inner ${win.innerHeight} visual ${Math.round(vv.height)} top ${Math.round(vv.offsetTop)} screen ${win.screen?.height} body ${Math.round(body.top)}-${Math.round(body.bottom)} message ${m ? `${Math.round(m.top)}-${Math.round(m.bottom)}` : 'none'} keyboard ${open}`;
    if (text !== last) { last = text; report(text); }
  };
  const watch = () => { if (!report) return; clearInterval(polls); let n = 0; polls = setInterval(() => { note(); if (++n >= 10) clearInterval(polls); }, 200); };
  /** The keyboard has come, or has had its time. An iPhone may give its room, take it back for a moment and give it again (seen on iOS 26.5), so one that is gone again is waited for a little longer. */
  const settled = () => {
    if (coming === null) return;
    const left = asked + WAIT - win.performance.now();
    if (vv.height > coming + 40) { if (arrived && left > 0) { arrived = false; wait = setTimeout(settled, left); return; } missed++; }
    coming = null;
    fit();
  };
  const typingNow = () => { const a = win.document.activeElement; return !!a && (/^(INPUT|TEXTAREA)$/.test(a.tagName) || a.isContentEditable === true); };
  /**
   * The height to use. An iPhone may take the room of a keyboard back for a moment while it comes up, also after it has come (seen on iOS 26.5, 0.5 seconds after the focus): in the first
   * moments of a field the highest keyboard that was there counts as still there, so nothing moves down and up again.
   */
  const height = () => {
    const left = began + WAIT - win.performance.now();
    if (left <= 0 || !typingNow() || vv.width !== width) { there = null; return vv.height; }
    if (tallest - vv.height > 120) there = Math.min(there ?? vv.height, vv.height); // iOS 27.2 shows a keyboard, for a moment a lower one, and the first again
    if (there === null) return vv.height;
    clearTimeout(again); again = setTimeout(fit, left + 1);
    return there;
  };
  const fit = () => {
    const room = height();
    const at = win.document.body.style;
    if (coming !== null && !arrived && vv.height <= coming + 40) { arrived = true; missed = 0; clearTimeout(wait); wait = setTimeout(settled, 300); } // it is there; its last steps move nothing
    at.height = `${coming === null ? room : Math.min(coming, room)}px`;
    at.top = `${Math.max(0, vv.offsetTop)}px`; // never above the screen, where the toolbar would be out of reach
    win.document.body.classList.toggle('short', win.innerHeight <= 480);
    if (vv.width !== width) { width = vv.width; tallest = vv.height; }
    const typing = typingNow();
    tallest = typing ? Math.max(tallest, vv.height) : vv.height;
    const now = win.innerHeight - room > 120 || (typing && tallest - room > 120);
    root.classList.toggle('keyboard', now || coming !== null);
    if (now && size) { clearTimeout(sized); const [w, h] = [vv.width, Math.round(tallest - room)]; sized = setTimeout(() => { if (open && vv.width === w && Math.round(tallest - vv.height) === h && size.at(w) !== h) size.keep(w, h); }, 500); }
    if (now !== open) { open = now; onKeyboard(now); }
    if (win.scrollY || win.scrollX) win.scrollTo(0, 0);
    if (win.document.body.scrollTop) win.document.body.scrollTop = 0; // a browser that brings a field into view may scroll the body, which has nothing to scroll to
    note(); watch();
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  win.addEventListener('resize', fit); // the window and the visual viewport do not always settle in the same order
  win.addEventListener('scroll', fit);
  const slid = (e) => { if (e.target === win.document.body) fit(); };
  win.document.addEventListener('scroll', slid, true);
  /** A field of a sheet gets the focus from the app, not from a finger on it (what is under a finger must not move): the keyboard will follow. */
  const focused = (e) => {
    if (typingNow()) { began = win.performance.now(); there = null; }
    const f = e.target; const known = size?.at(vv.width) ?? 0;
    if (known > 120 && missed < 2 && !open && coming === null && f.matches?.('#layer .sheet :is(textarea, input:not([type=checkbox], [type=radio], [type=file]))') && !f.readOnly && f.inputMode !== 'none' && !pressed?.contains?.(f) && win.matchMedia('(pointer: coarse)').matches) {
      coming = vv.height - known; arrived = false;
      asked = win.performance.now();
      wait = setTimeout(settled, WAIT);
    }
    fit();
  };
  win.document.addEventListener('pointerdown', (e) => { pressed = e.target; }, true);
  win.document.addEventListener('focusin', focused);
  win.document.addEventListener('focusout', () => setTimeout(() => { if (coming !== null && !typingNow()) { clearTimeout(wait); coming = null; } fit(); }, 0));
  fit();
  return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); win.removeEventListener('resize', fit); win.removeEventListener('scroll', fit); win.document.removeEventListener('scroll', slid, true); win.document.removeEventListener('focusin', focused); };
}
