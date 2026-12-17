/**
 * Selecting the parts of a drawn graph with a left click. GraphSVG tags each part with
 * data-el (and data-i, data-a, data-b, data-v, data-x, data-id). These pure helpers turn a
 * click into a selection, step from a data set down to one point, name the selection,
 * find it again in the drawing and say which Format panel section edits it.
 *
 * Conventions follow common design-tool practice: the first click picks the whole group
 * (a data set, the legend), a second click on the same group picks the one item inside.
 */
import type { DataTable } from '../model/types';
import { letter } from '../model/factory';
import { t } from '../i18n';
import { movablePart } from './moved';

export interface GraphSel {
  el: string;
  /** Data set index. */
  i?: number;
  /** Bracket ends. */
  a?: number;
  b?: number;
  /** A point's value and X. */
  v?: number;
  x?: number;
  /** A text note's id. */
  id?: string;
  /** The axis title rather than the axis line and ticks. */
  label?: boolean;
  /** One category label under the X axis: a data set's name (with `i`) or a row title (with `row`). */
  tick?: 'ds' | 'row';
  row?: number;
}

/** Parts that can be selected. Container groups (all notes, pair lines) are not. */
const SELECTABLE = new Set([
  'graph', 'plot', 'series', 'point', 'curve', 'axis-x', 'axis-y', 'y-title', 'axis-y2', 'axis-break', 'title', 'legend', 'legend-item',
  'bracket', 'note', 'note-arrow', 'equation', 'at-risk', 'ref-line', 'y2-title', 'row-labels', 'values', 'slice',
]);

/** What a pointer event landed on, or null for the empty background. */
export function hitTarget(target: EventTarget | null): GraphSel | null {
  let node = target instanceof Element ? target.closest<SVGElement | HTMLElement>('[data-el]') : null;
  while (node && !SELECTABLE.has(node.dataset.el!)) node = node.parentElement?.closest<SVGElement | HTMLElement>('[data-el]') ?? null;
  if (!node) return null;
  const d = node.dataset;
  const n = (k: string) => (d[k] !== undefined && d[k] !== '' ? Number(d[k]) : undefined);
  let el = d.el!;
  if (el === 'note-arrow') el = 'note';
  if (el === 'axis-break') el = 'axis-y';
  const out: GraphSel = { el };
  for (const k of ['i', 'a', 'b', 'v', 'x'] as const) {
    const v = n(k);
    if (v !== undefined && Number.isFinite(v)) out[k] = v;
  }
  if (d.id) out.id = d.id;
  // Pie slices and their legend entries stand for a row of the table.
  if ((el === 'slice' || el === 'legend-item') && d.row !== undefined && d.row !== '') out.row = Number(d.row);
  if (el === 'axis-x' && node.tagName.toLowerCase() === 'text') out.label = true;
  return out;
}

/**
 * A category label under the X axis (a data set's name or a row title), for double-click to
 * rename. A single click still chooses the whole axis.
 */
export function tickTarget(target: EventTarget | null): GraphSel | null {
  const node = target instanceof Element ? target.closest<SVGElement>('[data-tick]') : null;
  if (!node) return null;
  const d = node.dataset;
  if (d.tick === 'ds' && d.i !== undefined && d.i !== '') return { el: 'axis-x', tick: 'ds', i: Number(d.i) };
  if (d.tick === 'row' && d.row !== undefined && d.row !== '') return { el: 'axis-x', tick: 'row', row: Number(d.row) };
  return null;
}

/**
 * What a person can do to a selected part, so the screen only shows the cues that work:
 * resize handles where dragging a handle resizes, a move cursor where dragging moves, and
 * "double-click to edit" where double-click types in place.
 */
export interface PartCaps {
  resize: boolean;
  move: boolean;
  edit: boolean;
}

export function partCaps(s: GraphSel): PartCaps {
  if (s.tick) return { resize: false, move: false, edit: true };
  const resize = s.el === 'graph' || s.el === 'plot';
  const move = s.el === 'note' || s.el === 'legend-item' || movablePart(s.el, s.label) !== null;
  const edit = s.el === 'title' || s.el === 'y-title' || s.el === 'y2-title' || s.el === 'note' || (s.el === 'legend-item' && (s.i !== undefined || s.row !== undefined)) || (s.el === 'axis-x' && !!s.label);
  return { resize, move, edit };
}

