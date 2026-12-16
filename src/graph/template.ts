import type { DataTable, Graph, GraphOptions, SeriesStyle } from '../model/types';

/** Options that describe a graph's data or words rather than its look; a template never copies them. */
const OWN: (keyof GraphOptions)[] = [
  'title', 'xTitle', 'yTitle', 'y2Title', 'comparisonsFrom', 'fitFrom', 'hiddenPairs', 'notes',
  'yMin', 'yMax', 'yStep', 'xMin', 'xMax', 'xStep', 'yBreak', 'binWidth', 'series', 'style', 'refLine',
];

/**
 * The look of `src` as options for `dst`: size, text, palette, markers, error bars, legend,
 * axis scale and number format. The graph type comes along only between tables of the same
 * kind, and per-data-set colors, shapes and fills are matched by position.
 */
export function lookFrom(src: Graph, srcTable: DataTable | undefined, dstTable: DataTable): Partial<GraphOptions> {
  const out: Partial<GraphOptions> = {};
  for (const [k, v] of Object.entries(src.options) as [keyof GraphOptions, unknown][]) {
    if (!OWN.includes(k)) (out as Record<string, unknown>)[k] = v;
  }
  if (srcTable && srcTable.kind === dstTable.kind) out.style = src.options.style;
  if (srcTable && src.options.series) {
    const series: Record<string, SeriesStyle> = {};
    dstTable.datasets.forEach((d, i) => {
      const st = src.options.series?.[srcTable.datasets[i]?.id ?? ''];
      if (!st) return;
      // Whether a data set is shown, or on the right axis, belongs to the data, not the look.
      const { hidden: _h, rightAxis: _r, ...look } = st;
      if (Object.keys(look).length) series[d.id] = look;
    });
    out.series = series;
  }
  return out;
}
