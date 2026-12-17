/**
 * Horizontal bars, heatmaps, bubble plots and volcano plots. Each follows the same frame
 * as the other graphs (title, axes, legend on the right or on top, movable labels).
 */
import { mv, withMove } from './moved';
import { scaleBand, scaleLinear } from 'd3-scale';
import type { DataTable, Graph } from '../model/types';
import { flatValues } from '../model/factory';
import { cellStats, columnCellStats } from '../model/summary';
import { clean } from '../stats/descriptive';
import { formatP } from '../stats/format';
import { shapePath } from './palette';
import { plainText, rich } from './richText';
import { look, AXIS, EmptyNote, LABEL_PT, TITLE_PT, PT, PlotMark, TICK, TICK_PT, YAxis, colorOf, errorHalf, errorLow, fmtTick, markFill, niceY, shapeOf, textWidth, yAxisWidth, titleBand, axisStroke, tickSpan, markR, fillOf } from './GraphSVG';
import { rowGroups } from './multiGraphs';
import { HEAT_RAMP, VOLCANO_DEFAULT, bubbleKey, bubblePoints, bubbleRadius, bubbleTime, heatColor, heatInk, volcanoPoints } from './moreGraphs';

type Linear = ReturnType<typeof scaleLinear<number, number>>;

function title(o: Graph['options'], x: number) {
  if (!o.title) return null;
  return (
    <text x={x} y={TITLE_PT * PT} textAnchor="middle" fontSize={TITLE_PT * PT} {...look('title')} data-el="title" tabIndex={-1} transform={mv('title')}>
      {rich(o.title, TITLE_PT * PT)}
    </text>
  );
}

/** A bottom value axis with ticks, labels and an optional title. */
function xAxis({ x, left, right, bottom, H, title }: { x: Linear; left: number; right: number; bottom: number; H: number; title: string }) {
  const ticks = x.ticks(Math.max(2, Math.min(7, Math.floor((right - left) / 48))));
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  return (
    <>
      <g data-el="axis-x" tabIndex={-1} {...look('ticks')}>
        <rect data-screen-only x={left} y={bottom - 3} width={Math.max(1, right - left)} height={TICK_PT * PT + 13} fill="transparent" />
        <line x1={left} x2={right} y1={bottom} y2={bottom} {...axisStroke()} strokeLinecap="square" />
        {ticks.map((t) => (
          <g key={t} transform={`translate(${x(t)},${bottom})`}>
            <line y1={tickSpan()[0]} y2={tickSpan()[1]} {...axisStroke()} />
            <text y={TICK + 3} dy="0.71em" textAnchor="middle" fontSize={TICK_PT * PT}>
              {fmtTick(t, step)}
            </text>
          </g>
        ))}
      </g>
      {title && (
        <text x={(left + right) / 2} y={H - 4} textAnchor="middle" fontSize={LABEL_PT * PT} {...look('xTitle')} data-el="axis-x" tabIndex={-1} transform={mv('xTitle')}>
          {rich(title, LABEL_PT * PT)}
        </text>
      )}
    </>
  );
}

const bottomFor = (H: number, xTitle: string) => H - (TICK_PT * PT + 10) - (xTitle ? LABEL_PT * PT + 8 : 0) - 2;
const titleTop = (o: Graph['options']) => (o.title ? titleBand() : 6);

/** Same spread every time for the same values: points sit in a narrow band around the bar's middle. */
function jitter(k: number, n: number, half: number) {
  if (n <= 1) return 0;
  const golden = 0.618033988749895;
  return (((k * golden) % 1) * 2 - 1) * half;
}

// ------------------------------------------------------------------ Horizontal bars

