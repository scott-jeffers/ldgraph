/**
 * Spreadsheet-style fill: what dragging the fill handle puts in the new cells. The rules are
 * the ones spreadsheet users expect:
 * - two or more numbers continue their straight-line trend (1, 2 → 3, 4; 10, 20, 35 → best-fit line);
 * - a single number is copied (hold Ctrl while dragging to count up by 1 instead);
 * - text ending in a number counts up ("Day 1" → "Day 2");
 * - day and month names carry on (Mon → Tue, January → February), in English or the
 *   language of the page;
 * - anything else repeats the chosen cells in order.
 */

export type FillValue = number | string | null;

const round = (v: number) => (Number.isFinite(v) ? Number.parseFloat(v.toPrecision(12)) : v);

/** Least-squares line through (0, y0), (1, y1)…, as spreadsheets use for a numeric trend. */
function trend(ys: number[]): (i: number) => number {
  const n = ys.length;
  const mx = (n - 1) / 2;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  ys.forEach((y, i) => {
    sxy += (i - mx) * (y - my);
    sxx += (i - mx) ** 2;
  });
  const b = sxx ? sxy / sxx : 0;
  return (i) => round(my + b * (i - mx));
}

/** Day and month names, short and long, in English and the page's language. */
function nameLists(): string[][] {
  const lists: string[][] = [
    ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ];
  try {
    const lang = typeof document !== 'undefined' ? document.documentElement.lang || undefined : undefined;
    if (lang && !lang.startsWith('en')) {
      for (const weekday of ['long', 'short'] as const) {
        const f = new Intl.DateTimeFormat(lang, { weekday, timeZone: 'UTC' });
        lists.push(Array.from({ length: 7 }, (_, i) => f.format(Date.UTC(2023, 0, 1 + i))));
      }
      for (const month of ['long', 'short'] as const) {
        const f = new Intl.DateTimeFormat(lang, { month, timeZone: 'UTC' });
        lists.push(Array.from({ length: 12 }, (_, i) => f.format(Date.UTC(2023, i, 1))));
      }
    }
  } catch {
    /* no Intl: English only */
  }
  return lists;
}

function matchCase(word: string, like: string): string {
  if (like === like.toUpperCase() && like !== like.toLowerCase()) return word.toUpperCase();
  if (like === like.toLowerCase() && like !== like.toUpperCase()) return word.toLowerCase();
  return word;
}

/**
 * The next `count` values after `source` (the cells chosen, in the fill direction).
 * `alt` is the Ctrl key: a single number counts up instead of copying, and a numeric trend is copied instead.
 */
export function autofill(source: FillValue[], count: number, alt = false): FillValue[] {
  const src = source.length ? source : [null];
  const out: FillValue[] = [];
  const nums = src.every((v) => typeof v === 'number') ? (src as number[]) : null;

  if (nums && (nums.length > 1) !== alt) {
    const line = nums.length > 1 ? trend(nums) : (i: number) => round(nums[0] + i);
    for (let k = 0; k < count; k++) out.push(line(src.length + k));
    return out;
  }
  if (src.length === 1 && typeof src[0] === 'string') {
    const s = src[0];
    const lists = nameLists();
    for (const list of lists) {
      const i = list.findIndex((w) => w.toLowerCase() === s.trim().toLowerCase());
      if (i >= 0) {
        for (let k = 1; k <= count; k++) out.push(matchCase(list[(i + k) % list.length], s.trim()));
        return out;
      }
    }
    const m = /^(.*?)(\d+)(\D*)$/.exec(s);
    if (m) {
      const width = m[2].startsWith('0') ? m[2].length : 0;
      for (let k = 1; k <= count; k++) out.push(`${m[1]}${String(Number(m[2]) + k).padStart(width, '0')}${m[3]}`);
      return out;
    }
  }
  // Text with numbers counting up across several cells: "Day 1", "Day 3" → "Day 5".
  if (src.length > 1 && src.every((v) => typeof v === 'string')) {
    const parts = (src as string[]).map((s) => /^(.*?)(\d+)(\D*)$/.exec(s));
    if (parts.every((p) => p && p[1] === parts[0]![1] && p[3] === parts[0]![3])) {
      const ns = parts.map((p) => Number(p![2]));
      const line = trend(ns);
      for (let k = 0; k < count; k++) out.push(`${parts[0]![1]}${Math.round(line(src.length + k))}${parts[0]![3]}`);
      return out;
    }
  }
  for (let k = 0; k < count; k++) out.push(src[k % src.length]);
  return out;
}

/** Which source cell each filled cell repeats, for copying formulas (they repeat in order). */
export const sourceIndex = (k: number, n: number) => k % n;
