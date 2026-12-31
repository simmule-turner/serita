// The date prompt of the Emacs view: over the question stand a month, which the Org manual's keys move while the answer is typed, and the date the answer gives so
// far. A tap on a day takes it. On a screen without room for the month (a phone with its keyboard open) only the date shows.
import { MONTH_NAMES, monthGrid, weeksOf } from '../../core/calendar.js';
import { DATE_KEYS, promptDate } from '../../core/date-prompt.js';
import { chordOf } from './keys.js';

const ROOM = 560; // the height, in pixels, that leaves some of the file in view over the month
const parts = (t) => ({ y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() });
const same = (a, b) => a.y === b.y && a.m === b.m && a.d === b.d;

/**
 * `stampOf(text, base, chosen)` gives the stamp an answer means, or null; `calendar` and `live` are org-read-date-popup-calendar and org-read-date-display-live;
 * `pasteKey()` tells whether C-v is the browser's paste; `diary(date)` shows the diary of a day. Resolves with { typed, base, chosen }, or undefined.
 */
export function createDatePrompt({ h, mini, pasteKey, diary, dayName }) {
  return async function askDate({ prompt, value, base, today, stampOf, calendar, live }) {
    const now = parts(today);
    let at = parts(base);
    let chosen = false;
    let typed = value;
    let finish = () => {};
    const baseNow = () => (chosen ? new Date(Date.UTC(at.y, at.m - 1, at.d)) : base);
    const month = h('div', { class: 'pcal' });
    const result = h('div', { class: 'presult', 'aria-live': 'polite' });
    const move = (action) => { if (action === 'diary') { diary(baseNow()); return; } at = promptDate(at, action, now); chosen = true; draw(); };
    const keep = { onpointerdown: (e) => e.preventDefault(), onmousedown: (e) => e.preventDefault() }; // the field keeps the focus, and with it the keyboard
    function draw() {
      const step = (action, dir, name) => h('button', { 'aria-label': name, ...keep, onclick: () => move(action) }, h('span', { class: `chev ${dir}` }));
      if (calendar) {
        month.replaceChildren(h('div', { class: 'phead' }, step('-scroll', 'left', 'Month before'), h('b', {}, `${MONTH_NAMES[at.m - 1]} ${at.y}`), step('scroll', 'right', 'Month after')),
          h('div', { class: 'pgrid' }, ...['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((n) => h('span', { class: 'dow' }, n)),
            ...weeksOf(monthGrid(at.y, at.m)).map((c) => h('button', { class: `day${c.other ? ' other' : ''}${same(c, now) ? ' today' : ''}${same(c, at) ? ' on' : ''}`, 'aria-label': dayName(c.y, c.m, c.d), ...keep,
              onclick: () => { at = { y: c.y, m: c.m, d: c.d }; chosen = true; draw(); finish(); } }, String(c.d)))));
      }
      const stamp = live ? stampOf(typed, baseNow(), chosen) : null;
      result.hidden = stamp === null;
      result.replaceChildren('=> ', h('b', {}, stamp ?? ''));
    }
    draw();
    const vv = window.visualViewport;
    const above = calendar || live ? h('div', { class: 'dateask' }, ...(calendar ? [month] : []), ...(live ? [result] : [])) : null;
    const fit = () => { month.hidden = (vv?.height ?? window.innerHeight) < ROOM; };
    fit();
    vv?.addEventListener('resize', fit);
    const own = (e) => {
      if (!calendar) return false;
      const chord = chordOf({ key: e.key, ctrl: e.ctrlKey, meta: e.altKey || e.metaKey, shift: e.shiftKey }) ?? e.key;
      if (!Object.hasOwn(DATE_KEYS, chord) || (chord === 'C-v' && pasteKey())) return false;
      move(DATE_KEYS[chord]);
      return true;
    };
    const answer = await mini.ask({
      prompt, value, complete: null, inputMode: 'text', above, own, onText: (t) => { typed = t; draw(); },
      opened: (mb, accept) => {
        finish = accept;
        // an on-screen keyboard sends the letter, not the key
        mb.input.addEventListener('beforeinput', (e) => { if (calendar && ['<', '>', '!'].includes(e.data)) { e.preventDefault(); move(DATE_KEYS[e.data]); } });
      },
    });
    vv?.removeEventListener('resize', fit);
    return answer === undefined ? undefined : { typed: answer, base: baseNow(), chosen };
  };
}
