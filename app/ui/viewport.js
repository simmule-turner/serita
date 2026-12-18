// Keeps the app inside the part of the screen the user can see. Android Chrome shrinks the page when the on-screen keyboard opens
// (the viewport meta asks for it); iOS Safari instead slides the page up under the keyboard, so the minibuffer vanishes and the whole
// screen scrolls. This follows the visual viewport (a standard browser API) and sizes the app to it, which gives iOS the Android behavior.

/** Sets --vvh and --vvt on the root from the visual viewport and keeps the page from scrolling; returns a function that stops it. */
export function followViewport(win = window, onKeyboard = () => {}, report = null) {
  const vv = win.visualViewport;
  if (!vv) return () => {};
  const root = win.document.documentElement;
  let open = false;
  let tallest = vv.height; // the height with no keyboard: an installed iPhone app shrinks the window too, so the window alone does not show the keyboard
  let width = vv.width;
  let last = '';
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
  const fit = () => {
    root.style.setProperty('--vvh', `${vv.height}px`);
    root.style.setProperty('--vvt', `${vv.offsetTop}px`);
    if (vv.width !== width) { width = vv.width; tallest = vv.height; }
    const typing = (() => { const a = win.document.activeElement; return !!a && (/^(INPUT|TEXTAREA)$/.test(a.tagName) || a.isContentEditable === true); })();
    tallest = typing ? Math.max(tallest, vv.height) : vv.height;
    const now = win.innerHeight - vv.height > 120 || (typing && tallest - vv.height > 120);
    root.classList.toggle('keyboard', now);
    if (now !== open) { open = now; onKeyboard(now); }
    if (win.scrollY || win.scrollX) win.scrollTo(0, 0);
    note(); watch();
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  win.addEventListener('scroll', fit);
  win.document.addEventListener('focusin', fit);
  win.document.addEventListener('focusout', () => setTimeout(fit, 0));
  fit();
  return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); win.removeEventListener('scroll', fit); win.document.removeEventListener('focusin', fit); };
}
