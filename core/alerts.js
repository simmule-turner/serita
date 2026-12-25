// Alerts: what happens when a countdown timer ends, an appointment is near, or a clocked task has used its Effort.
// Each follows the Emacs hook or variable for it: org-timer-done-hook, appt-disp-window-function and org-show-notification-handler.
// A function set there replaces the default display; a function that does nothing (ignore) omits it.

import { makeLisp, NeedFile } from './elisp.js';
import { readForms } from './lisp-read.js';
import { effortMinutes } from './effort.js';
import { show } from './lisp-lib.js';

const pad = (n) => String(n).padStart(2, '0');
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const KINDS = new Set(['scheduled', 'deadline', 'stamp', 'range']);
const TAG_END = 55; // the column the tags of an appointment's text end at (conformance 0.1.235)

/** "Sat Dec 19 ", the date the display function gets. */
export const dateText = (d) => `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, ' ')} `;

/** The text of one appointment: "HH:MM", then the heading with its keyword and priority and its tags aligned (conformance 0.1.235). */
export function apptText(e) {
  const [h, m] = e.time.split(':');
  const left = `${pad(+h)}:${m} ${e.text}`;
  const tags = [...(e.itags ?? []).filter((t) => !(e.tags ?? []).includes(t)), ...(e.tags ?? [])];
  if (!tags.length) return left;
  const t = `:${tags.join(':')}:`;
  return left.length + 1 + t.length > TAG_END ? `${left} ${t}` : `${left}${' '.repeat(TAG_END - left.length - t.length)}${t}`;
}

/**
 * The appointments of a day from the agenda's entries: today's timed SCHEDULED, DEADLINE and plain active timestamps (a range counts at its start), not done, not repeated.
 * @returns {{ at: number, text: string, key: string }[]} at is the minute of the day
 */
/** The minutes of the day an appointment shows at: its warning time ahead, then every appt-display-interval minutes until the appointment itself, as appt-check does. */
export function apptTimes(at, warn, interval) {
  const out = [];
  for (let m = at - warn; m <= at; m += interval) out.push(m);
  return out;
}

