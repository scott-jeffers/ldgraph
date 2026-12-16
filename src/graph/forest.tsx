/**
 * Forest plot of a Column table: one row per data set, its mean as a square and its error
 * bar (95% CI by default) as a horizontal line, against a vertical reference line at no effect.
 * Works with raw values and with summary tables entered as mean with limits or ± errors.
 */
import { mv } from './moved';
import { scaleLinear } from 'd3-scale';
import type { DataTable, Graph } from '../model/types';
import { columnCellStats } from '../model/summary';
import { AXIS, PlotMark, EmptyNote, LABEL_PT, PT, TICK, TICK_PT, colorOf, errorHalf, errorLow, fmtTick, markFill, shapeOf, textWidth } from './GraphSVG';
import { shapePath } from './palette';
import { rich } from './richText';

export function forestGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const rows = table.datasets
    .map((d, i) => ({ i, title: d.title || `Data set ${i + 1}`, st: columnCellStats(table, i) }))
    .filter((r) => r.st && !o.series?.[table.datasets[r.i].id]?.hidden)
    .map((r) => {
      const d = r.st!;
      const ok = d.n > 1 || d.up !== undefined;
      const up = ok ? errorHalf(d, o.errorBar) : 0;
      const down = ok ? errorLow(d, o.errorBar) : 0;
      return { ...r, mean: d.mean, lo: d.mean - (Number.isFinite(down) ? down : 0), hi: d.mean + (Number.isFinite(up) ? up : 0) };
    });
  if (!rows.length) return <EmptyNote W={W} H={H} text="Enter data to draw a forest plot" />;
  const ref = o.refLine ?? 0;
  const lo = Math.min(ref, ...rows.map((r) => r.lo));
  const hi = Math.max(ref, ...rows.map((r) => r.hi));
  const fs = TICK_PT * PT;
  // One number of decimals for the whole column, enough for the smallest interval.
  const minWidth = Math.min(...rows.map((r) => r.hi - r.lo).filter((w) => w > 0), Math.abs(hi - lo) || 1);
  const dec = Math.min(4, Math.max(0, 1 - Math.floor(Math.log10(minWidth))));
  const fmtNum = (v: number) => v.toFixed(dec).replace('-', '−');
  const label = (r: (typeof rows)[number]) => `${fmtNum(r.mean)} [${fmtNum(r.lo)}, ${fmtNum(r.hi)}]`;
  const titleH = o.title ? LABEL_PT * PT * 1.25 + 8 : 6;
  const left = Math.min(W * 0.4, Math.max(...rows.map((r) => textWidth(r.title, TICK_PT))) + 12);
  const valuesW = Math.max(...rows.map((r) => textWidth(label(r), TICK_PT))) + 14;
  const right = W - 6 - valuesW;
  const bottom = H - (fs + 10) - (o.xTitle ? LABEL_PT * PT + 8 : 0) - 2;
  const x = scaleLinear()
    .domain([o.yMin ?? lo, o.yMax ?? hi])
    .nice()
    .range([left + 6, right]);
  // About one tick per 45 px, so labels never run together on a narrow plot.
  const ticks = x.ticks(Math.max(2, Math.min(6, Math.floor((right - left) / 45))));
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  const rowH = (bottom - titleH - 6) / rows.length;
  const yOf = (k: number) => titleH + 6 + rowH * (k + 0.5);
  const m = Math.max(2.6, Math.min(4.2, rowH / 5));
  const [d0, d1] = x.domain();
  return (
    <g>
      <PlotMark left={left} top={titleH} right={right} bottom={bottom} />
      {o.title && (
        <text x={W / 2} y={LABEL_PT * PT * 1.1} textAnchor="middle" fontSize={LABEL_PT * PT * 1.1} fontWeight={700} data-el="title" tabIndex={-1} transform={mv('title')}>
          {rich(o.title, LABEL_PT * PT * 1.1)}
        </text>
      )}
      {ref >= d0 && ref <= d1 && <line x1={x(ref)} x2={x(ref)} y1={titleH} y2={bottom} stroke="#000" strokeWidth={0.8} strokeDasharray="3 2" data-el="ref-line" />}
      {rows.map((r, k) => {
        const color = colorOf(o.palette, r.i);
        const cy = yOf(k);
        return (
          <g key={r.i} data-el="series" data-i={r.i} tabIndex={-1}>
            <text x={left} y={cy} dy="0.32em" textAnchor="end" fontSize={fs} data-tick="ds" data-i={r.i}>
              {r.title}
            </text>
            <line x1={x(Math.max(d0, r.lo))} x2={x(Math.min(d1, r.hi))} y1={cy} y2={cy} stroke={color} strokeWidth={1.4} />
            {[r.lo, r.hi].map((v, j) => (v >= d0 && v <= d1 ? <line key={j} x1={x(v)} x2={x(v)} y1={cy - m * 0.9} y2={cy + m * 0.9} stroke={color} strokeWidth={1.2} /> : null))}
            <path d={shapePath(shapeOf(r.i), m * 1.15)} transform={`translate(${x(r.mean).toFixed(2)},${cy.toFixed(2)})`} fill={markFill(r.i, color)} stroke={color} strokeWidth={0.9} data-el="point" data-i={r.i} data-v={r.mean}>
              <title>{`${r.title}: ${label(r)}`}</title>
            </path>
            <text x={W - 6} y={cy} dy="0.32em" textAnchor="end" fontSize={fs} fill="#333">
              {label(r)}
            </text>
          </g>
        );
      })}
      <g data-el="axis-x" tabIndex={-1}>
        <line x1={left + 6} x2={right} y1={bottom} y2={bottom} stroke="#000" strokeWidth={AXIS} strokeLinecap="square" />
        {ticks.map((t) => (
          <g key={t} transform={`translate(${x(t)},${bottom})`}>
            <line y2={TICK} stroke="#000" strokeWidth={AXIS} />
            <text y={TICK + 3} dy="0.71em" textAnchor="middle" fontSize={fs}>
              {fmtTick(t, step)}
            </text>
          </g>
        ))}
      </g>
      {o.xTitle && (
        <text x={(left + right) / 2} y={H - 4} textAnchor="middle" fontSize={LABEL_PT * PT} fontWeight={700} data-el="axis-x" tabIndex={-1} transform={mv('xTitle')}>
          {rich(o.xTitle, LABEL_PT * PT)}
        </text>
      )}
    </g>
  );
}
