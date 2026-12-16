/**
 * Right-click menus for the parts of a graph: a data set, one point, an axis,
 * the legend, a significance bracket, a fitted curve and the title. GraphSVG
 * tags each part with data-el (and data-i, data-a, data-b, data-v, data-x).
 */
import { useStore } from '../model/store';
import type { DataTable, Graph, GraphOptions, SeriesStyle } from '../model/types';
import { draws } from '../analysis/registry';
import { colorFor, NAMED_COLORS, SHAPE_NAMES, SHAPES, type Shape } from '../graph/palette';
import { pairKey } from '../graph/GraphSVG';
import { isExcluded, setExcluded } from '../model/edit';
import { letter } from '../model/factory';
import { SEP, type MenuSource, type MenuSub } from './model';
import { choicePatch, choicesFor, currentChoice } from '../graph/graphTypes';

export interface GraphMenuContext {
  graph: Graph;
  table: DataTable;
  set: (patch: Partial<GraphOptions>) => void;
  /** Open the Format panel at a section ("axes", "datasets", "titles", "significance", "legend"), optionally focusing a field. */
  openFormat: (section?: string, field?: string) => void;
}

export interface GraphTarget {
  el: string;
  i?: number;
  a?: number;
  b?: number;
  v?: number;
  x?: number;
}

export function graphTarget(target: EventTarget | null): GraphTarget | null {
  const node = target instanceof Element ? target.closest<SVGElement | HTMLElement>('[data-el]') : null;
  if (!node) return null;
  const n = (k: string) => (node.dataset[k] !== undefined ? Number(node.dataset[k]) : undefined);
  const el = node.dataset.el === 'y-title' ? 'axis-y' : node.dataset.el!;
  return { el, i: n('i'), a: n('a'), b: n('b'), v: n('v'), x: n('x') };
}

function setTitle(t: DataTable, i: number) {
  return t.datasets[i]?.title || `Data set ${letter(i)}`;
}

/** Change one data set's style; an empty style is removed. */
function patchSeries(ctx: GraphMenuContext, i: number, patch: Partial<SeriesStyle>): Partial<GraphOptions> {
  const id = ctx.table.datasets[i]?.id;
  if (!id) return {};
  const series = { ...(ctx.graph.options.series ?? {}) };
  const next: SeriesStyle = { ...(series[id] ?? {}), ...patch };
  for (const k of Object.keys(next) as (keyof SeriesStyle)[]) if (next[k] === undefined || next[k] === false) delete next[k];
  if (Object.keys(next).length) series[id] = next;
  else delete series[id];
  return { series };
}

export function seriesStyle(g: Graph, t: DataTable, i: number): { color: string; shape: Shape; open: boolean; hidden: boolean } {
  const st = g.options.series?.[t.datasets[i]?.id ?? ''];
  return { color: st?.color ?? colorFor(g.options.palette, i), shape: st?.shape ?? SHAPES[i % SHAPES.length], open: !!st?.open, hidden: !!st?.hidden };
}

function hasMarkers(g: Graph, t: DataTable) {
  if (t.kind === 'parts' || t.kind === 'survival' || t.kind === 'contingency') return false;
  if (t.kind === 'xy') return true;
  return g.options.showPoints && g.options.style !== 'box';
}

