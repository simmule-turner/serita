// A scroll bar that is always there when a list has more than fits. Phones hide their own until the list is moving, so nothing would say that there is more.

/** Puts `list` (an element that scrolls and has a set height) in a box with a bar at its right side, and returns the box. `top` is where it starts; `moved` hears each new position. */
export function withScrollbar(list, { top = 0, moved = () => {} } = {}) {
  const thumb = document.createElement('div');
  const track = document.createElement('div');
  const box = document.createElement('div');
  box.className = 'scrollbox';
  track.className = 'scrolltrack';
  track.setAttribute('aria-hidden', 'true'); // the list itself scrolls for a screen reader and the keyboard
  track.append(thumb);
  box.append(list, track);
  let placed = false;
  const draw = () => {
    if (!list.clientHeight) return;
    const more = list.scrollHeight > list.clientHeight + 1;
    box.classList.toggle('more', more);
    if (!placed) { placed = true; list.scrollTop = top; }
    const part = track.clientHeight / list.scrollHeight;
    thumb.style.height = `${list.clientHeight * part}px`;
    thumb.style.top = `${list.scrollTop * part}px`;
  };
  list.addEventListener('scroll', () => { draw(); moved(list.scrollTop); }, { passive: true });
  new ResizeObserver(draw).observe(list);
  // dragging the bar, or a tap on it, brings the middle of the thumb to the finger
  const to = (e) => { const r = track.getBoundingClientRect(); list.scrollTop = ((e.clientY - r.top - thumb.offsetHeight / 2) / track.clientHeight) * list.scrollHeight; };
  track.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); track.setPointerCapture(e.pointerId); to(e); });
  track.addEventListener('pointermove', (e) => { if (track.hasPointerCapture(e.pointerId)) to(e); });
  return box;
}
