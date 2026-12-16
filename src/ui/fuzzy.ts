/**
 * Fuzzy matching for the Go to box: every word typed must appear in order, letters may be
 * skipped. Matches at the start of a word and runs of letters score higher, so "ow an"
 * finds "One-way ANOVA" before "Show annotations".
 */

/** Score of one typed word against text, or null when its letters don't all appear in order. */
function wordScore(q: string, text: string): number | null {
  const t = text.toLowerCase();
  const at = t.indexOf(q);
  if (at >= 0) {
    const wordStart = at === 0 || /[\s\-_:,.(/]/.test(t[at - 1]);
    return 100 + q.length * 10 + (wordStart ? 40 : 0) - at * 0.5;
  }
  let score = 0;
  let pos = -1;
  let run = 0;
  for (const ch of q) {
    const next = t.indexOf(ch, pos + 1);
    if (next < 0) return null;
    const wordStart = next === 0 || /[\s\-_:,.(/]/.test(t[next - 1]);
    run = next === pos + 1 ? run + 1 : 0;
    score += 4 + (wordStart ? 8 : 0) + run * 5 - Math.min(6, next - pos - 1) * 0.5;
    pos = next;
  }
  return score;
}

/** Score of a whole query against text plus optional extra words, or null for no match. */
export function fuzzyScore(query: string, text: string, keywords = ''): number | null {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  let total = 0;
  for (const w of words) {
    const main = wordScore(w, text);
    const extra = keywords ? wordScore(w, keywords) : null;
    if (main === null && extra === null) return null;
    total += Math.max(main ?? -Infinity, extra === null ? -Infinity : extra * 0.6);
  }
  return total;
}

/** Items that match, best first; ties keep their original order. */
export function rank<T>(items: T[], query: string, text: (t: T) => string, keywords?: (t: T) => string): T[] {
  if (!query.trim()) return items;
  return items
    .map((it, i) => ({ it, i, s: fuzzyScore(query, text(it), keywords?.(it)) }))
    .filter((x): x is { it: T; i: number; s: number } => x.s !== null)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.it);
}