function seriesItems(ctx: GraphMenuContext, i: number): MenuSource {
  const { graph: g, table: t, set } = ctx;
  const cur = seriesStyle(g, t, i);
  const others = t.datasets.map((_, k) => k).filter((k) => k !== i && !seriesStyle(g, t, k).hidden);
  const shapeOwner = (sh: Shape) => others.find((k) => seriesStyle(g, t, k).shape === sh);
  const visible = t.datasets.filter((_, k) => !seriesStyle(g, t, k).hidden).length;
  return [
    { label: `Format ${setTitle(t, i)}…`, primary: true, run: () => ctx.openFormat('datasets', `ds-${i}`) },
    SEP,
    {
      kind: 'sub',
      label: 'Color',
      items: [
        ...NAMED_COLORS.map((c) => ({
          label: c.name,
          role: 'radio' as const,
          checked: cur.color.toUpperCase() === c.color.toUpperCase(),
          run: () => set(patchSeries(ctx, i, { color: c.color.toUpperCase() === colorFor(g.options.palette, i).toUpperCase() ? undefined : c.color })),
        })),
        SEP,
        { label: 'Palette color', run: () => set(patchSeries(ctx, i, { color: undefined })) },
      ],
    },
    hasMarkers(g, t) && {
      kind: 'sub',
      label: 'Marker shape',
      items: SHAPES.map((sh) => {
        const owner = shapeOwner(sh);
        return {
          label: SHAPE_NAMES[sh],
          role: 'radio' as const,
          checked: cur.shape === sh,
          disabled: owner !== undefined && cur.shape !== sh ? `${setTitle(t, owner)} uses this shape. Every data set keeps its own.` : false,
          run: () => set(patchSeries(ctx, i, { shape: sh === SHAPES[i % SHAPES.length] ? undefined : sh })),
        };
      }),
    },
    hasMarkers(g, t) && { label: 'Open markers', role: 'checkbox', checked: cur.open, run: () => set(patchSeries(ctx, i, { open: !cur.open })) },
    {
      label: 'Hide on this graph',
      role: 'checkbox',
      checked: cur.hidden,
      disabled: !cur.hidden && visible <= 1 ? 'The graph needs at least one data set' : false,
      run: () => set(patchSeries(ctx, i, { hidden: !cur.hidden })),
    },
    SEP,
    { label: 'Show in the data table', run: () => useStore.getState().select({ kind: 'table', id: t.id }) },
  ];
}

/** Find the table cell a drawn point came from. */
export function pointCell(t: DataTable, i: number, v: number, x?: number): [number, number] | null {
  const d = t.datasets[i];
  if (!d) return null;
  for (let r = 0; r < d.values.length; r++) {
    if (x !== undefined && t.x[r] !== x) continue;
    for (let k = 0; k < d.values[r].length; k++) if (d.values[r][k] === v && !isExcluded(d, r, k)) return [r, k];
  }
  return null;
}

function niceSteps(t: number): number[] {
  // The 1-2-5 steps around the current tick step.
  const e = Math.floor(Math.log10(t));
  const all = [-1, 0, 1].flatMap((d) => [1, 2, 5].map((m) => Number((m * 10 ** (e + d)).toPrecision(6))));
  const at = all.findIndex((s) => s >= t * 0.99);
  return all.slice(Math.max(0, at - 2), at + 3);
}

function axisStepItems(current: number | null | undefined, autoStep: number, apply: (v: number | null) => void): MenuSource {
  return [
    { label: 'Automatic', role: 'radio', checked: !current, run: () => apply(null) },
    ...niceSteps(autoStep > 0 ? autoStep : 1).map((s) => ({ label: `Every ${s}`, role: 'radio' as const, checked: current === s, run: () => apply(s) })),
  ];
}

/** Tick step currently drawn on an axis, read from the rendered tick labels' spacing. */
function drawnStep(svg: SVGSVGElement | null, axis: 'y' | 'x'): number {
  const texts = [...(svg?.querySelectorAll(`[data-el="axis-${axis}"] text`) ?? [])]
    .map((n) => Number((n.textContent ?? '').replace('−', '-')))
    .filter(Number.isFinite);
  const vals = [...new Set(texts)].sort((a, b) => a - b);
  return vals.length > 1 ? vals[1] - vals[0] : 1;
}

