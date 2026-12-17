/**
 * Forest plot of a Column table: one row per data set, its mean as a square and its error
 * bar (95% CI by default) as a horizontal line, against a vertical reference line at no effect.
 * Works with raw values and with summary tables entered as mean with limits or ± errors.
 */
import { mv } from './moved';
import { scaleLinear, scaleLog } from 'd3-scale';
import { ratioRows } from './ratios';
import type { DataTable, Graph } from '../model/types';
import { columnCellStats } from '../model/summary';
import { look, PlotMark, EmptyNote, LABEL_PT, TITLE_PT, PT, TICK, TICK_PT, colorOf, errorHalf, errorLow, fmtTick, markFill, shapeOf, textWidth, titleBand, axisStroke, tickSpan, markR, fillOf } from './GraphSVG';
import { shapePath } from './palette';
import { rich } from './richText';

const RATIO_NAMES = { or: 'Odds ratio', rr: 'Relative risk', hr: 'Hazard ratio' };

export function forestGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  // Contingency and Survival tables: ratios with their 95% CI on a log axis, no effect at 1.
  const ratio = table.kind === 'contingency' || table.kind === 'survival' ? ratioRows(table, o.ratio) : null;
  const rows = ratio
    ? ratio.rows.filter((r) => !o.series?.[table.datasets[r.i]?.id]?.hidden || table.kind === 'contingency').map((r) => ({ i: r.i, title: r.title, mean: r.est, lo: r.lo, hi: r.hi }))
    : table.datasets
    .map((d, i) => ({ i, title: d.title || `Data set ${i + 1}`, st: columnCellStats(table, i) }))
    .filter((r) => r.st && !o.series?.[table.datasets[r.i].id]?.hidden)
    .map((r) => {
      const d = r.st!;
      const ok = d.n > 1 || d.up !== undefined;
      const up = ok ? errorHalf(d, o.errorBar) : 0;
      const down = ok ? errorLow(d, o.errorBar) : 0;
      return { ...r, mean: d.mean, lo: d.mean - (Number.isFinite(down) ? down : 0), hi: d.mean + (Number.isFinite(up) ? up : 0) };
    });
  if (!rows.length)
    return (
      <EmptyNote
        W={W}
        H={H}
        text={ratio ? (table.kind === 'survival' ? 'A hazard ratio needs two groups with subjects' : 'Ratios need two rows and two outcome columns of counts') : 'Enter data to draw a forest plot'}
      />
    );
  const ref = o.refLine ?? (ratio ? 1 : 0);
  const lo = Math.min(ref, ...rows.map((r) => r.lo));
  const hi = Math.max(ref, ...rows.map((r) => r.hi));
  const xTitle = o.xTitle || (ratio ? `${RATIO_NAMES[ratio.kind]} vs ${ratio.reference}, 95% CI` : '');
  const fs = TICK_PT * PT;
  // One number of decimals for the whole column, enough for the smallest interval.
  const minWidth = Math.min(...rows.map((r) => r.hi - r.lo).filter((w) => w > 0), Math.abs(hi - lo) || 1);
  const dec = ratio ? 2 : Math.min(4, Math.max(0, 1 - Math.floor(Math.log10(minWidth))));
  const fmtNum = (v: number) => v.toFixed(dec).replace('-', '−');
  const label = (r: (typeof rows)[number]) => `${fmtNum(r.mean)} [${fmtNum(r.lo)}, ${fmtNum(r.hi)}]`;
  const titleH = o.title ? titleBand() : 6;
  const left = Math.min(W * 0.4, Math.max(...rows.map((r) => textWidth(r.title, TICK_PT))) + 12);
  const showValues = o.forestValues !== false;
  const valuesW = showValues ? Math.max(...rows.map((r) => textWidth(label(r), TICK_PT))) + 14 : 10;
  const right = W - 6 - valuesW;
  const bottom = H - (fs + 10) - (xTitle ? LABEL_PT * PT + 8 : 0) - 2;
  // About one tick per 45 px, so labels never run together on a narrow plot.
  const most = Math.max(2, Math.min(6, Math.floor((right - left) / 45)));
  const pos = (v: number | null | undefined) => (v != null && v > 0 ? v : undefined);
  const x = ratio
    ? scaleLog()
        .domain([pos(o.yMin) ?? lo * 0.9, pos(o.yMax) ?? hi * 1.1])
        .range([left + 6, right])
    : scaleLinear()
        .domain([o.yMin ?? lo, o.yMax ?? hi])
        .nice()
        .range([left + 6, right]);
  const ticks = ratio ? logTicks(x.domain()[0], x.domain()[1], most) : x.ticks(most);
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  const tickText = (t: number) => (ratio ? String(+t.toPrecision(2)) : fmtTick(t, step));
  const rowH = (bottom - titleH - 6) / rows.length;
  const yOf = (k: number) => titleH + 6 + rowH * (k + 0.5);
  const m = Math.max(2.6, Math.min(4.2, rowH / 5));
  const [d0, d1] = x.domain();
  return (
    <g>
      <PlotMark left={left} top={titleH} right={right} bottom={bottom} />
      {o.title && (
        <text x={W / 2} y={TITLE_PT * PT} textAnchor="middle" fontSize={TITLE_PT * PT} {...look('title')} data-el="title" tabIndex={-1} transform={mv('title')}>
          {rich(o.title, TITLE_PT * PT)}
        </text>
      )}
      {ref >= d0 && ref <= d1 && <line x1={x(ref)} x2={x(ref)} y1={titleH} y2={bottom} stroke="#000" strokeWidth={0.8} strokeDasharray="3 2" data-el="ref-line" />}
      {/* Three parts a person can pick apart: the row labels (drag sideways, double-click to rename),
          each row's mark and interval (its data set), and the column of values (drag sideways). */}
      <g data-el="row-labels" tabIndex={-1} transform={mv('rowLabels')}>
        {rows.map((r, k) => (
          <text key={r.i} x={left} y={yOf(k)} dy="0.32em" textAnchor="end" fontSize={fs} data-tick="ds" data-i={r.i}>
            {r.title}
          </text>
        ))}
      </g>
      {rows.map((r, k) => {
        const color = colorOf(o.palette, r.i);
        const cy = yOf(k);
        return (
          <g key={r.i} data-el="series" data-i={r.i} tabIndex={-1}>
            {/* A wider invisible stroke, so the thin interval line is easy to hit. */}
            <line x1={x(Math.max(d0, r.lo))} x2={x(Math.min(d1, r.hi))} y1={cy} y2={cy} stroke="transparent" strokeWidth={8} data-screen-only="" />
            <line x1={x(Math.max(d0, r.lo))} x2={x(Math.min(d1, r.hi))} y1={cy} y2={cy} stroke={color} strokeWidth={1.4} />
            {[r.lo, r.hi].map((v, j) => (v >= d0 && v <= d1 ? <line key={j} x1={x(v)} x2={x(v)} y1={cy - m * 0.9} y2={cy + m * 0.9} stroke={color} strokeWidth={1.2} /> : null))}
            <path d={shapePath(shapeOf(r.i), markR(r.i, m * 1.15))} fillOpacity={fillOf(r.i)} transform={`translate(${x(r.mean).toFixed(2)},${cy.toFixed(2)})`} fill={markFill(r.i, color)} stroke={color} strokeWidth={0.9} data-el="point" data-i={r.i} data-v={r.mean}>
              <title>{`${r.title}: ${label(r)}`}</title>
            </path>
          </g>
        );
      })}
      {showValues && (
        <g data-el="values" tabIndex={-1} transform={mv('values')}>
          {rows.map((r, k) => (
            <text key={r.i} x={W - 6} y={yOf(k)} dy="0.32em" textAnchor="end" fontSize={fs} fill="#333">
              {label(r)}
            </text>
          ))}
        </g>
      )}
      <g data-el="axis-x" tabIndex={-1} {...look('ticks')}>
        <line x1={left + 6} x2={right} y1={bottom} y2={bottom} {...axisStroke()} strokeLinecap="square" />
        {ticks.map((t) => (
          <g key={t} transform={`translate(${x(t)},${bottom})`}>
            <line y1={tickSpan()[0]} y2={tickSpan()[1]} {...axisStroke()} />
            <text y={TICK + 3} dy="0.71em" textAnchor="middle" fontSize={fs}>
              {tickText(t)}
            </text>
          </g>
        ))}
      </g>
      {xTitle && (
        <text x={(left + right) / 2} y={H - 4} textAnchor="middle" fontSize={LABEL_PT * PT} {...look('xTitle')} data-el="axis-x" tabIndex={-1} transform={mv('xTitle')}>
          {rich(xTitle, LABEL_PT * PT)}
        </text>
      )}
    </g>
  );
}

/** Round ratio ticks (…0.1, 0.2, 0.5, 1, 2, 5, 10…) inside the range, thinned to at most `most`, always keeping 1 when it is inside. */
function logTicks(lo: number, hi: number, most: number): number[] {
  const all: number[] = [];
  for (let e = Math.floor(Math.log10(lo)) - 1; e <= Math.ceil(Math.log10(hi)) + 1; e++)
    for (const m of [1, 2, 5]) {
      const v = +(m * 10 ** e).toPrecision(2);
      if (v >= lo && v <= hi) all.push(v);
    }
  if (all.length <= most) return all;
  const k = Math.ceil(all.length / most);
  const one = all.indexOf(1);
  const off = one >= 0 ? one % k : 0;
  return all.filter((_, j) => j % k === off);
}
