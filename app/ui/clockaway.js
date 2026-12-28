// The questions about time away from a clock: after an idle time, for clocks left open, and at a clock-in while one is open.
// What each answer means is in core/clock-resolve.js; the clock lines are written by the functions the app gives in `ctx`.

import { KEYS, asksMinutes, asksTime, idleTooLong, minutesAway, openClocks, resolvePlan, spelled, whenSaid } from '../../core/clock-resolve.js';

const LAST = 'serita.lastInput'; // when a key or a tap last came in, kept for the next start
const MINE = 'serita.clock'; // the start of the clock that was started here
const KEEP_EVERY = 15000;

const AWAY = [['k', 'Keep the time'], ['K', 'Keep it and clock out'], ['s', 'Subtract it and go on'], ['S', 'Subtract it and clock out'], ['g', 'Got back earlier'], ['C', 'Cancel the clock'], ['j', 'Go to the clock'], ['i', 'Leave as it is']];
const LEFT = [['k', 'Keep the time'], ['K', 'Keep it and clock out'], ['s', 'Start again from now'], ['C', 'Cancel the clock'], ['j', 'Go to the clock'], ['i', 'Leave it open']];
const MOVING = [['K', 'Keep the time and close it'], ['C', 'Cancel that clock'], ['j', 'Go to that clock'], ['i', 'Leave it open']];

