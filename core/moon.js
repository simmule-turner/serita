// The phases of the moon. The instants follow Jean Meeus, Astronomical Algorithms, chapter 49 (mean phase plus periodic terms), as the new
// moons of core/astro.js do. No Emacs source was read.
import { newMoon, universal, PLANETARY } from './astro.js';
import { localZone, timeString } from './solar.js';

const sin = (d) => Math.sin((d * Math.PI) / 180);
const cos = (d) => Math.cos((d * Math.PI) / 180);
export const PHASES = ['New Moon', 'First Quarter Moon', 'Full Moon', 'Last Quarter Moon'];

/** The universal Julian day of phase k: a whole number is a new moon, then every quarter one of the other phases. */
export function phaseAt(k) {
  const quarter = ((Math.round(k * 4) % 4) + 4) % 4;
  if (quarter === 0) return newMoon(k);
  const T = k / 1236.85;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = 2.5534 + 29.1053567 * k - 0.0000014 * T * T - 0.00000011 * T ** 3;
  const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3 - 0.000000058 * T ** 4;
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3 + 0.000000011 * T ** 4;
  const Om = 124.7746 - 1.56375588 * k + 0.0020672 * T * T + 0.00000215 * T ** 3;
  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
  if (quarter === 2) {
    jde += -0.40614 * sin(Mp) + 0.17302 * E * sin(M) + 0.01614 * sin(2 * Mp) + 0.01043 * sin(2 * F) + 0.00734 * E * sin(Mp - M)
      - 0.00515 * E * sin(Mp + M) + 0.00209 * E * E * sin(2 * M) - 0.00111 * sin(Mp - 2 * F) - 0.00057 * sin(Mp + 2 * F)
      + 0.00056 * E * sin(2 * Mp + M) - 0.00042 * sin(3 * Mp) + 0.00042 * E * sin(M + 2 * F) + 0.00038 * E * sin(M - 2 * F)
      - 0.00024 * E * sin(2 * Mp - M) - 0.00017 * sin(Om) - 0.00007 * sin(Mp + 2 * M) + 0.00004 * sin(2 * Mp - 2 * F)
      + 0.00004 * sin(3 * M) + 0.00003 * sin(Mp + M - 2 * F) + 0.00003 * sin(2 * Mp + 2 * F) - 0.00003 * sin(Mp + M + 2 * F)
      + 0.00003 * sin(Mp - M + 2 * F) - 0.00002 * sin(Mp - M - 2 * F) - 0.00002 * sin(3 * Mp + M) + 0.00002 * sin(4 * Mp);
  } else {
    jde += -0.62801 * sin(Mp) + 0.17172 * E * sin(M) - 0.01183 * E * sin(Mp + M) + 0.00862 * sin(2 * Mp) + 0.00804 * sin(2 * F)
      + 0.00454 * E * sin(Mp - M) + 0.00204 * E * E * sin(2 * M) - 0.0018 * sin(Mp - 2 * F) - 0.0007 * sin(Mp + 2 * F) - 0.0004 * sin(3 * Mp)
      - 0.00034 * E * sin(2 * Mp - M) + 0.00032 * E * sin(M + 2 * F) + 0.00032 * E * sin(M - 2 * F) - 0.00028 * E * E * sin(Mp + 2 * M)
      + 0.00027 * E * sin(2 * Mp + M) - 0.00017 * sin(Om) - 0.00005 * sin(Mp - M - 2 * F) + 0.00004 * sin(2 * Mp + 2 * F)
      - 0.00004 * sin(Mp + M + 2 * F) + 0.00004 * sin(Mp - 2 * M) + 0.00003 * sin(Mp + M - 2 * F) + 0.00003 * sin(3 * M)
      + 0.00002 * sin(2 * Mp - 2 * F) + 0.00002 * sin(Mp - M + 2 * F) - 0.00002 * sin(3 * Mp + M);
    const W = 0.00306 - 0.00038 * E * cos(M) + 0.00026 * cos(Mp) - 0.00002 * cos(Mp - M) + 0.00002 * cos(Mp + M) + 0.00002 * cos(2 * F);
    jde += quarter === 1 ? W : -W;
  }
  for (const [a, b, c] of PLANETARY) jde += c * sin(a + b * k - (a === 299.77 ? 0.009173 * T * T : 0));
  return universal(jde);
}

