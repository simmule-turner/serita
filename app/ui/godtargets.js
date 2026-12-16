// What god-mode acts on. Each view gives god-mode a target with the same few things: its table of keys, the sequence typed so far, what an arrow
// does, how one chord is carried out, and how the view shows that god-mode is on. god-mode itself (app/ui/godcontrol.js) knows nothing of any view.
//
// A target is { id, keys, pending(), reset(), arrow(chord), chord(chord, pending), enter(), paint(on), head() }:
//   keys      the table of keys (chord to command) that the card of next keys and the label of the last key read
//   arrow     an arrow with no sequence pending ('<up>', '<down>', '<left>', '<right>')
//   chord     one chord from god-mode; a sequence is left pending in the target's keymap
//   enter     god-mode was turned on: the view takes what it needs (the Text view takes the focus)
//   paint     tint what god-mode is acting on while it is on, and clear it otherwise
//   head      the line the Outline view's god-mode cursor is on, or null

import { INFO_KEYS } from '../../core/info.js';

const ARROW_KEYS = { '<up>': 'ArrowUp', '<down>': 'ArrowDown', '<left>': 'ArrowLeft', '<right>': 'ArrowRight' };

/** The Text view: keys go to the editor, the line of the cursor is tinted. */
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
 * The Outline view: a row on screen is current (a heading, a line of text, a list item or a table row). Up and Down (C-n and C-p) step through the rows
 * on screen, so folded text is skipped; in a table Left and Right step along the row; on a heading they fold and unfold by a level. Return does what a
 * tap on the row does.
 */
export function createOutlineTarget({ editCell, keys, keymap, root, analysis, buffer, setFolds, stepFold, openArchived, message, beep, runCommand, active }) {
  let head = null;
  let col = 0;
  let on = false;
  const stops = () => [...root.querySelectorAll('.ol-head, .ol-line:not(.blank), .ol-table tr[data-line]')];
  const cells = (tr) => [...tr.querySelectorAll('td:not(.num) .cell')];
  const here = () => stops().find((e) => Number(e.dataset.line) === head);
  const target = {
    id: 'outline', keys,
    pending: () => keymap.pending(),
    reset: () => keymap.reset(),
    head: () => head,
    /** The heading at or above a line: what the heading commands act on when the current row is not a heading. */
    headingAbove: (line) => [...analysis().heads].reverse().find((x) => x.line <= line)?.line ?? null,
    enter() {},
    paint(now, scroll = true) {
      on = now;
      for (const e of root.querySelectorAll('.godcur, .godtable, .godcell')) e.classList.remove('godcur', 'godtable', 'godcell');
      if (!on || !active()) return;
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
    },
    arrow(chord) {
      if (chord === '<up>' || chord === '<down>') {
        const all = stops();
        const i = all.findIndex((e) => Number(e.dataset.line) === head);
        const next = all[Math.max(0, Math.min(all.length - 1, (i < 0 ? 0 : i) + (chord === '<up>' ? -1 : 1)))];
        if (next) { head = Number(next.dataset.line); target.paint(true); }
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
      if (!pending && (chord === 'RET' || chord === 'TAB')) {
        const tr = here();
        // In a table RET edits the cell under the tint and TAB moves to the next cell, going on to the next row at the end of one
        if (tr?.tagName === 'TR' && chord === 'RET') { const j = col; await editCell(Number(tr.dataset.line), cells(tr).length ? j : 0); target.paint(true); return; }
        if (tr?.tagName === 'TR') {
          if (col + 1 < cells(tr).length) col += 1;
          else { const all = stops().filter((e) => e.tagName === 'TR'); const next = all[all.indexOf(tr) + 1]; if (next) { head = Number(next.dataset.line); col = 0; } }
          target.paint(true);
          return;
        }
      }
      if (!pending && chord === 'RET') {
        const row = here();
        const click = row && (row.tagName === 'TR' ? cells(row)[col] : row.classList.contains('ol-head') ? row.querySelector('.title') : row);
        if (click) { click.click(); return; }
      }
      const r = keymap.press(chord);
      if (r.kind === 'run' && (r.command === 'next-line' || r.command === 'previous-line')) { target.arrow(r.command === 'next-line' ? '<down>' : '<up>'); keymap.reset(); }
      else if (r.kind === 'run') { message(''); await runCommand(r.command); if (document.getElementById('message').classList.contains('error')) beep(); }
      else if (r.kind === 'prefix') message(r.echo);
      else { message(r.echo ?? `${chord} is undefined`, true); beep(); }
    },
  };
  // A mostly sideways swipe (at least 60 px) on a row makes it current, as a click puts point in Emacs; a tap or a scroll up or down does not. The swipe from
  // right to left also folds a heading (the view does that); the capture phase runs first, so the tint is on the row before the view redraws.
  let touch = null;
  root.addEventListener('pointerdown', (e) => {
    const row = on && active() ? e.target.closest?.('.ol-head, .ol-line:not(.blank), .ol-table tr[data-line]') : null;
    touch = row && row.dataset.line !== undefined ? { row, cell: e.target.closest?.('td:not(.num)'), x: e.clientX, y: e.clientY } : null;
  }, true);
  root.addEventListener('pointercancel', () => { touch = null; }, true);
  root.addEventListener('pointerup', (e) => {
    const t = touch;
    touch = null;
    if (!t || !on || !active()) return;
    const dx = e.clientX - t.x;
    if (Math.abs(dx) < 60 || Math.abs(dx) <= 1.5 * Math.abs(e.clientY - t.y)) return;
    head = Number(t.row.dataset.line);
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
