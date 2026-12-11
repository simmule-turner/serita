// Durations written the way org-duration-format says: h:mm, h:mm:ss, or a list of units such as (("d" . nil) ("h" . t) (special . h:mm)).
// Written from the Org manual and results recorded from Emacs 30.1 (oracle v0.1.111 x3-dur-fmt-*); no Emacs or Org source was read.

const DEFAULT_UNITS = { y: 525960, m: 43200, w: 10080, d: 1440, h: 60, min: 1 };
const SIZE = { ...DEFAULT_UNITS };

/** org-duration-units: the minutes in each unit, from the setting's text (("min" . 1) ("h" . 60) ("d" . 1440) ...); empty restores the defaults. */
export function setUnits(text) {
  Object.assign(SIZE, DEFAULT_UNITS);
  for (const m of String(text ?? '').matchAll(/\(\s*"([^"]+)"\s*\.\s*(\d+(?:\.\d+)?)\s*\)/g)) if (m[1] in DEFAULT_UNITS) SIZE[m[1]] = Number(m[2]);
}
/** The minutes in a unit (min, h, d, w, m, y) under org-duration-units. */
export const unitMinutes = (u) => SIZE[u];
const ORDER = ['y', 'w', 'd', 'h', 'min'];

/** Reads the text of org-duration-format: h:mm, h:mm:ss, or a list of (UNIT . REQUIRED) and (special . h:mm). */
export function parseFormat(text) {
  const t = (text ?? '').trim();
  if (t === '' || t === 'h:mm') return 'h:mm';
  if (t === 'h:mm:ss') return 'h:mm:ss';
  const tokens = t.match(/\(|\)|"(?:[^"\\]|\\.)*"|\.|[^\s()."]+/g) ?? [];
  let i = 0;
  const read = () => {
    const tok = tokens[i++];
    if (tok === undefined) throw new Error('Incomplete duration format');
    if (tok === '(') {
      const items = [];
      while (tokens[i] !== ')') {
        if (tokens[i] === undefined) throw new Error('Incomplete duration format');
        if (tokens[i] === '.') { i++; items.dotted = read(); continue; }
        items.push(read());
      }
      i++;
      return items;
    }
    if (tok[0] === '"') return { str: JSON.parse(tok) };
    return { sym: tok };
  };
  const form = read();
  if (!Array.isArray(form)) throw new Error('Invalid duration format specification: nil');
  const out = [];
  for (const e of form) {
    if (!Array.isArray(e) && e.sym !== undefined) throw new Error(`wrong-type-argument listp ${t}`);
    if (!Array.isArray(e) || e.dotted === undefined) throw new Error('Unknown unit: nil');
    const car = e[0];
    const req = !(e.dotted.sym === 'nil');
    if (car?.sym === 'special') {
      const kind = e.dotted.sym;
      if (kind !== 'h:mm' && kind !== 'h:mm:ss') throw new Error(`Invalid duration format specification: ${kind}`);
      out.push({ special: kind });
    } else if (car?.str !== undefined && ORDER.includes(car.str)) out.push({ unit: car.str, required: req });
    else throw new Error(`Unknown unit: ${car?.str !== undefined ? JSON.stringify(car.str) : car?.sym ?? 'nil'}`);
  }
  if (!out.length) throw new Error('Invalid duration format specification: nil');
  return out;
}

const two = (n) => String(n).padStart(2, '0');

/** The text of org-duration-format when nothing sets it (as recorded from Emacs 30.1: days show once a duration passes 24 hours). */
export const DEFAULT_FORMAT_TEXT = '(("d" . nil) (special . h:mm))';

/** org-duration-from-minutes: `minutes` written in `format` (a parsed format; the default format when omitted). */
export function fromMinutes(minutes, format = parseFormat(DEFAULT_FORMAT_TEXT)) {
  const neg = minutes < 0;
  let rest = Math.abs(minutes);
  const sign = neg ? '-' : '';
  if (format === 'h:mm' || format === 'h:mm:ss') return sign + clockForm(rest, format);
  if (format.length === 1 && format[0].special) return sign + clockForm(rest, format[0].special);
  // units from the largest to the smallest; a unit with nothing in it is left out unless it is required
  const parts = [];
  const special = format.find((e) => e.special);
  const units = format.filter((e) => e.unit && (!special || SIZE[e.unit] > 60)).sort((a, b) => SIZE[b.unit] - SIZE[a.unit]);
  const lastUnit = units[units.length - 1];
  for (const u of units) {
    const n = Math.floor(rest / SIZE[u.unit]);
    rest -= n * SIZE[u.unit];
    if (n > 0 || (u.required && (!special || parts.length))) parts.push(`${n}${u.unit}`);
  }
  if (special) parts.push(clockForm(rest, special.special));
  else if (!parts.length) parts.push(`0${lastUnit.unit}`);
  return sign + parts.join(' ');
}

function clockForm(minutes, kind) {
  const total = kind === 'h:mm' ? Math.floor(minutes + 1e-9) : Math.floor(minutes * 60 + 1e-6);
  if (kind === 'h:mm') return `${Math.floor(total / 60)}:${two(total % 60)}`;
  return `${Math.floor(total / 3600)}:${two(Math.floor((total % 3600) / 60))}:${two(total % 60)}`;
}