/**
 * The eclipse at a new or full moon k, or null: Jean Meeus, Astronomical Algorithms, chapter 54. A new moon can cover the sun for some place on
 * Earth, and a full moon can pass through the Earth's shadow, or only through its faint outer part (a penumbral eclipse).
 * The series is short, so the outer edge has a little room: NASA lists 2027-07-18, which it misses by 0.003.
 * @returns {'Solar Eclipse' | 'Lunar Eclipse' | 'Penumbral Lunar Eclipse' | null}
 */
export function eclipseAt(k) {
  const T = k / 1236.85;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = 2.5534 + 29.1053567 * k;
  const Mp = 201.5643 + 385.81693528 * k + 0.0107582 * T * T;
  const F = 160.7108 + 390.67050284 * k - 0.0016118 * T * T;
  if (Math.abs(sin(F)) > 0.36) return null;
  const F1 = F - 0.02665 * sin(124.7746 - 1.56375588 * k + 0.0020672 * T * T);
  const P = 0.207 * E * sin(M) + 0.0024 * E * sin(2 * M) - 0.0392 * sin(Mp) + 0.0116 * sin(2 * Mp) - 0.0073 * E * sin(Mp + M) + 0.0067 * E * sin(Mp - M) + 0.0118 * sin(2 * F1);
  const Q = 5.2207 - 0.0048 * E * cos(M) + 0.002 * E * cos(2 * M) - 0.3299 * cos(Mp) - 0.006 * E * cos(Mp + M) + 0.0041 * E * cos(Mp - M);
  const gamma = Math.abs((P * cos(F1) + Q * sin(F1)) * (1 - 0.0048 * Math.abs(cos(F1))));
  const u = 0.0059 + 0.0046 * E * cos(M) - 0.0182 * cos(Mp) + 0.0004 * cos(2 * Mp) - 0.0005 * cos(M + Mp);
  if (Number.isInteger(k)) return gamma < 1.5433 + u ? 'Solar Eclipse' : null;
  return gamma < 1.0128 - u ? 'Lunar Eclipse' : gamma < 1.5573 + u + 0.005 ? 'Penumbral Lunar Eclipse' : null;
}

/** The phases between two moments (milliseconds): [{ at, name, eclipse }]. */
export function moonPhases(from, to) {
  const out = [];
  const k0 = Math.floor(((from / 86400000 + 2440587.5 - 2451550.1) / 29.530588861) * 4) - 2;
  for (let q = k0; ; q++) {
    const at = (phaseAt(q / 4) - 2440587.5) * 86400000;
    if (at >= to) return out;
    if (at >= from) out.push({ at, name: PHASES[((q % 4) + 4) % 4], eclipse: q % 2 === 0 ? eclipseAt(q / 4) : null });
  }
}

/** A phase on the clock of the device: its date, and a text such as "New Moon 10:56am (EST) ** Solar Eclipse **". */
export function phaseLine(p) {
  const t = new Date(Math.round(p.at / 60000) * 60000);
  const date = { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate() };
  return { date, text: `${p.name} ${timeString(t.getHours() + t.getMinutes() / 60, localZone(date.y, date.m, date.d).name)}${p.eclipse ? ` ** ${p.eclipse} **` : ''}` };
}
/** diary-lunar-phases: the phase that falls on a date, as its text, or null. */
export function phaseOn({ y, m, d }) {
  for (const p of moonPhases(new Date(y, m - 1, d).getTime() - 60000, new Date(y, m - 1, d + 1).getTime() + 60000)) {
    const line = phaseLine(p);
    if (line.date.y === y && line.date.m === m && line.date.d === d) return line.text;
  }
  return null;
}
