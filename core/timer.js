// The relative timer (org-timer): started once, it counts up; its value is typed into the text as H:MM:SS. The state is a plain object
// { start, paused } of milliseconds, so the clock is always given by the caller and nothing here reads the time.
import { info, insertItem } from './lists.js';
import { analyze } from './outline.js';

/** H:MM:SS, as org-timer-value-string writes it. */
export function valueString(seconds) {
  const s = Math.abs(Math.trunc(seconds));
  const t = `${Math.trunc(s / 3600)}:${String(Math.trunc(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  return seconds < 0 ? `-${t}` : t;
}

/** The timer started at `now`, with an offset in seconds already on it. */
export const start = (now, offset = 0) => ({ start: now - offset * 1000, paused: null });

/** Seconds on the timer, or null when it is not started. */
export const seconds = (t, now) => (t === null ? null : Math.floor(((t.paused ?? now) - t.start) / 1000));

/** The timer after C-c C-x , : paused, or running again with the paused time left out. */
export const pauseOrContinue = (t, now) => (t.paused === null ? { ...t, paused: now } : { start: t.start + (now - t.paused), paused: null });

/** What C-c C-x . types: the value and a space (org-timer-format). */
export const format = (secs) => `${valueString(secs)} `;

/** Reads a timer offset as the prompt of C-u C-c C-x 0 takes it: H:MM:SS, MM:SS or seconds. */
export function parseOffset(text) {
  const t = text.trim();
  const m = /^([-+])?(?:(\d+):)?(?:(\d+):)?(\d+)$/.exec(t);
  if (!m) return null;
  const parts = t.replace(/^[-+]/, '').split(':').map(Number);
  const secs = parts.reduce((a, x) => a * 60 + x, 0);
  return m[1] === '-' ? -secs : secs;
}

/** HH:MM:SS of a time in milliseconds, in the local time zone, as "Timer start time set to" shows it. */
export function clockString(ms) {
  const d = new Date(ms);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}

/** A timer value at the start of an item's text, as org-timer-item reads a timer list (H:MM:SS, then " :: "; a negative value is not one). */
const TIMER_ITEM = /^\d+:\d\d:\d\d :: /;

/**
 * C-c C-x - (org-timer-item), as probed (conformance 0.1.200 and 0.1.202). On an item (or the text and blank line under it) the item must
 * be a timer item, else { error: 'This is not a timer list' }; a new item with the timer's value goes before it with the cursor at its start
 * or in its timer, and after it elsewhere, splitting the line at the cursor. On an empty line the item is written there, and on any other
 * line it is written at the start of the line, before the text. `value` is the timer's H:MM:SS. Returns { text, line, col }.
 */
export function timerItem(text, line, col, value) {
  const lines = text.split('\n');
  const items = analyze(text).items;
  const at = (n) => items.filter((x) => x.line <= n && n < x.end).pop();
  // the one blank line after an item's text still belongs to the item; a second one ends it
  const it = at(line) ?? ((lines[line] ?? '') === '' && line > 0 && lines[line - 1] !== '' ? at(line - 1) : undefined);
  if (it) {
    const own = info(lines[it.line]);
    if (!TIMER_ITEM.test(lines[it.line].slice(own.bulletEnd))) return { error: 'This is not a timer list' };
    while (line > it.line && lines[line].trim() === '') { line--; col = lines[line].length; } // a blank line under the item: the new item follows its text
    const r = insertItem(text, line, col, { timer: true });
    const rows = r.text.split('\n');
    const m = info(rows[r.line]);
    const at = m.indent + m.bullet.length + 1; // the new item is "- " and " :: "; the value goes between
    rows[r.line] = rows[r.line].slice(0, at) + value + rows[r.line].slice(at);
    return { text: rows.join('\n'), line: r.line, col: at + value.length + 4 };
  }
  const insert = `- ${value} :: `;
  lines[line] = insert + (lines[line] ?? '');
  return { text: lines.join('\n'), line, col: insert.length };
}

/** H:MM:SS of a number of seconds, with a "-" in front when it is negative. */
const hms = (n) => valueString(n);

/**
 * C-u C-u C-c C-x . (org-timer-change-times-in-region): every H:MM:SS in text[from, to) moves by `delta` seconds. A "-" before a timer is not part
 * of it (-0:00:10 is a dash and 0:00:10), and a result below zero is written with a "-". Returns { text, edits: [{ from, to, len }] } for the
 * places that changed, or { error }: "No change" for a delta of zero.
 */
/** Seconds on the first timer in a region, with its minus sign, or null: an empty answer to the difference prompt moves every timer by minus this, so the first one reads zero (conformance 0.1.204 and 0.1.205). */
export function firstTimer(text, from, to) {
  const m = /(-?)(\d+):(\d\d):(\d\d)/.exec(text.slice(from, to));
  return m ? (m[1] ? -1 : 1) * (Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4])) : null;
}

export function changeTimes(text, from, to, delta) {
  if (delta === 0) return { error: 'No change' };
  const edits = [];
  let out = '';
  let last = 0;
  const region = text.slice(from, to);
  for (const m of region.matchAll(/(\d+):(\d\d):(\d\d)/g)) {
    const at = from + m.index;
    const next = hms(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + delta);
    out += text.slice(last, at) + next;
    last = at + m[0].length;
    edits.push({ from: at, to: last, len: next.length });
  }
  return { text: out + text.slice(last), edits };
}

/**
 * What C-c C-x ; reads as the time to count down (conformance 0.1.200 and 0.1.202): digits only are minutes; anything else is read as
 * h:mm:ss, each part by its leading number ("1:30" is 90 seconds, "90 sec" is 90, "2 min" is 2, "-5" is -5). Null when there is no digit,
 * which is "No timer set".
 */
export function parseCountdown(text) {
  const t = text.trim();
  if (!/\d/.test(t)) return null;
  if (/^\d+$/.test(t)) return Number(t) * 60;
  return t.split(':').reverse().reduce((sum, part, i) => sum + (parseFloat(part) || 0) * 60 ** i, 0);
}

/** A countdown of `secs` seconds started at `now` (milliseconds). `title` is what the alert says. */
export const countdown = (now, secs, title) => ({ end: now + secs * 1000, left: null, title });

/** Milliseconds left on a countdown. */
export const countdownLeft = (c, now) => c.left ?? c.end - now;

/** Whole seconds left, never below zero (the mode line shows <H:MM:SS> and C-c C-x . types H:MM:SS). */
export const countdownSeconds = (c, now) => Math.floor(Math.max(0, countdownLeft(c, now)) / 1000);

/** True when a running countdown has run out; a paused one has not. */
export const countdownDone = (c, now) => c.left === null && c.end - now <= 0;

/** The countdown after C-c C-x , : paused with its time left, or running again with that time. */
export const pauseOrContinueCountdown = (c, now) => (c.left === null ? { ...c, left: Math.max(0, c.end - now), end: null } : { ...c, end: now + c.left, left: null });
