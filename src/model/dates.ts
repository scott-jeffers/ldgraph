/**
 * Dates and times as X values. A date is stored as days since 1 January 1970 (UTC), with the
 * time of day as the fraction, so analyses see ordinary numbers: a slope is per day, and an
 * area under the curve is in value × days. Everything is UTC so a value never shifts with
 * the computer's time zone or daylight saving.
 */

export type DateKind = 'date' | 'datetime';

const DAY_MS = 86_400_000;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function days(y: number, mo: number, d: number, h = 0, mi = 0, s = 0): number | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s >= 61) return null;
  const ms = Date.UTC(y, mo - 1, d, h, mi, s);
  const back = new Date(ms);
  if (back.getUTCDate() !== d) return null; // 31 April and the like
  return ms / DAY_MS;
}

function year(s: string): number {
  const y = +s;
  return s.length <= 2 ? (y < 70 ? 2000 + y : 1900 + y) : y;
}

function monthOf(s: string): number {
  return MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
}

/**
 * A date or date and time typed or pasted as text, or null. Takes ISO (2024-03-15,
 * 2024-03-15 14:30, 2024-03-15T14:30:00Z), slashes (3/15/2024 month first, as written in the
 * US, unless the first number is over 12), and month names (15 Mar 2024, March 15, 2024).
 */
export function parseDate(text: string): { days: number; time: boolean } | null {
  const s = text.trim();
  if (!s) return null;
  let m: RegExpMatchArray | null;
  const time = (rest: string | undefined) => {
    if (!rest) return { h: 0, mi: 0, sec: 0, ok: true, has: false };
    const t = rest.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?\s*(am|pm)?\s*(z|utc)?$/i);
    if (!t) return { h: 0, mi: 0, sec: 0, ok: false, has: true };
    let h = +t[1];
    if (t[4]) {
      if (h > 12) return { h: 0, mi: 0, sec: 0, ok: false, has: true };
      h = (h % 12) + (/pm/i.test(t[4]) ? 12 : 0);
    }
    return { h, mi: +t[2], sec: t[3] ? +t[3] : 0, ok: true, has: true };
  };
  const out = (y: number, mo: number, d: number, rest?: string) => {
    const t = time(rest);
    if (!t.ok) return null;
    const v = days(y, mo, d, t.h, t.mi, t.sec);
    return v === null ? null : { days: v, time: t.has };
  };
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]+(.+))?$/i))) return out(+m[1], +m[2], +m[3], m[4]);
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})(?:\s+(.+))?$/))) {
    const a = +m[1];
    const b = +m[2];
    // Month first unless that can't be a month.
    return a > 12 ? out(year(m[3]), b, a, m[4]) : out(year(m[3]), a, b, m[4]);
  }
  if ((m = s.match(/^(\d{1,2})[\s-]+([a-z]{3,9})\.?[\s-,]+(\d{2}|\d{4})(?:\s+(.+))?$/i)) && monthOf(m[2])) return out(year(m[3]), monthOf(m[2]), +m[1], m[4]);
  if ((m = s.match(/^([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})(?:\s+(.+))?$/i)) && monthOf(m[1])) return out(+m[3], monthOf(m[1]), +m[2], m[4]);
  return null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** A stored value written back as text: 2024-03-15, or 2024-03-15 14:30 with the time. */
export function formatDate(v: number, kind: DateKind): string {
  const d = new Date(Math.round(v * DAY_MS));
  const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  if (kind === 'date') return date;
  const sec = d.getUTCSeconds();
  return `${date} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}${sec ? `:${pad(sec)}` : ''}`;
}

/** Whether a column of text is dates: most filled cells read as dates and none as plain numbers. */
export function looksLikeDates(cells: string[]): DateKind | null {
  const filled = cells.map((c) => c.trim()).filter(Boolean);
  if (!filled.length) return null;
  let hits = 0;
  let timed = false;
  for (const c of filled) {
    if (Number.isFinite(Number(c))) return null;
    const p = parseDate(c);
    if (p) {
      hits++;
      timed ||= p.time && p.days % 1 !== 0;
    }
  }
  return hits >= Math.max(1, filled.length * 0.8) ? (timed ? 'datetime' : 'date') : null;
}