function legendItems(ctx: GraphMenuContext): MenuSource {
  const { graph: g, table: t, set } = ctx;
  const o = g.options;
  const s = useStore.getState();
  return [
    {
      kind: 'sub',
      label: 'Legend position',
      items: [
        { label: 'Right of the graph', role: 'radio', checked: o.legendPos !== 'top', run: () => set({ legendPos: 'right' }) },
        { label: 'Above the graph', role: 'radio', checked: o.legendPos === 'top', run: () => set({ legendPos: 'top' }) },
      ],
    },
    { label: 'Hide legend', run: () => set({ legend: false }) },
    SEP,
    { label: 'Edit labels in the data table', run: () => s.select({ kind: 'table', id: t.id }) },
  ];
}

export function graphElementMenu(ctx: GraphMenuContext, tgt: GraphTarget, svg: SVGSVGElement | null): MenuSource | null {
  const items = elementItems(ctx, tgt, svg);
  // A label dragged from its usual place can be put back.
  const part = ({ title: 'title', legend: 'legend', 'legend-item': 'legend', bracket: 'brackets', 'axis-x': 'xTitle', 'axis-y': 'yTitle' } as const)[tgt.el as 'title'];
  const moved = part && ctx.graph.options.moved?.[part];
  if (!items || !moved) return items;
  const rest = { ...ctx.graph.options.moved };
  delete rest[part];
  const names = { title: 'title', legend: 'legend', brackets: 'brackets', xTitle: 'X axis title', yTitle: 'Y axis title' };
  return [...items, SEP, { label: `Put the ${names[part]} back in place`, run: () => ctx.set({ moved: rest }) }];
}

