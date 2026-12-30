// What god-mode acts on. Each view gives god-mode a target with the same few things: its table of keys, the sequence typed so far, what an arrow
// does, how one chord is carried out, and how the view shows that god-mode is on. god-mode itself (app/ui/godcontrol.js) knows nothing of any view.
//
// A target is { id, keys, pending(), reset(), arrow(chord), chord(chord, pending), enter(), paint(on), head() }:
//   keys      the table of keys (chord to command) that the card of next keys and the label of the last key read
//   arrow     an arrow with no sequence pending ('<up>', '<down>', '<left>', '<right>')
//   chord     one chord from god-mode; a sequence is left pending in the target's keymap
//   enter     god-mode was turned on: the view takes what it needs (the Emacs view takes the focus)
//   paint     tint what god-mode is acting on while it is on, and clear it otherwise
//   head      the line the Document view's god-mode cursor is on, or null

import { INFO_KEYS } from '../../core/info.js';

const ARROW_KEYS = { '<up>': 'ArrowUp', '<down>': 'ArrowDown', '<left>': 'ArrowLeft', '<right>': 'ArrowRight' };

/** The Emacs view: keys go to the editor, the line of the cursor is tinted. */
export function createTextTarget({ keys, keymap, editor, mirror, tint, h, focusPoint, focusEditor, pressKey, runChord, invoke, inTable, active }) {
  return {
    id: 'text', keys,
    pending: () => keymap.pending(),
    reset: () => keymap.reset(),
    arrow: (chord) => pressKey(ARROW_KEYS[chord], { ctrl: false, meta: false, shift: false }),
    chord(chord, pending) {
      if (!pending && chord === 'DEL') { invoke('delete-backward-char'); return; }
      if (!pending && chord === 'RET' && !inTable()) { invoke('newline-and-maybe-indent'); return; }
      runChord(chord, { preventDefault() {} }, true);
    },
    enter: () => { if (active()) focusEditor(); },
    head: () => null,
    paint(on) {
      if (!on || !active() || editor.hidden) { tint.hidden = true; return; }
      const css = getComputedStyle(editor);
      mirror.style.width = `${editor.clientWidth}px`;
      mirror.style.paddingLeft = css.paddingLeft;
      mirror.style.paddingRight = css.paddingRight;
      // The tint covers every wrapped row of the cursor's line, as hl-line does in Emacs. Both ends are measured in a copy of the text: the start
      // of the line, and its end (a line that wraps is taller than one row).
      const v = editor.value;
      const at = focusPoint();
      const from = v.lastIndexOf('\n', at - 1) + 1;
      let to = v.indexOf('\n', at);
      if (to < 0) to = v.length;
      mirror.textContent = v.slice(0, from);
      const first = h('span', {}, '​');
      mirror.append(first, v.slice(from, to));
      const last = h('span', {}, '​');
      mirror.append(last);
      const base = mirror.getBoundingClientRect().top;
      const top = first.getBoundingClientRect().top - base;
      const bottom = last.getBoundingClientRect().top - base + parseFloat(css.lineHeight);
      tint.style.top = `${top}px`; // the tint sits in the scrolling area beside the text, so it moves with it
      tint.style.height = `${bottom - top}px`;
      tint.hidden = false;
    },
  };
}

/**
 * The Document view: a row on screen is current (a heading, a line of text, a list item or a table row). Up and Down (C-n and C-p) step through the rows
 * on screen, so folded text is skipped; in a table Left and Right step along the row; on a heading they fold and unfold by a level. Return does what a
 * tap on the row does.
 */
const ROW_MOTION = new Set(['beginning-of-buffer', 'end-of-buffer', 'scroll-up', 'scroll-down', 'next-visible-heading', 'previous-visible-heading', 'forward-heading-same-level', 'backward-heading-same-level', 'up-heading', 'forward-element', 'backward-element']);

