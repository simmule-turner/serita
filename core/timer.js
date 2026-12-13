// The relative timer (org-timer): started once, it counts up; its value is typed into the text as H:MM:SS. The state is a plain object
// { start, paused } of milliseconds, so the clock is always given by the caller and nothing here reads the time.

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
  const m = /^(-)?(?:(\d+):)?(?:(\d+):)?(\d+)$/.exec(t);
  if (!m) return null;
  const parts = t.replace(/^-/, '').split(':').map(Number);
  const secs = parts.reduce((a, x) => a * 60 + x, 0);
  return m[1] ? -secs : secs;
}

/** HH:MM:SS of a time in milliseconds, in the local time zone, as "Timer start time set to" shows it. */
export function clockString(ms) {
  const d = new Date(ms);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}