/** Column data drawn sideways: one bar per data set, the mean as its length, error bars across. */
export function hbarGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const rows = table.datasets
    .map((d, i) => ({ i, title: d.title || `Data set ${i + 1}`, st: columnCellStats(table, i), vals: clean(flatValues(d)) }))
    .filter((r) => r.st && !o.series?.[table.datasets[r.i].id]?.hidden)
    .map((r) => {
      const d = r.st!;
      const ok = d.n > 1 || d.up !== undefined;
      const up = ok ? errorHalf(d, o.errorBar) : 0;
      const down = ok ? errorLow(d, o.errorBar) : 0;
      return { ...r, mean: d.mean, lo: d.mean - (Number.isFinite(down) ? down : 0), hi: d.mean + (Number.isFinite(up) ? up : 0) };
    });
  if (!rows.length) return <EmptyNote W={W} H={H} text="Enter data to draw this graph" />;
  const pts = o.showPoints;
  const lo = Math.min(...rows.map((r) => Math.min(r.lo, ...(pts ? r.vals : []))), o.yFromZero !== false ? 0 : Infinity);
  const hi = Math.max(...rows.map((r) => Math.max(r.hi, ...(pts ? r.vals : []))), o.yFromZero !== false ? 0 : -Infinity);
  const titleH = titleTop(o);
  const left = Math.min(W * 0.4, Math.max(...rows.map((r) => textWidth(r.title, TICK_PT))) + 12);
  const right = W - 10;
  const bottom = bottomFor(H, o.yTitle);
  const x = scaleLinear()
    .domain([o.yMin ?? lo, o.yMax ?? (hi === lo ? lo + 1 : hi)])
    .nice()
    .range([left + 2, right]);
  const band = scaleBand<number>().domain(rows.map((_, k) => k)).range([titleH + 4, bottom - 4]).paddingInner(0.3).paddingOuter(0.2);
  const bh = band.bandwidth();
  const base = x(Math.max(x.domain()[0], Math.min(x.domain()[1], 0)));
  const cap = Math.min(bh * 0.35, 7);
  const r = Math.max(1.8, Math.min(3, bh / 7));
  return (
    <g>
      <PlotMark left={left} top={titleH} right={right} bottom={bottom} />
      {title(o, (left + right) / 2)}
      <g data-el="axis-y" tabIndex={-1} {...look('ticks')}>
        <line x1={left} x2={left} y1={titleH} y2={bottom} {...axisStroke()} strokeLinecap="square" />
        {rows.map((row, k) => (
          <text key={row.i} x={left - 6} y={(band(k) ?? 0) + bh / 2} dy="0.32em" textAnchor="end" fontSize={TICK_PT * PT} data-tick="ds" data-i={row.i}>
            {row.title}
          </text>
        ))}
      </g>
      {rows.map((row, k) => {
        const color = colorOf(o.palette, row.i);
        const y0 = band(k) ?? 0;
        const mid = y0 + bh / 2;
        const xm = x(row.mean);
        return (
          <g key={row.i} data-el="series" data-i={row.i} tabIndex={-1}>
            <rect x={Math.min(base, xm)} y={y0} width={Math.abs(xm - base)} height={bh} fill={pts ? '#fff' : color} fillOpacity={pts ? 1 : 0.85} stroke={color} strokeWidth={1.1}>
              <title>{`${row.title}: mean ${+row.mean.toPrecision(6)}`}</title>
            </rect>
            {o.errorBar !== 'none' && row.hi > row.lo && (
              <g stroke="#000" strokeWidth={AXIS}>
                <line x1={x(row.lo)} x2={x(row.hi)} y1={mid} y2={mid} />
                <line x1={x(row.hi)} x2={x(row.hi)} y1={mid - cap / 2} y2={mid + cap / 2} />
                <line x1={x(row.lo)} x2={x(row.lo)} y1={mid - cap / 2} y2={mid + cap / 2} />
              </g>
            )}
            {pts &&
              row.vals.map((v, j) => (
                <path key={j} d={shapePath(shapeOf(row.i), markR(row.i, r))} fillOpacity={fillOf(row.i)} transform={`translate(${x(v).toFixed(2)},${(mid + jitter(j, row.vals.length, bh * 0.3)).toFixed(2)})`} fill={markFill(row.i, color)} stroke="#fff" strokeWidth={0.6} data-el="point" data-i={row.i} data-v={v}>
                  <title>{`${row.title}: ${v}`}</title>
                </path>
              ))}
          </g>
        );
      })}
      {xAxis({ x, left, right, bottom, H, title: o.yTitle })}
    </g>
  );
}

// ------------------------------------------------------------------ Heatmap