export function createOutlineTarget({ motion, onPaint, tableField, keys, keymap, root, analysis, buffer, setFolds, stepFold, openArchived, message, beep, runCommand, active }) {
  let head = null;
  /** The row was chosen (by a key that moved it, or a swipe), not just the first row god-mode starts on: only a chosen row stays marked when god-mode is off. */
  let chosen = false;
  const choose = (line) => { head = line; chosen = true; };
  let col = 0;
  let on = false;
  const stops = () => [...root.querySelectorAll('.ol-head, .ol-line:not(.blank), .ol-table tr[data-line]')];
  const cells = (tr) => [...tr.querySelectorAll('td:not(.num) .cell')];
  const here = () => stops().find((e) => Number(e.dataset.line) === head);
  /** Goes to the visible row at or after a line (before it, going back), or says why not. */
  const goToLine = (line, dir) => {
    const all = stops();
    const next = dir > 0 ? all.find((e) => Number(e.dataset.line) >= line) ?? all[all.length - 1] : [...all].reverse().find((e) => Number(e.dataset.line) <= line) ?? all[0];
    if (next) { choose(Number(next.dataset.line)); target.paint(true); }
  };
  /** The keys that move point by buffer, page, heading or element; the row tinted is point. */
  function rowMotion(command) {
    const all = stops();
    if (!all.length) return;
    const i = Math.max(0, all.findIndex((e) => Number(e.dataset.line) === head));
    if (command === 'beginning-of-buffer' || command === 'end-of-buffer') { goToLine(command === 'end-of-buffer' ? Infinity : -1, command === 'end-of-buffer' ? 1 : -1); return; }
    if (command === 'scroll-up' || command === 'scroll-down') {
      const dir = command === 'scroll-up' ? 1 : -1;
      const box = root.getBoundingClientRect();
      const shown = all.filter((e) => { const b = e.getBoundingClientRect(); return b.bottom > box.top && b.top < box.bottom; }).length;
      const n = Math.max(1, shown - 2);
      if ((dir > 0 && i === all.length - 1) || (dir < 0 && i === 0)) { message(dir > 0 ? 'End of buffer' : 'Beginning of buffer', true); beep(); return; }
      choose(Number(all[Math.max(0, Math.min(all.length - 1, i + dir * n))].dataset.line));
      target.paint(true);
      return;
    }
    const dir = /^(previous|backward|up)/.test(command) ? -1 : 1;
    const r = motion(command, head ?? Number(all[0].dataset.line));
    if (r.error) { message(r.error === 'end-of-buffer' ? 'End of buffer' : r.error === 'beginning-of-buffer' ? 'Beginning of buffer' : r.error, true); beep(); return; }
    if (r.edge) { goToLine(r.edge === 'end' ? Infinity : -1, r.edge === 'end' ? 1 : -1); return; }
    goToLine(r.line, command === 'up-heading' ? -1 : dir);
  }
  const target = {
    id: 'outline', keys,
    pending: () => keymap.pending(),
    reset: () => keymap.reset(),
    head: () => head,
    /** The tinted cell of a table row: its line and index, or null. */
    cell() { const r = on && active() ? here() : null; return r?.tagName === 'TR' ? { line: head, j: col } : null; },
    /** Puts the tint on the field at a column of a line of the text, where a table command left the cursor. */
    moveTo(line, textCol) {
      choose(line);
      const f = tableField(buffer().text, line, textCol);
      if (f !== null) col = f;
      target.paint(true);
    },
    /** The marked row's line, or null (a row god-mode started on without a key or a swipe choosing it is not marked). */
    mark: () => (chosen ? head : null),
    /** Sets the marked row, as when a buffer comes back to the front. */
    setMark(line) { head = line; chosen = line !== null; },
    /** Follows the marker through an edit of the text: `fn` gives the line it moves to, or null when its place is gone. */
    remap(fn) { if (head === null) return; head = fn(head); if (head === null) chosen = false; },
    /** The heading at or above a line: what the heading commands act on when the current row is not a heading. */
    headingAbove: (line) => [...analysis().heads].reverse().find((x) => x.line <= line)?.line ?? null,
    enter() {},
    paint(now, scroll = true) {
      on = now;
      for (const e of root.querySelectorAll('.godcur, .godtable, .godcell, .marked')) e.classList.remove('godcur', 'godtable', 'godcell', 'marked');
      if (!active()) return;
      if (!on) {
        // Without god-mode the row that was chosen stays marked, the same single marker; the first row god-mode started on does not.
        if (!chosen) head = null;
        here()?.classList.add('marked');
        return;
      }
      const all = stops();
      const row = all.find((e) => Number(e.dataset.line) === head) ?? all[0];
      head = row ? Number(row.dataset.line) : null;
      if (!row) return;
      row.classList.add('godcur');
      if (row.tagName === 'TR') {
        row.closest('.ol-table').classList.add('godtable');
        const cs = cells(row);
        col = Math.max(0, Math.min(cs.length - 1, col));
        cs[col]?.closest('td').classList.add('godcell');
      }
      if (scroll) row.scrollIntoView({ block: 'nearest' });
      onPaint?.();
    },
    arrow(chord) {
      if (chord === '<up>' || chord === '<down>') {
        const all = stops();
        const i = all.findIndex((e) => Number(e.dataset.line) === head);
        const next = all[Math.max(0, Math.min(all.length - 1, (i < 0 ? 0 : i) + (chord === '<up>' ? -1 : 1)))];
        if (next) { choose(Number(next.dataset.line)); target.paint(true); }
        return;
      }
      const dir = chord === '<left>' ? -1 : 1;
      const row = here();
      if (!row) return;
      if (row.tagName === 'TR') { col += dir; target.paint(true); return; }
      const b = buffer();
      const r = stepFold(analysis().foldables, b.folds, head, dir, { openArchived: openArchived() });
      if (!r) return;
      setFolds(b.id, r.folds);
      message(r.state.toUpperCase());
    },
    async chord(chord, pending) {
      if (!pending && chord === 'RET') {
        const row = here();
        // on a table row RET is org-table-next-row, run below
        const click = row && row.tagName !== 'TR' && (row.classList.contains('ol-head') ? row.querySelector('.title') : row);
        if (click) { click.click(); return; }
      }
      const r = keymap.press(chord);
      if (r.kind === 'run' && (r.command === 'next-line' || r.command === 'previous-line')) { target.arrow(r.command === 'next-line' ? '<down>' : '<up>'); keymap.reset(); }
      else if (r.kind === 'run' && ROW_MOTION.has(r.command)) { keymap.reset(); rowMotion(r.command); }
      else if (r.kind === 'run') { message(''); await runCommand(r.command); if (document.getElementById('message').classList.contains('error')) beep(); }
      else if (r.kind === 'prefix') message(r.echo);
      else { message(r.echo ?? `${chord} is undefined`, true); beep(); }
    },
  };
  // A mostly sideways swipe (at least 60 px) on a row makes it current, as a click puts point in Emacs; a tap or a scroll up or down does not. The swipe from
  // right to left also folds a heading (the view does that); the capture phase runs first, so the tint is on the row before the view redraws.
  let touch = null;
  let swiped = false; // the click a mouse sends after a swipe does not open the row
  root.addEventListener('click', (e) => { if (swiped) { e.stopPropagation(); e.preventDefault(); swiped = false; } }, true);
  root.addEventListener('pointerdown', (e) => {
    const row = active() ? e.target.closest?.(on ? '.ol-head, .ol-line:not(.blank), .ol-table tr[data-line]' : '.ol-head') : null;
    touch = row && row.dataset.line !== undefined ? { row, cell: e.target.closest?.('td:not(.num)'), x: e.clientX, y: e.clientY } : null;
  }, true);
  root.addEventListener('pointercancel', () => { touch = null; }, true);
  root.addEventListener('pointerup', (e) => {
    const t = touch;
    touch = null;
    if (!t || !active()) return;
    const dx = e.clientX - t.x;
    if (Math.abs(dx) < 60 || Math.abs(dx) <= 1.5 * Math.abs(e.clientY - t.y)) return;
    const line = Number(t.row.dataset.line);
    if (!on) {
      // Without god-mode only a swipe to the right on a heading counts: it marks the heading, moves the mark there, or clears it when it is on it already.
      if (dx < 0) return;
      if (chosen && head === line) { head = null; chosen = false; } else choose(line);
      target.paint(false);
      swiped = true; setTimeout(() => { swiped = false; }, 60);
      return;
    }
    choose(line);
    swiped = true; setTimeout(() => { swiped = false; }, 60);
    if (t.row.tagName === 'TR' && t.cell) col = Math.max(0, cells(t.row).findIndex((c) => c.closest('td') === t.cell));
    target.paint(true, false);
  }, true);
  return target;
}

