/**
 * Histogram of a Column table: each data set's values counted in equal-width bins
 * (Freedman-Diaconis width rounded to 1, 2, 2.5 or 5 × 10^k unless the graph sets one),
 * drawn as touching bars. Several data sets share the bins and sit side by side.
 */
import { legendAt, mv, withMove } from './moved';
import { scaleLinear } from 'd3-scale';
import type { DataTable, Graph } from '../model/types';
import { flatValues } from '../model/factory';
import { clean } from '../stats/descriptive';
import { autoBins, binCounts } from '../stats/moreTests';
import { look, wholeYTicks, EmptyNote, LABEL_PT, TITLE_PT, LEGEND_TOP, PT, TICK, TICK_PT, YAxis, colorOf, fmtTick, legendRows, niceY, stepTicks, textWidth, yAxisWidth, titleBand, axisStroke, tickSpan } from './GraphSVG';
import { rich } from './richText';

export function histogramGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const sets = table.datasets
    .map((d, i) => ({ i, title: d.title || `Data set ${i + 1}`, vals: clean(flatValues(d)) }))
    .filter((s) => s.vals.length && !o.series?.[table.datasets[s.i].id]?.hidden);
  if (!sets.length) return <EmptyNote W={W} H={H} text="Enter data to draw a histogram" />;
  const bins = autoBins(sets.flatMap((s) => s.vals), o.binWidth ?? undefined);
  const counts = sets.map((s) => binCounts(s.vals, bins.edges));
  const hi = Math.max(1, ...counts.flat());

  const showLegend = sets.length > 1 && o.legend !== false;
  const legendW = showLegend && !LEGEND_TOP ? Math.max(...sets.map((s) => textWidth(s.title, TICK_PT))) + 24 : 0;
  const titleH0 = o.title ? titleBand() : 4;
  const topLegend = showLegend && LEGEND_TOP ? legendRows(sets.map((s) => s.title), W - 16, 9) : null;
  const titleH = titleH0 + (topLegend?.height ?? 0);
  const xLabelH = TICK_PT * PT * 1.15 + 9;
  const xTitleH = o.xTitle ? LABEL_PT * PT + 6 : 0;
  const bottom = H - xLabelH - xTitleH - 4;
  const y0 = niceY(0, hi, true, 0, 0);
  wholeYTicks(y0);
  const left = yAxisWidth(y0, o.yTitle || 'Count') + 2;
  const right = W - 6 - legendW;
  const y = y0.range([bottom, titleH]);
  const e = bins.edges;
  const x = scaleLinear().domain([e[0], e[e.length - 1]]).range([left + 4, right]);
  const xticks = stepTicks(x.domain(), o.xStep) ?? (e.length <= 12 ? e : x.ticks(8));
  const xstep = xticks.length > 1 ? xticks[1] - xticks[0] : bins.width;
  const sub = (x(e[1]) - x(e[0])) / sets.length;
  const yb = y(0);

  return (
    <g>
      {o.title && (
        <text x={(left + right) / 2} y={TITLE_PT * PT} textAnchor="middle" fontSize={TITLE_PT * PT} {...look('title')} data-el="title" tabIndex={-1} transform={mv('title')}>
          {rich(o.title, TITLE_PT * PT)}
        </text>
      )}
      <YAxis y={y} left={left} top={titleH} bottom={bottom} title={o.yTitle || 'Count'} right={right} />
      {sets.map((s, k) => {
        const color = colorOf(o.palette, s.i);
        return (
          <g key={s.i} data-el="series" data-i={s.i} tabIndex={-1}>
            {counts[k].map((c, b) =>
              c > 0 ? (
                <rect key={b} x={x(e[b]) + k * sub} width={Math.max(0.5, sub)} y={y(c)} height={Math.max(0, yb - y(c))} fill={color} fillOpacity={0.85} stroke="#fff" strokeWidth={1}>
                  <title>{`${s.title}: ${c} value${c === 1 ? '' : 's'} from ${+e[b].toPrecision(6)} to below ${+e[b + 1].toPrecision(6)}`}</title>
                </rect>
              ) : null,
            )}
          </g>
        );
      })}
      <g data-el="axis-x" tabIndex={-1} {...look('ticks')}>
        <line x1={left} x2={right} y1={bottom} y2={bottom} {...axisStroke()} strokeLinecap="square" />
        {xticks.map((t) => (
          <g key={t} transform={`translate(${x(t)},${bottom})`}>
            <line y1={tickSpan()[0]} y2={tickSpan()[1]} {...axisStroke()} />
            <text y={TICK + 3 + TICK_PT * PT * 0.8} textAnchor="middle" fontSize={TICK_PT * PT}>
              {fmtTick(t, xstep)}
            </text>
          </g>
        ))}
        {o.xTitle && (
          <text x={(left + right) / 2} y={H - 6} textAnchor="middle" fontSize={LABEL_PT * PT} {...look('xTitle')} data-el="axis-x" tabIndex={-1} transform={mv('xTitle')}>
            {rich(o.xTitle, LABEL_PT * PT)}
          </text>
        )}
      </g>
      {showLegend && (
        <g transform={withMove('legend', topLegend ? `translate(8,${titleH0 + 2 + (TICK_PT * PT) / 2})` : `translate(${right + 10},${titleH + 6})`)} {...look('legend')} data-el="legend" tabIndex={-1}>
          {sets.map((s, k) => (
            <g key={s.i} transform={legendAt(`i${s.i}`, topLegend ? `translate(${topLegend.pos[k].x},${topLegend.pos[k].y})` : `translate(0,${k * (TICK_PT * PT + 6)})`)} data-el="legend-item" data-i={s.i}>
              <rect x={0} y={-4} width={9} height={8} fill={colorOf(o.palette, s.i)} fillOpacity={0.85} />
              <text x={14} dy="0.32em" fontSize={TICK_PT * PT}>
                {s.title}
              </text>
            </g>
          ))}
        </g>
      )}
    </g>
  );
}