/** A Grouped table as a grid: one row per table row, one column per data set, the cell's mean as its shade. */
export function heatmapGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const num = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
  const nRows = Math.max(0, ...table.datasets.map((d) => d.values.length));
  const rows = Array.from({ length: nRows }, (_, r) => r).filter((r) => table.datasets.some((d) => d.values[r]?.some(num)));
  const sets = table.datasets.map((d, i) => ({ i, title: d.title || `Data set ${i + 1}` })).filter((s) => !o.series?.[table.datasets[s.i].id]?.hidden && rows.some((r) => table.datasets[s.i].values[r]?.some(num)));
  if (!rows.length || !sets.length) return <EmptyNote W={W} H={H} text="Enter data to draw a heatmap" />;
  const means = rows.map((r) => sets.map((s) => cellStats(table, s.i, r)?.mean ?? null));
  const all = means.flat().filter(num);
  const lo = o.yMin ?? Math.min(...all);
  const hi = o.yMax ?? Math.max(...all);
  const span = hi - lo || 1;
  const fs = TICK_PT * PT;
  const titleH = titleTop(o);
  const rowLabels = rows.map((r) => table.rowTitles?.[r] || `Row ${r + 1}`);
  // The row axis title (the table's X title, as on clustered bars) runs up the left side.
  const rowTitleW = o.xTitle ? LABEL_PT * PT + 8 : 0;
  const left = rowTitleW + Math.min(W * 0.35, Math.max(...rowLabels.map((l) => textWidth(l, TICK_PT))) + 10);
  const barW = 10;
  const keyW = barW + 8 + Math.max(textWidth(fmtTick(hi, span / 4), TICK_PT), textWidth(fmtTick(lo, span / 4), TICK_PT)) + 10;
  const right = W - 6 - keyW;
  const colLabelH = fs * 1.2 + 8;
  const bottom = H - colLabelH - 2;
  const cw = (right - left) / sets.length;
  const ch = (bottom - titleH) / rows.length;
  const decimals = Math.min(3, Math.max(0, 2 - Math.floor(Math.log10(Math.max(Math.abs(hi), Math.abs(lo), 1e-9)))));
  const showValues = o.cellValues !== false && cw > fs * 2.4 && ch > fs * 1.3;
  const keyTop = titleH;
  const keyH = Math.min(bottom - titleH, 140);
  const keyTicks = scaleLinear().domain([lo, hi]).ticks(4).filter((t) => t >= lo && t <= hi);
  const keyStep = keyTicks.length > 1 ? keyTicks[1] - keyTicks[0] : span;
  const gid = `heat-${graph.id}`;
  return (
    <g>
      <PlotMark left={left} top={titleH} right={right} bottom={bottom} />
      {title(o, (left + right) / 2)}
      <g data-el="series" data-i={0} tabIndex={-1}>
        {rows.map((r, a) =>
          sets.map((s, b) => {
            const m = means[a][b];
            const t = m == null ? NaN : (m - lo) / span;
            return (
              <g key={`${r}-${s.i}`}>
                <rect x={left + b * cw} y={titleH + a * ch} width={cw} height={ch} fill={m == null ? '#fff' : heatColor(t)} stroke="#fff" strokeWidth={2}>
                  <title>{`${rowLabels[a]}, ${s.title}: ${m == null ? 'no value' : +m.toPrecision(6)}`}</title>
                </rect>
                {m == null && <line x1={left + b * cw + 4} x2={left + (b + 1) * cw - 4} y1={titleH + (a + 0.5) * ch} y2={titleH + (a + 0.5) * ch} stroke="#B9BCC8" strokeWidth={0.8} />}
                {showValues && m != null && (
                  <text x={left + (b + 0.5) * cw} y={titleH + (a + 0.5) * ch} dy="0.32em" textAnchor="middle" fontSize={fs} fill={heatInk(t)} pointerEvents="none">
                    {m.toFixed(decimals).replace('-', '−')}
                  </text>
                )}
              </g>
            );
          }),
        )}
      </g>
      <g data-el="axis-y" tabIndex={-1} {...look('ticks')}>
        {rowLabels.map((l, a) => (
          <text key={a} x={left - 6} y={titleH + (a + 0.5) * ch} dy="0.32em" textAnchor="end" fontSize={fs} data-tick="row" data-row={rows[a]}>
            {l}
          </text>
        ))}
      </g>
      <g data-el="axis-x" tabIndex={-1} {...look('ticks')}>
        {sets.map((s, b) => (
          <text key={s.i} x={left + (b + 0.5) * cw} y={bottom + 6} dy="0.71em" textAnchor="middle" fontSize={fs} data-tick="ds" data-i={s.i}>
            {s.title}
          </text>
        ))}
      </g>
      {o.xTitle && (
        <text transform={withMove('xTitle', `translate(${LABEL_PT * PT},${(titleH + bottom) / 2}) rotate(-90)`)} textAnchor="middle" fontSize={LABEL_PT * PT} {...look('xTitle')} data-el="axis-x" tabIndex={-1}>
          {rich(o.xTitle, LABEL_PT * PT)}
        </text>
      )}
      <g transform={withMove('legend', `translate(${right + 10},${keyTop})`)} {...look('legend')} data-el="legend" tabIndex={-1}>
        <defs>
          <linearGradient id={gid} x1="0" y1="1" x2="0" y2="0">
            {HEAT_RAMP.map((c, k) => (
              <stop key={k} offset={k / (HEAT_RAMP.length - 1)} stopColor={c} />
            ))}
          </linearGradient>
        </defs>
        <rect x={0} y={0} width={barW} height={keyH} fill={`url(#${gid})`} />
        {keyTicks.map((t) => {
          const yy = keyH - ((t - lo) / span) * keyH;
          return (
            <g key={t} transform={`translate(${barW},${yy})`}>
              <line x2={3} {...axisStroke()} />
              <text x={6} dy="0.32em" fontSize={fs}>
                {fmtTick(t, keyStep)}
              </text>
            </g>
          );
        })}
        {o.yTitle && (
          <text x={0} y={keyH + fs + 6} fontSize={fs} fontWeight={700}>
            {plainText(o.yTitle)}
          </text>
        )}
      </g>
    </g>
  );
}