export function createClockAway(ctx) {
  const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* storage is unavailable: the clock and this session work without it */ } };
  let lastInput = Number(read(LAST)) || Date.now();
  let written = lastInput;
  let asking = false;
  let leftover = null; // when a clock was stopped as of an earlier time: the next one may start from there

  const mine = (c) => c.start.toISOString() === read(MINE);
  const started = (start) => { const s = new Date(start); s.setUTCSeconds(0, 0); write(MINE, s.toISOString()); };
  const stopped = () => write(MINE, null);

  /** One question. Resolves with { key, value }, or undefined when it is left (C-g, the ×). `facts` gives the line above the answers, asked again each minute. */
  async function question({ title, rows, facts, start, since }) {
    for (;;) {
      const line = document.createElement('span');
      const say = () => { line.textContent = facts(ctx.now()); };
      say();
      const timer = setInterval(say, 30000);
      const shown = new Set(rows.map(([k]) => k));
      const key = await ctx.choose(title, [...rows.map(([k, label]) => ({ label, meta: k, key: k, value: k })), ...[...KEYS].filter((k) => !shown.has(k)).map((k) => ({ key: k, value: k, quiet: true }))], { subtitle: line });
      clearInterval(timer);
      if (key === undefined) return undefined;
      if (asksTime(key)) {
        const value = await ctx.askTime();
        if (value === null) continue;
        try { resolvePlan(key, { start, since, now: ctx.now(), value }); return { key, value }; } catch (e) { ctx.message(e.message, true); continue; }
      }
      if (!asksMinutes(key)) return { key };
      const total = minutesAway(since, ctx.now());
      const back = key === 'g' || key === 'G';
      const value = await ctx.askMinutes({ title: back ? 'Got back earlier' : 'Keep the time', total, back: `‹ ${title}`, ok: back ? (key === 'g' ? 'Start' : 'Clock out') : 'Keep',
        text: back ? `Got back how many minutes ago, of ${total}?${key === 'g' ? ' The clock starts again from then.' : ''}` : `Keep how many minutes, of ${total}?` });
      if (value === ctx.BACK) continue;
      if (value === undefined) return undefined;
      // time went on while the number was typed: all of it is still all of it
      return { key, value: value === total ? minutesAway(since, ctx.now()) : value };
    }
  }

  /** Does what was answered, as one undo step in the file. Returns false when a clock-in that was waiting must not go on. */
  async function carryOut(clock, answer, { since, moving }) {
    const now = ctx.now();
    const plan = resolvePlan(answer.key, { start: clock.start, since, now, value: answer.value, moving });
    if (plan.leave) return true;
    const goesOn = plan.resume || plan.restart;
    const other = goesOn ? ctx.running() : null;
    const same = (c) => c.start.getTime() === clock.start.getTime() && c.title === clock.title;
    const ended = other && mine(other) && !same(other) ? await ctx.stop(other, now) : null; // only one clock runs
    const live = await ctx.open(clock); // the file may not be open yet, and lines may have moved
    if (!live) { ctx.message('That clock is no longer open', true); return true; }
    const undo = ctx.oneStep(live.buffer.id);
    const said = [];
    if (plan.close) { said.push(await ctx.stop(live, plan.close)); if (!plan.restart && !moving && minutesAway(plan.close, now) > 0) leftover = plan.close; }
    if (plan.cancel) { ctx.cancel(live); said.push('Clock canceled'); }
    if ((plan.close || plan.cancel) && mine(clock)) stopped();
    if (ended) said.push(ended);
    if (plan.resume) { if (!mine(clock)) said.push(`Clock starts at ${ctx.stamp(clock.start)}`); started(clock.start); }
    if (plan.restart) said.push(await ctx.start(live, plan.restart));
    undo();
    if (plan.go) ctx.go(live);
    if (said.length) ctx.message(said.filter(Boolean).join('. '));
    return !(plan.go && moving);
  }

  /** The files that can hold a clock left open: the agenda files, then the other open Org tabs. Saved copies do, so a clock-in never waits for the network. */
  async function clocksLeft({ running = false } = {}) {
    const out = [];
    for (const f of await ctx.files()) for (const c of openClocks(f.text)) if (running || !mine(c)) out.push({ ...c, file: f });
    return out;
  }

  /** Asks about each clock left open. Returns false when it was stopped (C-g, the ×) or a clock-in must not go on. */
  async function resolveOpen({ running = false, moving = false } = {}) {
    const clocks = await clocksLeft({ running });
    for (const [i, c] of clocks.entries()) {
      const facts = (now) => {
        const since = `since ${whenSaid(c.start, now)}, ${spelled(minutesAway(c.start, now))}`;
        const nth = clocks.length > 1 ? ` ${i + 1} of ${clocks.length}.` : '';
        return moving ? `${c.title} has a clock left open ${since}.${nth}` : `${c.title}, in ${c.file.title}: open ${since}.${nth}`;
      };
      const answer = await question({ title: moving ? 'Clock in' : 'Clock left open', rows: moving ? MOVING : LEFT, facts, start: c.start, since: c.start });
      if (answer === undefined) { ctx.message('Quit'); return false; }
      if (!(await carryOut(c, answer, { since: c.start, moving }))) return false;
    }
    return clocks.length > 0 || null;
  }

  /** The clock runs, and nothing was typed or tapped for longer than org-clock-idle-time: asks what to do with that time. */
  async function check() {
    if (asking || document.hidden) return;
    const c = ctx.running();
    if (!c || !mine(c) || !idleTooLong(ctx.setting('org-clock-idle-time'), (Date.now() - lastInput) / 60000)) return;
    const now = ctx.now();
    const since = new Date(Math.max(c.start.getTime(), now.getTime() - (Date.now() - lastInput)));
    if (!idleTooLong(ctx.setting('org-clock-idle-time'), (now.getTime() - since.getTime()) / 60000)) return; // the clock started after the last key: a clock-in from another device or a macro
    asking = true;
    try {
      ctx.beforeAsking();
      const facts = (at) => `${c.title}: idle for ${spelled(minutesAway(since, at))}, since ${whenSaid(since, at)}. Clocked in ${/^\d/.test(whenSaid(c.start, at)) ? 'at ' : ''}${whenSaid(c.start, at)}.`;
      const answer = await question({ title: 'Time away', rows: AWAY, facts, start: c.start, since });
      if (answer) await carryOut({ ...c, file: { id: c.buffer.id, name: c.buffer.name, title: c.buffer.title } }, answer, { since });
    } catch (e) { ctx.failure(e); } finally { asking = false; lastInput = Date.now(); keep(true); } // answered or left, the time away has been asked about
  }

  /** A key or a tap. One that ends a long absence is not counted before the question about it. */
  function touched() {
    if (asking) return;
    const t = Date.now();
    if (idleTooLong(ctx.setting('org-clock-idle-time'), (t - lastInput) / 60000) && ctx.running()) { setTimeout(() => { check().then(() => { if (!asking) { lastInput = Date.now(); keep(true); } }); }, 0); return; }
    lastInput = t;
    keep(false);
  }
  function keep(now) { if (now || lastInput - written > KEEP_EVERY) { written = lastInput; write(LAST, String(lastInput)); } }

  function watch() {
    for (const ev of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(ev, touched, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) keep(true); else check(); });
    setInterval(check, 60000);
    check();
  }

  return {
    watch, started, stopped, mine,
    /** C-c C-x C-z. With C-u the running clock is left out. */
    async resolveAll({ onlyLeft = false } = {}) { try { if ((await resolveOpen({ running: !onlyLeft })) === null) ctx.message('No clock is left open'); } catch (e) { ctx.failure(e); } },
    /** Before a clock-in: false when it must not go on. org-clock-auto-clock-resolution says when to ask: always (t), never (nil), or when no clock runs. */
    async beforeClockIn(running) {
      const when = ctx.setting('org-clock-auto-clock-resolution') || 'when-no-clock-is-running';
      if (when === 'nil' || (running && when !== 't')) return true;
      return (await resolveOpen({ moving: true })) !== false;
    },
    /** When the new clock starts: now, or when the last one was stopped as of an earlier time, if that is what is wanted. Null when the question was left. */
    async startTime(now) {
      const from = leftover;
      leftover = null;
      if (!from || minutesAway(from, now) === 0) return now;
      const n = minutesAway(from, now);
      const yes = await ctx.ask('Clock in', `You stopped another clock ${n} ${n === 1 ? 'min' : 'mins'} ago; start this one from then?`, [{ label: 'No', value: false }, { label: 'Yes', value: true, primary: true }]);
      if (yes === undefined) { leftover = from; return null; }
      return yes ? from : now;
    },
  };
}