/** The Info and Help tabs: the reader's own keys, with a tinted current row that Up and Down move, Right follows and Left goes back from. */
export function createInfoTarget({ kind, reader, message, beep }) {
  const target = {
    id: kind, keys: INFO_KEYS,
    pending: () => reader.pending(kind),
    reset: () => reader.reset(kind),
    head: () => null,
    enter() {},
    paint: (on) => reader.paintGod(kind, on),
    // Up and Down move the current row; Right does what Return does on it (follows its link), Left goes back in the history.
    arrow(chord) {
      const c = { '<up>': 'C-p', '<down>': 'C-n', '<right>': 'RET', '<left>': 'l' }[chord];
      if (c) target.chord(c, '');
    },
    chord(chord, pending) {
      const r = reader.press(kind, chord);
      if (r.kind === 'none') { message(r.echo ?? `${[pending, chord].filter(Boolean).join(' ')} is undefined`, true); beep(); }
    },
  };
  return target;
}

/** The keys that follow C-x in a question. */
const FIELD_KEYS = { 'C-x h': 'mark-whole-buffer', 'C-x C-x': 'exchange-point-and-mark' };
const KEY_NAMES = { RET: 'Enter', TAB: 'Tab', DEL: 'Backspace', ESC: 'Escape', SPC: ' ', ...ARROW_KEYS };