const UNITS: { unit: 'hour' | 'day' | 'month' | 'year'; step: number; span: number }[] = [
  { unit: 'hour', step: 1, span: 1 / 24 },
  { unit: 'hour', step: 3, span: 3 / 24 },
  { unit: 'hour', step: 6, span: 6 / 24 },
  { unit: 'hour', step: 12, span: 12 / 24 },
  { unit: 'day', step: 1, span: 1 },
  { unit: 'day', step: 2, span: 2 },
  { unit: 'day', step: 7, span: 7 },
  { unit: 'day', step: 14, span: 14 },
  { unit: 'month', step: 1, span: 30.4 },
  { unit: 'month', step: 3, span: 91.3 },
  { unit: 'month', step: 6, span: 182.6 },
  { unit: 'year', step: 1, span: 365.25 },
  { unit: 'year', step: 2, span: 730.5 },
  { unit: 'year', step: 5, span: 1826 },
  { unit: 'year', step: 10, span: 3652 },
  { unit: 'year', step: 25, span: 9131 },
  { unit: 'year', step: 50, span: 18262 },
  { unit: 'year', step: 100, span: 36525 },
];

/**
 * Calendar ticks for a date axis: whole hours, days, weeks, months or years, at most about
 * `max` of them, each with a short label that says only what changes between ticks.
 */
export function dateTicks(lo: number, hi: number, max = 6): { v: number; label: string }[] {
  if (!(hi > lo)) return [{ v: lo, label: formatDate(lo, 'date') }];
  const span = hi - lo;
  let ui = UNITS.findIndex((x) => span / x.span <= max);
  if (ui < 0) ui = UNITS.length - 1;
  let out = tickValues(UNITS[ui], lo, hi);
  // A coarse unit can leave one tick or none on a short axis: step down until there are two.
  while (out.length < 2 && ui > 0) out = tickValues(UNITS[--ui], lo, hi);
  const u = UNITS[ui];
  const crossesYear = new Date(lo * DAY_MS).getUTCFullYear() !== new Date(hi * DAY_MS).getUTCFullYear();
  return out.map((v) => {
    const d = new Date(Math.round(v * DAY_MS));
    const md = `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCDate()}`;
    let label: string;
    if (u.unit === 'year') label = String(d.getUTCFullYear());
    else if (u.unit === 'month') label = d.getUTCMonth() === 0 || out[0] === v ? `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}` : MONTH_NAMES[d.getUTCMonth()];
    else if (u.unit === 'day') label = crossesYear && (out[0] === v || (d.getUTCMonth() === 0 && d.getUTCDate() <= u.step)) ? `${md}, ${d.getUTCFullYear()}` : md;
    else label = d.getUTCHours() === 0 || out[0] === v ? `${md} ${pad(d.getUTCHours())}:00` : `${pad(d.getUTCHours())}:00`;
    return { v, label };
  });
}

function tickValues(u: (typeof UNITS)[number], lo: number, hi: number): number[] {
  const start = new Date(Math.floor(lo) * DAY_MS);
  const out: number[] = [];
  if (u.unit === 'hour') {
    const d0 = Math.floor(lo * 24 / u.step) * u.step;
    for (let h = d0; h / 24 <= hi + 1e-9; h += u.step) if (h / 24 >= lo - 1e-9) out.push(h / 24);
  } else if (u.unit === 'day') {
    // Weekly ticks fall on Mondays; 1 January 1970 was a Thursday.
    const first = u.step === 7 || u.step === 14 ? Math.ceil((lo - 4) / 7) * 7 + 4 : Math.ceil(lo / u.step) * u.step;
    for (let d = first; d <= hi + 1e-9; d += u.step) out.push(d);
  } else if (u.unit === 'month') {
    let y = start.getUTCFullYear();
    let mo = Math.floor(start.getUTCMonth() / u.step) * u.step;
    for (;;) {
      const v = Date.UTC(y, mo, 1) / DAY_MS;
      if (v > hi + 1e-9) break;
      if (v >= lo - 1e-9) out.push(v);
      mo += u.step;
      if (mo >= 12) {
        y += Math.floor(mo / 12);
        mo %= 12;
      }
    }
  } else {
    for (let y = Math.ceil(start.getUTCFullYear() / u.step) * u.step; ; y += u.step) {
      const v = Date.UTC(y, 0, 1) / DAY_MS;
      if (v > hi + 1e-9) break;
      if (v >= lo - 1e-9) out.push(v);
    }
  }
  return out;
}
