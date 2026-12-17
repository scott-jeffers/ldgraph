/**
 * Free-form figure layouts: items placed anywhere on the page, with snapping, alignment and
 * automatic panel letters. Pure functions; LayoutView applies them through updateLayout.
 */
import { letter } from './factory';
import { uid } from './ids';
import type { Layout, LayoutItem } from './types';

/** Room on the left of a graph for its panel letter, in mm. Matches the grid layout. */
export const LETTER_GUTTER_MM = 4;

/** Every graph a layout shows, in either arrangement, without repeats. */
export function layoutGraphIds(l: Layout): string[] {
  const ids = l.mode === 'free' ? (l.items ?? []).map((it) => it.graphId) : l.panels.slice(0, l.rows * l.cols);
  return ids.filter((id, i, a): id is string => !!id && a.indexOf(id) === i);
}

/** The grid's cells as boxes in mm, the same arithmetic the grid view draws with. */
export function gridBoxes(l: Layout): { x: number; y: number; w: number; h: number }[] {
  const cw = (l.widthMm - l.gapMm * (l.cols - 1)) / l.cols;
  const ch = (l.heightMm - l.gapMm * (l.rows - 1)) / l.rows;
  return Array.from({ length: l.rows * l.cols }, (_, i) => ({ x: (i % l.cols) * (cw + l.gapMm), y: Math.floor(i / l.cols) * (ch + l.gapMm), w: cw, h: ch }));
}

/** Free-form items that reproduce the grid exactly, so switching changes nothing on the page. */
export function itemsFromGrid(l: Layout): LayoutItem[] {
  return gridBoxes(l).flatMap((b, i) => {
    const gid = l.panels[i];
    return gid ? [{ id: uid('it'), kind: 'graph' as const, graphId: gid, ...roundBox(b) }] : [];
  });
}

function roundBox(b: { x: number; y: number; w: number; h: number }) {
  const r = (v: number) => Math.round(v * 10) / 10;
  return { x: r(b.x), y: r(b.y), w: r(b.w), h: r(b.h) };
}

/** The layout switched to free-form. Items made earlier are kept; otherwise the grid is copied. */
export function toFree(l: Layout): Partial<Layout> {
  return { mode: 'free', items: l.items?.length ? l.items : itemsFromGrid(l) };
}

/**
 * Panel letters for graph items, read like a page: top row first, left to right. Items whose
 * tops are within 8 mm count as one row, so slightly uneven panels still letter A, B, C.
 */
export function freeLetters(l: Layout): Map<string, string> {
  const graphs = (l.items ?? []).filter((it) => it.kind === 'graph' && it.graphId);
  const sorted = [...graphs].sort((a, b) => a.y - b.y);
  const rows: LayoutItem[][] = [];
  for (const it of sorted) {
    const row = rows.find((r) => Math.abs(r[0].y - it.y) < 8);
    if (row) row.push(it);
    else rows.push([it]);
  }
  const order = rows.flatMap((r) => r.sort((a, b) => a.x - b.x));
  const out = new Map<string, string>();
  if (l.letters === 'none') return out;
  order.forEach((it, i) => out.set(it.id, l.letters === 'lower' ? letter(i).toLowerCase() : letter(i)));
  return out;
}

/** Keeps an item on the page and at least 5 mm across. */
export function clampItem(l: Layout, it: LayoutItem): LayoutItem {
  const w = Math.max(5, Math.min(l.widthMm, it.w));
  const h = Math.max(5, Math.min(l.heightMm, it.h));
  return { ...it, w, h, x: Math.max(0, Math.min(l.widthMm - w, it.x)), y: Math.max(0, Math.min(l.heightMm - h, it.y)) };
}

export interface Guide {
  axis: 'x' | 'y';
  at: number;
}

/**
 * Snaps a moving box to the page edges and centre and to other items' edges and centres
 * (within `tol` mm), else to whole millimetres. Returns the snapped offset and the guides hit.
 */
