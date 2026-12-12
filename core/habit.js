// Habits (org-habit): an entry with :STYLE: habit and a scheduled date that repeats, shown in the agenda with a graph of the last days. Written from what
// Emacs 30.1 with Org 9.7.11 showed (conformance round 174): the graph's text and faces for 26 kinds of habit, its place in the agenda line, and the options.
// No Org source was read.
const DAY = 86400000;
const UNIT = { h: 1 / 24, d: 1, w: 7, m: 30, y: 365 };

export const HABIT_DEFAULTS = Object.freeze({
  show: true, onlyToday: true, allToday: false, alwaysGreen: false, column: 40, preceding: 21, following: 7, todayGlyph: '!', doneGlyph: '*', pastDays: null,
});

const dayNumber = (d) => Math.round(d.getTime() / DAY);

/**
 * The habit of a heading, or null when it is not one (its own :STYLE: property is not "habit"; an inherited one does not count).
 * A habit needs a scheduled date with a repeater (.+1d, ++2d or +1w) and may have a range after it (.+1d/3d): the deadline is then the scheduled day plus
 * the range less the interval. Its completions are the "State" lines of its log for a finished keyword.
 * @param {{ title: string, style: string|null, scheduled: Date|null, schedText: string, body: string[], done: string[] }} h
 */
export function parseHabit(h) {
  if (!h.style || h.style.trim().toLowerCase() !== 'habit') return null;
  const m = /<[^>]*?(\.\+|\+\+|\+)(\d+)([hdwmy])(?:\/(\d+)([hdwmy]))?[^>]*>/.exec(h.schedText ?? '');
  if (!h.scheduled || !m) throw new Error(`Habit ‘${h.title}’ has no scheduled repeat period or has an incorrect one`);
  const every = Math.round(+m[2] * UNIT[m[3]]);
  const range = m[4] ? Math.round(+m[4] * UNIT[m[5]]) : null;
  const sched = dayNumber(h.scheduled);
  const dones = [];
  for (const l of h.body) {
    const s = /^\s*-\s+State\s+"([^"]+)"[^[]*\[(\d{4})-(\d\d)-(\d\d)/.exec(l);
    if (s && h.done.includes(s[1])) dones.push(dayNumber(new Date(Date.UTC(+s[2], +s[3] - 1, +s[4]))));
  }
  dones.sort((a, b) => a - b);
  return { sched, every, deadline: range === null ? null : sched + range - every, range, dones: [...new Set(dones)], type: m[1] };
}

/** The class of day `d` against a scheduled day and a deadline day: clear before it, ready until the deadline, alert on it, overdue after it. */
const phase = (d, s, dl) => (d < s ? 'clear' : d < dl ? 'ready' : d === dl ? 'alert' : 'overdue');

/**
 * The graph of a habit around today: one cell for each day, the preceding days, today and the following days, as { text, face } runs
 * (face: clear, ready, alert or overdue, with -future for a day that is not today or a completion). The last day of the window is a plain space.
 * @param {Date} today
 */
export function habitGraph(habit, today, o = {}) {
  const c = { ...HABIT_DEFAULTS, ...o };
  const T = dayNumber(today);
  const { sched, every, dones } = habit;
  const dl = habit.deadline ?? sched;
  const cells = [];
  for (let d = T - c.preceding; d < T + c.following + 1; d++) {
    if (d === T + c.following) { cells.push({ text: ' ', face: null }); continue; }
    const done = dones.includes(d);
    const prev = dones.filter((x) => x < d).at(-1);
    let kind; let lower = false;
    if (d === T) { kind = phase(d, sched, dl); lower = true; }
    else if (done) {
      lower = true;
      kind = prev === undefined ? (sched < T ? 'clear' : 'ready') : d < prev + every ? 'clear' : 'ready';
      if (c.alwaysGreen) kind = 'ready';
    } else if (d > T) kind = phase(d, sched, dl);
    else if (prev === undefined) kind = 'clear';
    else if (prev === dones.at(-1)) { kind = phase(d, sched, dl); lower = kind === 'overdue'; }
    else { const s = prev + every; kind = phase(d, s, habit.range === null ? s : s + habit.range - every); lower = kind === 'overdue'; }
    const glyph = done ? c.doneGlyph : d === T ? c.todayGlyph : ' ';
    cells.push({ text: glyph, face: lower ? kind : `${kind}-future` });
  }
  const runs = [];
  for (const cell of cells) { const last = runs.at(-1); if (last && last.face === cell.face) last.text += cell.text; else runs.push({ ...cell }); }
  return runs;
}

/** The graph as text. */
export const graphText = (runs) => runs.map((r) => r.text).join('');

/**
 * How much a habit adds to its priority when entries are sorted with no strategy set: less the further off it is, 100 on its deadline and more once past it
 * (fitted to the 12 habits Emacs sorted; the weight of a late habit on its deadline day is a guess).
 * @param {Date} today
 */
export function habitAdjust(habit, today) {
  const T = dayNumber(today);
  const s = habit.sched - T;
  const dl = (habit.deadline ?? habit.sched) - T;
  if (dl > 0) return -10 * s - 10 * (dl - 1);
  if (dl === 0) return 100 - 10 * s;
  return 500 - 10 * s;
}

/** A line of the agenda with the graph laid over it at the graph column: the line is padded up to the column, and the graph covers as many characters as it has. */
export const withGraph = (line, runs, column) => {
  const g = graphText(runs);
  return line.slice(0, column).padEnd(column) + g + line.slice(column + g.length);
};
