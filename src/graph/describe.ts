/**
 * A plain-language description of a graph, for screen readers and as the description
 * inside exported SVG files: what kind of graph it is, and a short summary of each data
 * set. Pure, so it is unit tested.
 */
import { plainText } from './richText';
import type { DataTable, Graph } from '../model/types';
import { KINDS } from '../model/kinds';
import { describe as stats } from '../stats/descriptive';
import { letter } from '../model/factory';

const STYLE: Record<string, string> = {
  scatter: 'Scatter dot plot',
  bar: 'Bar graph',
  box: 'Box and whiskers plot',
  histogram: 'Histogram',
  violin: 'Violin plot',
  'before-after': 'Before-after plot',
  stacked: 'Stacked bar graph',
  forest: 'Forest plot',
  points: 'XY graph of points',
  'points-line': 'XY graph of points joined by lines',
  hbar: 'Horizontal bar graph',
  heatmap: 'Heatmap',
  bubble: 'Bubble plot',
  volcano: 'Volcano plot',
  splom: 'Scatterplot matrix',
  parallel: 'Parallel coordinates plot',
  cellplot: 'Cell plot',
  ternary: 'Ternary plot',
  scatter3d: '3D scatter plot',
  contour: 'Contour plot',
  map: 'Map',
  area: 'XY area graph',
  pie: 'Pie chart',
  donut: 'Donut chart',
};

const n3 = (v: number) => (Number.isFinite(v) ? Number(v.toPrecision(3)).toString() : 'not available');
const MAX_SETS = 8;

export function describeGraph(t: DataTable, g: Graph): string {
  const o = g.options;
  const kind =
    t.kind === 'survival' ? 'Survival curve' : t.kind === 'grouped' && o.style !== 'stacked' && o.style !== 'heatmap' ? 'Grouped graph' : t.kind === 'contingency' ? 'Graph of counts' : (STYLE[o.style] ?? 'Graph');
  const title = plainText(o.title) || g.name;
  const parts = [`${kind}${title ? `: ${title}` : ''}, from the ${KINDS[t.kind].name} table ${t.name}.`];
  const axes = [o.xTitle && `X axis: ${o.xTitle}`, o.yTitle && `Y axis: ${o.yTitle}${o.yLog ? ' (log scale)' : ''}`].filter(Boolean);
  if (axes.length) parts.push(`${axes.join('. ')}.`);

  const sets = t.datasets.filter((d) => !o.series?.[d.id]?.hidden);
  const named = (i: number) => t.datasets[i].title || `${KINDS[t.kind].setWord} ${letter(i)}`;
  const lines = sets.slice(0, MAX_SETS).map((d) => {
    const i = t.datasets.indexOf(d);
    const vals = d.values.flat().filter((v): v is number => typeof v === 'number');
    if (!vals.length) return `${named(i)}: no values`;
    if (t.kind === 'xy') {
      const xs = t.x.filter((v, r) => typeof v === 'number' && d.values[r]?.some((y) => typeof y === 'number')) as number[];
      return `${named(i)}: ${xs.length} X values from ${n3(Math.min(...xs))} to ${n3(Math.max(...xs))}, Y from ${n3(Math.min(...vals))} to ${n3(Math.max(...vals))}`;
    }
    if (t.kind === 'column' || t.kind === 'nested' || t.kind === 'multi') {
      const s = stats(vals);
      return `${named(i)}: n = ${s.n}, mean ${n3(s.mean)}, median ${n3(s.median)}`;
    }
    return `${named(i)}: ${vals.length} values from ${n3(Math.min(...vals))} to ${n3(Math.max(...vals))}`;
  });
  if (lines.length) parts.push(`${lines.join('; ')}.`);
  if (sets.length > MAX_SETS) parts.push(`And ${sets.length - MAX_SETS} more data sets.`);
  return parts.join(' ');
}