/** One of the equal spaces shown while an item snaps to even spacing: from `a` to `b` on `axis`, drawn at `at` across it. */
export interface Gap {
  axis: 'x' | 'y';
  a: number;
  b: number;
  at: number;
}

type Box = { x: number; y: number; w: number; h: number };

/**
 * Positions along one axis that leave the moving box evenly spaced from its neighbours in the
 * same row (or column): centred between two neighbours, or one existing gap away from a
 * neighbour. Each comes with the equal spaces to draw.
 */
export function gapCandidates(moving: Box, others: Box[], axis: 'x' | 'y'): { pos: number; gaps: Gap[] }[] {
  const P = axis === 'x' ? 'x' : 'y';
  const S = axis === 'x' ? 'w' : 'h';
  const Q = axis === 'x' ? 'y' : 'x';
  const T = axis === 'x' ? 'h' : 'w';
  const overlap = (a: Box, b: Box) => Math.min(a[Q] + a[T], b[Q] + b[T]) - Math.max(a[Q], b[Q]);
  const mid = (a: Box, b: Box) => (Math.max(a[Q], b[Q]) + Math.min(a[Q] + a[T], b[Q] + b[T])) / 2;
  const row = others.filter((o) => overlap(o, moving) > 0);
  const out: { pos: number; gaps: Gap[] }[] = [];
  const size = moving[S];
  // Centred between a neighbour on each side.
  for (const lo of row)
    for (const hi of row) {
      const room = hi[P] - (lo[P] + lo[S]) - size;
      if (lo === hi || room < 0) continue;
      const pos = lo[P] + lo[S] + room / 2;
      const m = { ...moving, [P]: pos };
      out.push({ pos, gaps: [
        { axis, a: lo[P] + lo[S], b: pos, at: mid(lo, m) },
        { axis, a: pos + size, b: hi[P], at: mid(hi, m) },
      ] });
    }
  // The same space as two items that already sit side by side, repeated next to a neighbour.
  for (const a of others)
    for (const b of others) {
      const g = b[P] - (a[P] + a[S]);
      if (a === b || g <= 0 || overlap(a, b) <= 0) continue;
      const existing: Gap = { axis, a: a[P] + a[S], b: b[P], at: mid(a, b) };
      for (const n of row) {
        const after = n[P] + n[S] + g;
        const before = n[P] - g - size;
        out.push({ pos: after, gaps: [existing, { axis, a: n[P] + n[S], b: after, at: mid(n, { ...moving, [P]: after }) }] });
        out.push({ pos: before, gaps: [existing, { axis, a: before + size, b: n[P], at: mid(n, { ...moving, [P]: before }) }] });
      }
    }
  return out;
}

/**
 * Snaps a moving box to the page edges and centre, to other items' edges and centres, and to
 * even spacing between its neighbours. Returns the snapped position, the guide lines and the
 * equal spaces to draw.
 */
export function snapMove(l: Layout, moving: Box, others: LayoutItem[], tol = 1.5): { x: number; y: number; guides: Guide[]; gaps: Gap[] } {
  const targetsX = [0, l.widthMm / 2, l.widthMm, ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])];
  const targetsY = [0, l.heightMm / 2, l.heightMm, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
  const guides: Guide[] = [];
  const gaps: Gap[] = [];
  const snap1 = (box: Box, targets: number[], axis: 'x' | 'y') => {
    const pos = axis === 'x' ? box.x : box.y;
    const size = axis === 'x' ? box.w : box.h;
    let best: { d: number; to: number; at: number } | null = null;
    for (const edge of [0, size / 2, size])
      for (const t of targets) {
        const d = Math.abs(pos + edge - t);
        if (d <= tol && (!best || d < best.d)) best = { d, to: t - edge, at: t };
      }
    let even: { d: number; pos: number; gaps: Gap[] } | null = null;
    for (const c of gapCandidates(box, others, axis)) {
      const d = Math.abs(c.pos - pos);
      if (d <= tol && (!even || d < even.d)) even = { d, ...c };
    }
    // An edge that lines up wins a tie; even spacing wins when it is closer.
    if (even && (!best || even.d < best.d - 0.05)) {
      gaps.push(...even.gaps);
      return even.pos;
    }
    if (best) {
      guides.push({ axis, at: best.at });
      return best.to;
    }
    return Math.round(pos);
  };
  const x = snap1(moving, targetsX, 'x');
  const y = snap1({ ...moving, x }, targetsY, 'y');
  return { x, y, guides, gaps };
}