function elementItems(ctx: GraphMenuContext, tgt: GraphTarget, svg: SVGSVGElement | null): MenuSource | null {
  const { graph: g, table: t, set } = ctx;
  const o = g.options;
  const s = useStore.getState();
  const related = s.project.analyses.filter((a) => a.tableId === t.id);
  const isXY = t.kind === 'xy';

  switch (tgt.el) {
    case 'series':
      return tgt.i === undefined ? null : seriesItems(ctx, tgt.i);
    case 'legend-item':
      // A legend entry stands for its data set, and also for the legend as a whole.
      return tgt.i === undefined
        ? null
        : [...seriesItems(ctx, tgt.i), SEP, ...legendItems(ctx)];
    case 'point': {
      if (tgt.i === undefined || tgt.v === undefined) return null;
      const cell = pointCell(t, tgt.i, tgt.v, tgt.x);
      return [
        {
          label: cell ? 'Exclude this value' : 'Exclude this value (it is a mean)',
          disabled: cell ? false : 'This point is a mean. Exclude its values in the data table.',
          run: () => cell && s.editTable(t.id, (tt) => setExcluded(tt, [[tgt.i!, cell[0], cell[1]]], true)),
        },
        SEP,
        ...seriesItems(ctx, tgt.i),
      ];
    }
    case 'axis-y': {
      const anyRange = o.yMin != null || o.yMax != null;
      return [
        { label: 'Format Y axis…', primary: true, run: () => ctx.openFormat('axes', 'y-min') },
        SEP,
        t.kind !== 'survival' && { label: 'Logarithmic scale', role: 'checkbox', checked: !!o.yLog, run: () => set({ yLog: !o.yLog }) },
        t.kind !== 'survival' && !o.yLog && { label: 'Start at zero', role: 'checkbox', checked: o.yFromZero, run: () => set({ yFromZero: !o.yFromZero }) },
        !o.yLog && { kind: 'sub', label: 'Tick spacing', items: axisStepItems(o.yStep, o.yStep || drawnStep(svg, 'y'), (v) => set({ yStep: v })) },
        anyRange && { label: 'Automatic range', run: () => set({ yMin: null, yMax: null }) },
        SEP,
        { label: 'Edit Y axis title', run: () => ctx.openFormat('titles', 'y-title') },
      ];
    }
    case 'axis-x': {
      const anyRange = o.xMin != null || o.xMax != null;
      return [
        { label: isXY ? 'Format X axis…' : 'Edit X axis title', primary: true, run: () => ctx.openFormat(isXY ? 'axes' : 'titles', isXY ? 'x-min' : 'x-title') },
        SEP,
        isXY && { label: 'Logarithmic scale', role: 'checkbox', checked: !!o.xLog, run: () => set({ xLog: !o.xLog }) },
        isXY && !o.xLog && { kind: 'sub', label: 'Tick spacing', items: axisStepItems(o.xStep, o.xStep || drawnStep(svg, 'x'), (v) => set({ xStep: v })) },
        isXY && anyRange && { label: 'Automatic range', run: () => set({ xMin: null, xMax: null }) },
        isXY && SEP,
        isXY && { label: 'Edit X axis title', run: () => ctx.openFormat('titles', 'x-title') },
      ];
    }
    case 'legend':
      return legendItems(ctx);
    case 'bracket': {
      if (tgt.a === undefined || tgt.b === undefined) return null;
      const hidden = o.hiddenPairs ?? [];
      const cmp = related.filter((a) => draws(a.type) === 'comparisons');
      return [
        { label: `Hide ${setTitle(t, tgt.a)} vs ${setTitle(t, tgt.b)}`, primary: true, run: () => set({ hiddenPairs: [...hidden, pairKey(tgt.a!, tgt.b!)] }) },
        hidden.length > 0 && { label: `Show ${hidden.length} hidden comparison${hidden.length > 1 ? 's' : ''}`, run: () => set({ hiddenPairs: [] }) },
        SEP,
        {
          kind: 'sub',
          label: 'Label',
          items: [
            { label: 'Stars (*, **, ***)', role: 'radio', checked: o.pLabel !== 'p', run: () => set({ pLabel: 'stars' }) },
            { label: 'P values', role: 'radio', checked: o.pLabel === 'p', run: () => set({ pLabel: 'p' }) },
          ],
        },
        { label: 'Also mark non-significant pairs (ns)', role: 'checkbox', checked: o.showNs, run: () => set({ showNs: !o.showNs }) },
        cmp.length > 1 && {
          kind: 'sub',
          label: 'Comparisons from',
          items: cmp.map((a) => ({ label: a.name, role: 'radio' as const, checked: o.comparisonsFrom === a.id, run: () => set({ comparisonsFrom: a.id }) })),
        },
        SEP,
        o.comparisonsFrom && { label: 'Go to the results', run: () => s.select({ kind: 'analysis', id: o.comparisonsFrom! }) },
        { label: 'Remove all brackets', run: () => set({ comparisonsFrom: null }) },
      ];
    }
    case 'curve':
      return [
        o.fitFrom && { label: 'Go to the fit results', primary: true, run: () => s.select({ kind: 'analysis', id: o.fitFrom! }) },
        { label: 'Hide fitted curves', run: () => set({ fitFrom: null }) },
        SEP,
        ...(tgt.i !== undefined ? seriesItems(ctx, tgt.i) : []),
      ];
    case 'title':
      return [
        { label: 'Edit graph title', primary: true, run: () => ctx.openFormat('titles', 'graph-title') },
        { label: 'Hide title', run: () => set({ title: '' }) },
        {
          kind: 'sub',
          label: 'Text size',
          items: [6, 7, 8, 10, 12].map((pt) => ({ label: `${pt} pt`, role: 'radio' as const, checked: (o.fontPt ?? 8) === pt, run: () => set({ fontPt: pt }) })),
        },
      ];
  }
  return null;
}

/**
 * "Change graph type" with every type that fits the table, each with its picture. The same
 * list as the Format panel and the new-graph dialog. Null when the table has only one type.
 */
export function graphTypeMenu(g: Graph, t: DataTable, set: (patch: Partial<GraphOptions>) => void): MenuSub | null {
  const all = choicesFor(t);
  if (all.length < 2) return null;
  const cur = currentChoice(t, g.options);
  return {
    kind: 'sub',
    label: 'Change graph type',
    items: all.map((c) => ({ label: c.name, icon: c.icon, role: 'radio' as const, checked: cur?.id === c.id, run: () => set(choicePatch(c)) })),
  };
}