// ------------------------------------------------------------------ Bubble plot

/** A Multiple variables table as a bubble plot: two variables place each row, a third sets the bubble's area. */
export function bubbleGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  if (table.datasets.length < 3) return <EmptyNote W={W} H={H} text="A bubble plot needs three variables: X, Y and size" />;
  const sel = o.bubble ?? { x: 0, y: 1, size: 2 };
  const pts = bubblePoints(table, sel.x, sel.y, sel.size);
  if (!pts.length) return <EmptyNote W={W} H={H} text="Enter X, Y and size values to draw bubbles" />;
  // Over time: the axes and bubble sizes come from every time, so they hold still while it plays.
  const when = bubbleTime(table, sel);
  const timeOf = (r: number) => (sel.time == null ? null : (table.datasets[sel.time]?.values[r]?.[0] ?? null));
  const shown = when ? pts.filter((p) => timeOf(p.row) === when.at) : pts;
  const groups = sel.color != null ? rowGroups(table, { group: sel.color }) : null;
  const name = (i: number) => table.datasets[i]?.title || `Variable ${i + 1}`;
  const maxSize = Math.max(...pts.map((p) => p.size));
  const fs = TICK_PT * PT;
  const titleH = titleTop(o);
  const xTitle = o.xTitle || name(sel.x);
  const yTitle = o.yTitle || name(sel.y);
  const bottom = bottomFor(H, xTitle);
  const maxR = Math.max(5, Math.min(W, H) / 20);
  const key = bubbleKey(maxSize);
  const keyW = Math.max(textWidth(name(sel.size), TICK_PT), maxR * 2 + 6 + Math.max(0, ...key.map((k) => textWidth(fmtTick(k, k / 4), TICK_PT))), ...(groups ? [textWidth(name(sel.color!), TICK_PT), ...groups.levels.slice(0, 12).map((l) => textWidth(l, TICK_PT) + 12)] : [])) + 12;
  const ys = pts.map((p) => p.y);
  const y0 = niceY(Math.min(...ys), Math.max(...ys), false, 0, Math.min(...ys));
  const left = yAxisWidth(y0, yTitle) + 2;
  const right = W - 6 - keyW;
  // Room for the biggest bubble inside the axes.
  const y = y0.range([bottom - maxR * 0.6, titleH + maxR * 0.6]);
  const xs = pts.map((p) => p.x);
  const x = scaleLinear()
    .domain([o.xMin ?? Math.min(...xs), o.xMax ?? (Math.max(...xs) === Math.min(...xs) ? Math.min(...xs) + 1 : Math.max(...xs))])
    .nice()
    .range([left + maxR * 0.6, right - maxR * 0.6]);
  const color = colorOf(o.palette, 0);
  const colorFor = (r: number) => (groups ? colorOf(o.palette, Math.max(0, groups.of(r))) : color);
  const sorted = [...shown].sort((a, b) => b.size - a.size);
  const keyBottom = titleH + 4 + fs + 8 + key.length * (maxR * 2 + 4);
  return (
    <g>
      {title(o, (left + right) / 2)}
      <YAxis y={y} left={left} top={titleH} bottom={bottom} title={yTitle} right={right} />
      {when && (
        <text x={right - 8} y={bottom - 8} textAnchor="end" fontSize={Math.min(64, (right - left) / 5)} fontWeight={700} fill="#000" fillOpacity={0.08} data-el="time">
          {fmtTick(when.at, 1)}
        </text>
      )}
      <g data-el="series" data-i={0} tabIndex={-1}>
        {sorted.map((p) => (
          <circle key={p.row} cx={x(p.x)} cy={y(p.y)} r={Math.max(1.5, bubbleRadius(p.size, maxSize, maxR))} fill={colorFor(p.row)} fillOpacity={0.55} stroke="#fff" strokeWidth={1.5} data-el="point" data-i={0} data-v={p.y}>
            <title>{`${table.rowTitles?.[p.row] || `Row ${p.row + 1}`}: ${name(sel.x)} ${p.x}, ${name(sel.y)} ${p.y}, ${name(sel.size)} ${p.size}`}</title>
          </circle>
        ))}
      </g>
      {xAxis({ x, left, right, bottom, H, title: xTitle })}
      {groups && groups.levels.length > 0 && (
        <g transform={`translate(${right + 12},${keyBottom + 10})`} {...look('legend')} data-el="legend" tabIndex={-1}>
          <text y={0} dy="0.71em" fontSize={fs} fontWeight={700}>
            {name(sel.color!)}
          </text>
          {groups.levels.slice(0, 12).map((l, k) => (
            <g key={l} transform={`translate(0,${fs + 6 + k * (fs + 4)})`}>
              <circle cx={4} cy={fs / 2} r={3.5} fill={colorOf(o.palette, k)} fillOpacity={0.75} />
              <text x={12} y={fs / 2} dy="0.32em" fontSize={fs}>
                {l}
              </text>
            </g>
          ))}
        </g>
      )}
      {key.length > 0 && (
        <g transform={withMove('legend', `translate(${right + 12},${titleH + 4})`)} {...look('legend')} data-el="legend" tabIndex={-1}>
          <text x={0} y={0} dy="0.71em" fontSize={fs} fontWeight={700}>
            {name(sel.size)}
          </text>
          {key.map((k, j) => {
            const rr = bubbleRadius(k, maxSize, maxR);
            // One key bubble per line, each centred in a slot as tall as the biggest.
            const cy = fs + 8 + maxR + j * (maxR * 2 + 4);
            return (
              <g key={k}>
                <circle cx={maxR} cy={cy} r={rr} fill={color} fillOpacity={0.55} stroke="#fff" strokeWidth={1} />
                <text x={maxR * 2 + 6} y={cy} dy="0.32em" fontSize={fs}>
                  {fmtTick(k, k / 4)}
                </text>
              </g>
            );
          })}
        </g>
      )}
    </g>
  );
}