/** Snaps a resized box's right and bottom edges the same way. */
export function snapSize(l: Layout, box: { x: number; y: number; w: number; h: number }, others: LayoutItem[], tol = 1.5): { w: number; h: number; guides: Guide[] } {
  const guides: Guide[] = [];
  const one = (start: number, size: number, targets: number[], axis: 'x' | 'y') => {
    const end = start + size;
    let best: { d: number; t: number } | null = null;
    for (const t of targets) {
      const d = Math.abs(end - t);
      if (d <= tol && t - start >= 5 && (!best || d < best.d)) best = { d, t };
    }
    if (best) {
      guides.push({ axis, at: best.t });
      return best.t - start;
    }
    return Math.max(5, Math.round(end) - start);
  };
  return {
    w: one(box.x, box.w, [l.widthMm, l.widthMm / 2, ...others.flatMap((o) => [o.x, o.x + o.w])], 'x'),
    h: one(box.y, box.h, [l.heightMm, l.heightMm / 2, ...others.flatMap((o) => [o.y, o.y + o.h])], 'y'),
    guides,
  };
}

export type AlignHow = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom';

/** Lines up the chosen items on the edge or centre of the group's bounding box. */
export function alignItems(items: LayoutItem[], ids: string[], how: AlignHow): LayoutItem[] {
  const sel = items.filter((it) => ids.includes(it.id));
  if (sel.length < 2) return items;
  const x0 = Math.min(...sel.map((s) => s.x));
  const x1 = Math.max(...sel.map((s) => s.x + s.w));
  const y0 = Math.min(...sel.map((s) => s.y));
  const y1 = Math.max(...sel.map((s) => s.y + s.h));
  return items.map((it) => {
    if (!ids.includes(it.id)) return it;
    switch (how) {
      case 'left':
        return { ...it, x: x0 };
      case 'right':
        return { ...it, x: x1 - it.w };
      case 'hcenter':
        return { ...it, x: (x0 + x1) / 2 - it.w / 2 };
      case 'top':
        return { ...it, y: y0 };
      case 'bottom':
        return { ...it, y: y1 - it.h };
      case 'vcenter':
        return { ...it, y: (y0 + y1) / 2 - it.h / 2 };
    }
  });
}

/** Equal gaps between three or more items, keeping the outermost two where they are. */
export function distributeItems(items: LayoutItem[], ids: string[], axis: 'x' | 'y'): LayoutItem[] {
  const pos = axis === 'x' ? 'x' : 'y';
  const size = axis === 'x' ? 'w' : 'h';
  const sel = items.filter((it) => ids.includes(it.id)).sort((a, b) => a[pos] - b[pos]);
  if (sel.length < 3) return items;
  const start = sel[0][pos];
  const end = sel[sel.length - 1][pos] + sel[sel.length - 1][size];
  const gap = (end - start - sel.reduce((s, it) => s + it[size], 0)) / (sel.length - 1);
  const placed = new Map<string, number>();
  let at = start;
  for (const it of sel) {
    placed.set(it.id, at);
    at += it[size] + gap;
  }
  return items.map((it) => (placed.has(it.id) ? { ...it, [pos]: placed.get(it.id)! } : it));
}

/** Gives every chosen item the size of the first one chosen. */
export function matchSize(items: LayoutItem[], ids: string[]): LayoutItem[] {
  const ref = items.find((it) => it.id === ids[0]);
  if (!ref) return items;
  return items.map((it) => (ids.includes(it.id) && it.id !== ref.id ? { ...it, w: ref.w, h: ref.h } : it));
}