/** Ring of probe points used to find a small part near a fingertip, nearest first. */
export function probeRing(radius: number): [number, number][] {
  const out: [number, number][] = [];
  for (const r of [radius / 2, radius]) for (let k = 0; k < 8; k++) out.push([Math.round(r * Math.cos((k * Math.PI) / 4)), Math.round(r * Math.sin((k * Math.PI) / 4))]);
  return out;
}

/**
 * A finger covers several millimetres, so a tap that lands on empty space picks the
 * nearest part within `radius` pixels. Mouse clicks stay exact.
 */
export function hitNear(x: number, y: number, radius: number, root: Element): GraphSel | null {
  if (typeof document === 'undefined' || !document.elementFromPoint) return null;
  for (const [dx, dy] of probeRing(radius)) {
    const el = document.elementFromPoint(x + dx, y + dy);
    if (!el || !root.contains(el)) continue;
    const hit = hitTarget(el);
    if (hit) return hit;
  }
  return null;
}

/** Empty space inside the axes chooses the plot area; elsewhere, the whole graph. */
export function plotAt(x: number, y: number, root: Element): boolean {
  const r = root.querySelector('[data-el="plot"]')?.getBoundingClientRect();
  return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

export function sameSel(a: GraphSel | null, b: GraphSel | null): boolean {
  if (!a || !b) return a === b;
  return a.el === b.el && a.i === b.i && a.a === b.a && a.b === b.b && a.v === b.v && a.x === b.x && a.id === b.id && !!a.label === !!b.label && a.tick === b.tick && a.row === b.row;
}

/**
 * The selection after a click on `hit`, given the current one. A point selects its data set
 * first, and the point itself only once that data set is selected. A legend entry selects the
 * legend first, then the entry.
 */
export function drill(prev: GraphSel | null, hit: GraphSel): GraphSel {
  if (hit.el === 'point') {
    const inSet = prev && (prev.el === 'series' || prev.el === 'point') && prev.i === hit.i;
    return inSet ? hit : { el: 'series', i: hit.i };
  }
  if (hit.el === 'legend-item') return prev && (prev.el === 'legend' || prev.el === 'legend-item') ? hit : { el: 'legend' };
  return hit;
}

/** One level up: a point to its data set, a legend entry to the legend, anything else to nothing. */
export function parentSel(s: GraphSel): GraphSel | null {
  if (s.el === 'point') return { el: 'series', i: s.i };
  if (s.el === 'legend-item') return { el: 'legend' };
  return null;
}

const attr = (k: string, v: number | string | undefined) => (v === undefined ? '' : `[data-${k}="${typeof v === 'string' ? CSS_escape(v) : v}"]`);
function CSS_escape(s: string) {
  return s.replace(/["\\]/g, '\\$&');
}

/** A CSS selector for the drawn elements of a selection, inside the graph's svg. */
export function selSelector(s: GraphSel): string {
  if (s.tick === 'ds') return `[data-tick="ds"]${attr('i', s.i)}`;
  if (s.tick === 'row') return `[data-tick="row"]${attr('row', s.row)}`;
  switch (s.el) {
    case 'series':
    case 'curve':
      return `[data-el="${s.el}"]${attr('i', s.i)}`;
    case 'legend-item':
      return `[data-el="legend-item"]${attr('i', s.i)}${attr('row', s.row)}${attr('id', s.id)}`;
    case 'slice':
      return `[data-el="slice"]${attr('row', s.row)}`;
    case 'point':
      return `[data-el="point"]${attr('i', s.i)}${attr('v', s.v)}${attr('x', s.x)}`;
    case 'bracket':
      return `[data-el="bracket"]${attr('a', s.a)}${attr('b', s.b)}`;
    case 'note':
      return `[data-el="note"]${attr('id', s.id)}, [data-el="note-arrow"]${attr('id', s.id)}`;
    case 'axis-x':
      return s.label ? 'text[data-el="axis-x"]' : 'g[data-el="axis-x"]';
    case 'graph':
      return ':root';
    default:
      return `[data-el="${s.el}"]`;
  }
}

function setName(tb: DataTable, i: number | undefined) {
  return i === undefined ? t('Data set') : tb.datasets[i]?.title || t('Data set {letter}', { letter: letter(i) });
}

function rowName(tb: DataTable, row: number) {
  return tb.rowTitles?.[row] || t('Row {row}', { row: row + 1 });
}

/** A short name for the selection, as the Format panel's breadcrumb and screen readers say it. */
export function selName(s: GraphSel, tb: DataTable): string {
  if (s.tick === 'ds') return setName(tb, s.i);
  if (s.tick === 'row') return rowName(tb, s.row ?? 0);
  switch (s.el) {
    case 'graph': return t('Size');
    case 'plot': return t('Plot area');
    case 'series': return setName(tb, s.i);
    case 'point': return t('{name} point', { name: setName(tb, s.i) });
    case 'curve': return t('Fitted curve, {name}', { name: setName(tb, s.i) });
    case 'axis-x': return s.label ? t('X axis title') : t('X axis');
    case 'axis-y': return t('Y axis');
    case 'y-title': return t('Y axis title');
    case 'axis-y2': return t('Right Y axis');
    case 'title': return t('Title');
    case 'legend': return t('Legend');
    case 'legend-item':
      if (s.row !== undefined) return t('Legend entry, {name}', { name: rowName(tb, s.row) });
      return s.i === undefined ? t('Legend entry') : t('Legend entry, {name}', { name: setName(tb, s.i) });
    case 'slice': return rowName(tb, s.row ?? 0);
    case 'y2-title': return t('Right Y axis title');
    case 'row-labels': return t('Row labels');
    case 'values': return t('Values');
    case 'bracket': return t('Comparison, {a} vs {b}', { a: setName(tb, s.a), b: setName(tb, s.b) });
    case 'note': return t('Text');
    case 'equation': return t('Fit equation');
    case 'at-risk': return t('Number at risk');
    case 'ref-line': return t('Reference line');
  }
  return t('Graph');
}

/** The group a selection sits in, for the breadcrumb ("Data sets", "Axes"…). */
export function selGroup(s: GraphSel): string | null {
  if (s.el === 'series' || s.el === 'point' || s.el === 'curve') return t('Data sets');
  if (s.el.startsWith('axis') || s.el === 'y-title' || s.el === 'y2-title') return t('Axes');
  if (s.el === 'legend-item') return t('Legend');
  return null;
}

/** The Format panel section (and field) that edits a selection. */
export function formatSpot(s: GraphSel, t: DataTable): { section?: string; field?: string } {
  const isXY = t.kind === 'xy';
  if (s.tick === 'ds') return { section: 'datasets', field: s.i !== undefined ? `ds-${s.i}` : undefined };
  if (s.tick === 'row') return {};
  switch (s.el) {
    case 'series':
    case 'point':
    case 'curve':
    case 'legend-item':
      return { section: 'datasets', field: s.i !== undefined ? `ds-${s.i}` : undefined };
    case 'axis-y':
    case 'axis-y2':
      return { section: 'axes', field: 'y-min' };
    case 'axis-x':
      return s.label || !isXY ? { section: 'titles', field: 'x-title' } : { section: 'axes', field: 'x-min' };
    case 'title':
      return { section: 'titles', field: 'graph-title' };
    case 'y-title':
      return { section: 'titles', field: 'y-title' };
    case 'y2-title':
      return { section: 'titles' };
    case 'row-labels':
      return { section: 'datasets' };
    case 'values':
      return { section: 'type', field: 'forest-values' };
    case 'slice':
      return { section: 'colors', field: 'palette' };
    case 'at-risk':
      return { section: 'type' };
    case 'legend':
      return { section: 'legend' };
    case 'bracket':
      return { section: 'significance' };
    case 'note':
      return { section: 'notes', field: s.id ? `note-${s.id}` : undefined };
    case 'ref-line':
      return { section: 'type' };
    case 'graph':
    case 'plot':
      return { section: 'size' };
  }
  return {};
}

/** Every selectable part of a drawing in reading order, for Tab and Shift+Tab. */
export function partsInOrder(svg: SVGSVGElement): GraphSel[] {
  const out: GraphSel[] = [];
  for (const el of svg.querySelectorAll('[data-el]')) {
    const s = hitTarget(el);
    if (!s || s.el === 'point' || s.el === 'legend-item' || s.el === 'graph' || s.el === 'plot') continue;
    if (!out.some((o) => sameSel(o, s))) out.push(s);
  }
  return out;
}