// ------------------------------------------------------------------ Volcano plot

const VOLCANO_COLORS = { up: '#D23F74', down: '#3B4BA8', none: '#8A8A8A' } as const;
const VOLCANO_SHAPES = { up: 'triangle', down: 'triangle-down', none: 'circle' } as const;

/** Effect (usually log2 fold change) across, −log10 P up, with the notable changes marked by color and shape. */
export function volcanoGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  if (table.datasets.length < 2) return <EmptyNote W={W} H={H} text="A volcano plot needs two variables: the change and its P value" />;
  const v = { fc: 0, p: 1, ...VOLCANO_DEFAULT, ...o.volcano };
  const pts = volcanoPoints(table, v.fc, v.p, v.fcCut, v.pCut);
  if (!pts.length) return <EmptyNote W={W} H={H} text="Enter changes and P values (between 0 and 1) to draw this graph" />;
  const name = (i: number) => table.datasets[i]?.title || `Variable ${i + 1}`;
  const fs = TICK_PT * PT;
  const counts = { up: 0, down: 0, none: 0 };
  for (const p of pts) counts[p.cls]++;
  const legend = [
    { cls: 'up' as const, label: `Up (${counts.up})` },
    { cls: 'down' as const, label: `Down (${counts.down})` },
    { cls: 'none' as const, label: `Not notable (${counts.none})` },
  ];
  const legendW = Math.max(...legend.map((l) => textWidth(l.label, TICK_PT))) + 26;
  const titleH = titleTop(o);
  const xTitle = o.xTitle || name(v.fc);
  const yTitle = o.yTitle || `−log10 ${name(v.p)}`;
  const bottom = bottomFor(H, xTitle);
  const yCut = -Math.log10(v.pCut);
  const ys = pts.map((p) => p.y);
  const y0 = niceY(0, Math.max(yCut, ...ys), true, 0, 0);
  const left = yAxisWidth(y0, yTitle) + 2;
  const right = W - 6 - (o.legend !== false ? legendW : 0);
  const y = y0.range([bottom, titleH]);
  const ext = Math.max(v.fcCut * 1.2, ...pts.map((p) => Math.abs(p.fc)));
  const x = scaleLinear()
    .domain([o.xMin ?? -ext, o.xMax ?? ext])
    .nice()
    .range([left + 4, right]);
  const [d0, d1] = x.domain();
  const r = 2.4;
  // Unremarkable points first, so the notable ones are drawn on top.
  const order = [...pts].sort((a, b) => (a.cls === 'none' ? 0 : 1) - (b.cls === 'none' ? 0 : 1));
  const guide = { stroke: '#6B6B6B', strokeWidth: 0.6, strokeDasharray: '3 2' };
  return (
    <g>
      {title(o, (left + right) / 2)}
      <YAxis y={y} left={left} top={titleH} bottom={bottom} title={yTitle} right={right} />
      <g data-el="ref-line">
        {yCut <= y.domain()[1] && <line x1={left} x2={right} y1={y(yCut)} y2={y(yCut)} {...guide} />}
        {[-v.fcCut, v.fcCut].filter((c) => c > d0 && c < d1 && v.fcCut > 0).map((c) => (
          <line key={c} x1={x(c)} x2={x(c)} y1={titleH} y2={bottom} {...guide} />
        ))}
      </g>
      <g data-el="series" data-i={0} tabIndex={-1}>
        {order.map((p) => (
          <path key={p.row} d={shapePath(VOLCANO_SHAPES[p.cls], p.cls === 'none' ? r * 0.8 : r)} transform={`translate(${x(p.fc).toFixed(2)},${y(p.y).toFixed(2)})`} fill={VOLCANO_COLORS[p.cls]} fillOpacity={p.cls === 'none' ? 0.55 : 0.9} stroke="#fff" strokeWidth={0.5} data-el="point" data-i={0} data-v={p.y}>
            <title>{`Row ${p.row + 1}: ${name(v.fc)} ${p.fc}, P ${formatP(p.p)}`}</title>
          </path>
        ))}
      </g>
      {xAxis({ x, left, right, bottom, H, title: xTitle })}
      {o.legend !== false && (
        <g transform={withMove('legend', `translate(${right + 12},${titleH + 6})`)} {...look('legend')} data-el="legend" tabIndex={-1}>
          {legend.map((l, k) => (
            <g key={l.cls} transform={`translate(0,${k * (fs + 6)})`} data-el="legend-item" data-id={l.cls}>
              <path d={shapePath(VOLCANO_SHAPES[l.cls], r)} transform="translate(5,0)" fill={VOLCANO_COLORS[l.cls]} />
              <text x={14} dy="0.32em" fontSize={fs}>
                {l.label}
              </text>
            </g>
          ))}
        </g>
      )}
    </g>
  );
}