/** Moves the chosen items to the front (drawn last) or the back. */
export function restack(items: LayoutItem[], ids: string[], to: 'front' | 'back'): LayoutItem[] {
  const sel = items.filter((it) => ids.includes(it.id));
  const rest = items.filter((it) => !ids.includes(it.id));
  return to === 'front' ? [...rest, ...sel] : [...sel, ...rest];
}

/** A place for a new item: the first spot down the page that overlaps nothing, else the middle. */
export function freeSpot(l: Layout, w: number, h: number): { x: number; y: number } {
  const items = l.items ?? [];
  const hits = (x: number, y: number) => items.some((o) => x < o.x + o.w && x + w > o.x && y < o.y + o.h && y + h > o.y);
  for (let y = 0; y + h <= l.heightMm; y += 5) for (let x = 0; x + w <= l.widthMm; x += 5) if (!hits(x, y)) return { x, y };
  return { x: Math.max(0, (l.widthMm - w) / 2), y: Math.max(0, (l.heightMm - h) / 2) };
}

/**
 * Where a new item goes: the first free spot, else under everything already on the page,
 * making the page taller (up to 300 mm) so the new item doesn't cover what is there.
 */
export function spotOrGrow(l: Layout, w: number, h: number): { x: number; y: number; heightMm?: number } {
  const items = l.items ?? [];
  const hits = (x: number, y: number) => items.some((o) => x < o.x + o.w && x + w > o.x && y < o.y + o.h && y + h > o.y);
  for (let y = 0; y + h <= l.heightMm; y += 5) for (let x = 0; x + w <= l.widthMm; x += 5) if (!hits(x, y)) return { x, y };
  const below = Math.ceil(Math.max(0, ...items.map((o) => o.y + o.h)) + 4);
  const heightMm = Math.min(300, Math.max(l.heightMm, below + h));
  return { x: 0, y: Math.max(0, Math.min(below, heightMm - h)), heightMm: heightMm > l.heightMm ? heightMm : undefined };
}

/** Unlocked items that overlap a box dragged on the page (all in mm), for drag-to-select. */
export function itemsInBox(items: LayoutItem[], box: { x: number; y: number; w: number; h: number }): string[] {
  const x0 = Math.min(box.x, box.x + box.w);
  const x1 = Math.max(box.x, box.x + box.w);
  const y0 = Math.min(box.y, box.y + box.h);
  const y1 = Math.max(box.y, box.y + box.h);
  return items.filter((it) => !it.locked && it.x < x1 && it.x + it.w > x0 && it.y < y1 && it.y + it.h > y0).map((it) => it.id);
}

/** The chosen ids plus every other member of their groups, in page order. */
export function expandGroups(items: LayoutItem[], ids: string[]): string[] {
  const groups = new Set(items.filter((it) => ids.includes(it.id) && it.group).map((it) => it.group));
  return items.filter((it) => ids.includes(it.id) || (it.group && groups.has(it.group))).map((it) => it.id);
}

/** Puts the chosen items in one new group (two or more), or takes them out of their groups. */
export function groupItems(items: LayoutItem[], ids: string[], on: boolean): LayoutItem[] {
  if (on && ids.length < 2) return items;
  const g = on ? uid('grp') : undefined;
  return items.map((it) => {
    if (!ids.includes(it.id)) return it;
    const next: LayoutItem = { ...it, group: g };
    if (!g) delete next.group;
    return next;
  });
}

/** Locks or unlocks the chosen items. */
export function lockItems(items: LayoutItem[], ids: string[], on: boolean): LayoutItem[] {
  return items.map((it) => {
    if (!ids.includes(it.id)) return it;
    const next: LayoutItem = { ...it, locked: on };
    if (!on) delete next.locked;
    return next;
  });
}