export function apptEntries(entries, warnOf = () => null) {
  const out = [];
  for (const e of entries) {
    if (!KINDS.has(e.kind) || !e.time || e.done) continue;
    const m = /^(\d{1,2}):(\d\d)$/.exec(e.time);
    if (!m) continue;
    out.push({ at: +m[1] * 60 + +m[2], text: apptText(e), key: `${e.file}:${e.line}:${e.kind}:${e.time}`, warn: warnOf(e) });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** "Task ‘Work’ should be finished by now. (0:30)": the heading without a link's target, the Effort as it was written (conformance 0.1.235). */
export function effortText(title, effort) {
  const clean = title.replace(/\[\[[^\]]*\]\[([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1');
  return `Task ‘${clean}’ should be finished by now. (${effort})`;
}

/** How long a clocked task has left of its Effort, in minutes, given the time already clocked on it (children included); null when it has none to count. */
export function effortLeft(effort, clockedMinutes) {
  const e = effortMinutes(effort);
  return e === null || e <= 0 ? null : Math.max(0, e - clockedMinutes);
}

/**
 * @param {{ functions?: string, alerts?: string, settings?: Record<string,string>, onMessage?: (t: string, error?: boolean) => void, onBeep?: () => void, onNotify?: (n: { title: string, body: string }) => void, onVibrate?: () => void }} o
 * functions is the init file's defuns, alerts its hook and handler forms, settings the Settings values (the init file's forms win);
 * scheduled says the device already shows the notification for a timer, an appointment or an Effort at its time, so the default display leaves that out
 */
export function createAlerts({ functions = '', alerts = '', settings = {}, scheduled = false, onMessage: say = () => {}, onBeep: sound = () => {}, onNotify: tell = () => {}, onVibrate: shake = () => {} } = {}) {
  const lisp = makeLisp(readForms(functions), { onMessage: say, onBeep: sound, onNotify: tell });
  const [onMessage, onBeep, onNotify, onVibrate] = [say, sound, tell, shake].map(lisp.later);
  const run = (text) => { for (const f of readForms(text)) lisp.evaluate(f); };
  const num = (k) => (settings[k] !== undefined && settings[k] !== '' && Number.isFinite(Number(settings[k])) ? settings[k] : null);
  if (num('appt-message-warning-time') !== null) run(`(setq appt-message-warning-time ${num('appt-message-warning-time')})`);
  if (num('appt-display-interval') !== null) run(`(setq appt-display-interval ${num('appt-display-interval')})`);
  if (settings['appt-active'] === 't') run('(setq appt-active t)');
  if (settings['appt-audible'] === 'nil') run('(setq appt-audible nil)');
  if (settings['org-clock-sound'] === 't') run('(setq org-clock-sound t)');
  const errors = [];
  try { run(alerts); } catch (e) { errors.push(e.message); }
  const get = (name, dflt) => { const v = lisp.get(name); return v === undefined ? dflt : v; };
  const guard = (what, f) => { try { return f(); } catch (e) { if (e instanceof NeedFile) throw e; onMessage(`Error running ${what}: ${e.cond ? `(${[{ sym: e.cond }, ...(e.data ?? [])].map((x) => show(x, true)).join(' ')})` : e.message}`, true); return undefined; } };
  const callable = (f) => f !== null && f !== undefined && typeof f !== 'string' && f !== false;
  const beeps = (n) => { for (let i = 0; i < n; i++) onBeep(); };
  /** Calls the handler org-show-notification-handler names with a string; without one the default shows the string and the device's notification. */
  const notify = (text, defaults) => {
    const h = get('org-show-notification-handler', null);
    if (callable(h)) { guard('org-show-notification-handler', () => lisp.funcall(h, [text])); return true; }
    defaults(text);
    return false;
  };
  return {
    errors,
    hold: () => lisp.hold(),
    /** appt-message-warning-time, in minutes. */
    /** appt-display-interval, in minutes. */
    displayInterval: () => { const n = get('appt-display-interval', 3); return typeof n === 'number' && n > 0 ? n : 3; },
    warnMinutes: () => { const n = get('appt-message-warning-time', 12); return typeof n === 'number' && n >= 0 ? n : 12; },
    /** Whether appointment alerts are on: after (appt-activate 1) or the Settings row. */
    apptActive: () => get('appt-active', null) !== null && get('appt-active', null) !== false,
    /** Whether the function for KIND ('timer', 'effort' or 'appt') is ignore (or the appointment display is off): the device then sets no alarm of its own. */
    silent(kind) {
      const ig = (v) => v?.sym === 'ignore';
      if (kind === 'appt') return ig(get('appt-disp-window-function', null)) || get('appt-display-format', { sym: 'window' }) === null;
      return ig(get('org-show-notification-handler', null));
    },
    /** Runs a hook variable's functions; an error in one is shown and the others still run. */
    hook(name, label = name) { guard(label, () => lisp.runHook(name, [])); },
    /** A countdown has ended: the hook, the sound, then the handler or the default message. */
    timerDone(heading) {
      this.hook('org-timer-done-hook', 'timer');
      if (get('org-clock-sound', null) === true) beeps(2);
      return notify(heading ? `${heading}: time out` : 'Timer done', (t) => { onMessage(t); if (!scheduled) { onNotify({ title: 'Timer done', body: t }); onVibrate(); } });
    },
    /** A clocked task has used its Effort. */
    effortReached(title, effort) {
      if (get('org-clock-sound', null) === true) beeps(2);
      return notify(effortText(title, effort), (t) => { onMessage(t); if (!scheduled) { onNotify({ title: 'Effort reached', body: t }); onVibrate(); } });
    },
    /** appt-check: shows the appointments that are within the warning time and not shown lately; returns whether any was. `due` is [{ at, text, key }], `minute` the minute of the day, `date` the day. */
    apptCheck(due, minute, date, shown = new Map()) {
      const warn = this.warnMinutes();
      const interval = this.displayInterval();
      const now = [];
      for (const d of due) {
        const ahead = d.at - minute;
        if (ahead < 0 || ahead > (d.warn ?? warn)) continue;
        const last = shown.get(d.key);
        if (last !== undefined && minute - last < interval) continue;
        now.push({ ahead, d });
      }
      if (!now.length) return false;
      for (const { d } of now) shown.set(d.key, minute);
      if (get('appt-audible', true) !== null) beeps(1);
      const format = get('appt-display-format', { sym: 'window' });
      const f = format === null ? [] : (Array.isArray(format) ? format : [format]).map((x) => x?.sym);
      if (!f.length) return true;
      const mins = now.map((x) => String(x.ahead));
      const msgs = now.map((x) => x.d.text);
      if (f.includes('echo') && !f.includes('window')) { for (const t of msgs) onMessage(t); return true; }
      const fn = get('appt-disp-window-function', null);
      if (callable(fn)) {
        const date_ = dateText(date);
        guard('appt-disp-window-function', () => lisp.funcall(fn, now.length === 1 ? [mins[0], date_, msgs[0]] : [mins, date_, msgs]));
      } else {
        for (const t of msgs) { onMessage(t); if (!scheduled) onNotify({ title: 'Appointment', body: t }); }
        if (!scheduled) onVibrate();
      }
      return true;
    },
    lisp,
  };
}
