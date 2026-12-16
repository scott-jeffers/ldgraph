/**
 * Bold, italic, superscript and subscript inside graph titles, axis titles and text labels.
 * Labels keep plain strings with four HTML-style tags (<b>, <i>, <sup>, <sub>), so a project
 * file stays readable and a label without tags draws exactly as before. Raised and lowered
 * text is drawn with numeric offsets (not baseline-shift), which every SVG and PDF reader
 * follows.
 */
import type { ReactNode } from 'react';

export type RichTag = 'b' | 'i' | 'sup' | 'sub';
export interface RichRun {
  text: string;
  b: boolean;
  i: boolean;
  /** 1 raised, -1 lowered, 0 on the line. */
  shift: 1 | 0 | -1;
}

const TAG = /<(\/?)(b|i|sup|sub)>/gi;

export function hasRich(s: string | undefined): boolean {
  return !!s && /<\/?(b|i|sup|sub)>/i.test(s);
}

/** The label without its tags, for measuring, screen readers and file names. */
export function plainText(s: string | undefined): string {
  return (s ?? '').replace(TAG, '');
}

/** Splits a label into runs of the same style. Unknown tags and stray closing tags are dropped. */
export function parseRich(s: string): RichRun[] {
  const runs: RichRun[] = [];
  const depth = { b: 0, i: 0, sup: 0, sub: 0 };
  let at = 0;
  const push = (text: string) => {
    if (!text) return;
    const shift = depth.sup > depth.sub ? 1 : depth.sub > depth.sup ? -1 : 0;
    const run: RichRun = { text, b: depth.b > 0, i: depth.i > 0, shift };
    const last = runs[runs.length - 1];
    if (last && last.b === run.b && last.i === run.i && last.shift === run.shift) last.text += text;
    else runs.push(run);
  };
  for (const m of s.matchAll(TAG)) {
    push(s.slice(at, m.index));
    const tag = m[2].toLowerCase() as RichTag;
    depth[tag] = Math.max(0, depth[tag] + (m[1] ? -1 : 1));
    at = m.index! + m[0].length;
  }
  push(s.slice(at));
  return runs;
}

/** Raised and lowered text: 70% size, raised a third of the line or lowered a sixth. */
export const SCRIPT_SCALE = 0.7;
const RAISE = 0.36;
const LOWER = 0.16;

/**
 * The children of a <text> element: the label itself when it has no tags, otherwise one
 * <tspan> per run. `size` is the text's font size in px; `bold` is the text's own weight,
 * which <b> keeps and plain runs inherit.
 */
export function rich(s: string | undefined, size: number): ReactNode {
  if (!s || !hasRich(s)) return s;
  let y = 0; // the current offset from the line, in px (negative is up)
  return parseRich(s).map((r, k) => {
    const target = r.shift === 1 ? -RAISE * size : r.shift === -1 ? LOWER * size : 0;
    const dy = target - y;
    y = target;
    return (
      <tspan
        key={k}
        dy={dy ? +dy.toFixed(2) : undefined}
        fontWeight={r.b ? 700 : undefined}
        fontStyle={r.i ? 'italic' : undefined}
        fontSize={r.shift ? +(size * SCRIPT_SCALE).toFixed(2) : undefined}
      >
        {r.text}
      </tspan>
    );
  });
}

/**
 * Wraps the selected part of a text field in a tag, or takes the tag off when the selection
 * is already wrapped in it. Returns the new value and the selection to restore.
 */
export function toggleTag(value: string, start: number, end: number, tag: RichTag): { value: string; start: number; end: number } {
  const open = `<${tag}>`;
  const close = `</${tag}>`;
  const before = value.slice(0, start);
  const inside = value.slice(start, end);
  const after = value.slice(end);
  if (before.toLowerCase().endsWith(open) && after.toLowerCase().startsWith(close))
    return { value: before.slice(0, -open.length) + inside + after.slice(close.length), start: start - open.length, end: end - open.length };
  if (inside.toLowerCase().startsWith(open) && inside.toLowerCase().endsWith(close) && inside.length >= open.length + close.length)
    return { value: before + inside.slice(open.length, -close.length) + after, start, end: end - open.length - close.length };
  return { value: before + open + inside + close + after, start: start + open.length, end: end + open.length };
}

/**
 * Keyboard shortcuts in a label field: Ctrl+B, Ctrl+I, and Ctrl+. / Ctrl+, for raised and
 * lowered text (as in online word processors; Ctrl+= stays the canvas zoom).
 */
export function tagForKey(e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey?: boolean }): RichTag | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return null;
  const k = e.key.toLowerCase();
  if (k === 'b') return 'b';
  if (k === 'i') return 'i';
  if (k === '.') return 'sup';
  if (k === ',') return 'sub';
  return null;
}