/**
 * A search or a question at the bottom: a chord goes to its field as the key press a keyboard with Ctrl and Alt would send, so the field's own keys
 * answer it. `mb` is the open question (app/ui/minibuffer.js), `sending(fn)` runs fn while god-mode lets key presses through.
 */
export function createFieldTarget({ mb, fieldKeys, sending, message, beep }) {
  const { input, god } = mb;
  const free = (key, mods = {}) => input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ctrlKey: false, altKey: false, shiftKey: false, ...mods }));
  const type = (text) => document.execCommand('insertText', false, text);
  const send = (chord) => sending(() => {
    const m = /^((?:[CMS]-)*)(.+)$/s.exec(chord);
    const mods = { ctrlKey: m[1].includes('C-'), altKey: m[1].includes('M-'), shiftKey: m[1].includes('S-') };
    const key = KEY_NAMES[m[2]] ?? m[2];
    if (mods.ctrlKey && !mods.altKey && /^[\d-]$/.test(key)) { if (!fieldKeys.counting(input)) free('u', { ctrlKey: true }); free(key); return; } // C-3 is the number 3
    if (!free(key, mods)) return;
    if (!mods.ctrlKey && !mods.altKey) {
      if (key.length === 1) type(key);
      else if (key === 'Backspace' && input.dispatchEvent(new InputEvent('beforeinput', { inputType: 'deleteContentBackward', bubbles: true, cancelable: true }))) document.execCommand('delete');
      else if (key === 'ArrowLeft' || key === 'ArrowRight') free(key === 'ArrowLeft' ? 'b' : 'f', { ctrlKey: true });
      return;
    }
    message(`${chord} is undefined`, true); beep();
  });
  return {
    id: 'field', input, direct: god.direct,
    keys: { ...FIELD_KEYS, ...god.keys },
    pending: () => god.pending() || (fieldKeys.prefixed(input) ? 'C-x' : ''),
    raw: () => god.raw() || fieldKeys.quoting(input),
    reset() {}, enter() {}, paint() {}, head: () => null,
    arrow: send, chord: send,
    /** A space, which literal mode does not take as its own key. */
    space: () => sending(() => { input.focus({ preventScroll: true }); type(' '); }),
  };
}