/** The box around several items, in mm. */
export function boundsOf(items: LayoutItem[]): { x: number; y: number; w: number; h: number } | null {
  if (!items.length) return null;
  const x0 = Math.min(...items.map((i) => i.x));
  const y0 = Math.min(...items.map((i) => i.y));
  const x1 = Math.max(...items.map((i) => i.x + i.w));
  const y1 = Math.max(...items.map((i) => i.y + i.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** A size or position for a readout: whole millimetres, or one decimal when it has one. */
export function mmText(v: number): string {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

/** What a screen reader hears when the choice on a free-form page changes. */
export function describeChoice(items: LayoutItem[], ids: string[], graphName: (id: string) => string | undefined): string {
  const chosen = items.filter((it) => ids.includes(it.id));
  if (!chosen.length) return "Nothing chosen.";
  const name = (it: LayoutItem) =>
    it.kind === "text" ? `text “${(it.text ?? "").trim().slice(0, 40) || "empty"}”` : it.kind === "picture" ? `picture${it.alt ? ` “${it.alt}”` : ""}` : `graph ${(it.graphId && graphName(it.graphId)) || "(none)"}`;
  const head = chosen.length === 1 ? name(chosen[0]) : `${chosen.length} items: ${chosen.slice(0, 3).map(name).join(", ")}${chosen.length > 3 ? ", and more" : ""}`;
  const b = boundsOf(chosen)!;
  const extra = [
    chosen.length > 1 && chosen.every((it) => it.group && it.group === chosen[0].group) ? "grouped" : "",
    chosen.some((it) => it.locked) ? (chosen.every((it) => it.locked) ? "locked" : "some locked") : "",
  ].filter(Boolean);
  return `Chosen: ${head}${extra.length ? `, ${extra.join(", ")}` : ""}. At ${mmText(b.x)}, ${mmText(b.y)} mm, ${mmText(b.w)} × ${mmText(b.h)} mm.`;
}

export type SizeHow = 'first' | 'smallest' | 'largest' | 'width' | 'height';

/**
 * Give the chosen items one size: the first chosen item's, the smallest's or the largest's
 * (by area), or only the widest width or the tallest height. Locked items keep theirs.
 */
export function sizeItems(items: LayoutItem[], ids: string[], how: SizeHow): LayoutItem[] {
  const chosen = items.filter((it) => ids.includes(it.id));
  if (chosen.length < 2) return items;
  const byArea = [...chosen].sort((a, b) => a.w * a.h - b.w * b.h);
  const ref = how === 'first' ? chosen.find((it) => it.id === ids[0]) ?? chosen[0] : how === 'smallest' ? byArea[0] : byArea[byArea.length - 1];
  const w = how === 'width' ? Math.max(...chosen.map((it) => it.w)) : ref.w;
  const h = how === 'height' ? Math.max(...chosen.map((it) => it.h)) : ref.h;
  return items.map((it) => {
    if (!ids.includes(it.id) || it.locked) return it;
    if (how === 'width') return { ...it, w };
    if (how === 'height') return { ...it, h };
    return { ...it, w, h };
  });
}

/** Move the chosen items together so their bounding box sits in the middle of the page (across, down or both). */
export function centerOnPage(items: LayoutItem[], ids: string[], page: { widthMm: number; heightMm: number }, axis: 'x' | 'y' | 'both' = 'both'): LayoutItem[] {
  const chosen = items.filter((it) => ids.includes(it.id) && !it.locked);
  if (!chosen.length) return items;
  const x0 = Math.min(...chosen.map((it) => it.x));
  const y0 = Math.min(...chosen.map((it) => it.y));
  const x1 = Math.max(...chosen.map((it) => it.x + it.w));
  const y1 = Math.max(...chosen.map((it) => it.y + it.h));
  const dx = axis === 'y' ? 0 : +((page.widthMm - (x1 - x0)) / 2 - x0).toFixed(2);
  const dy = axis === 'x' ? 0 : +((page.heightMm - (y1 - y0)) / 2 - y0).toFixed(2);
  return items.map((it) => (chosen.includes(it) ? { ...it, x: +(it.x + dx).toFixed(2), y: +(it.y + dy).toFixed(2) } : it));
}
