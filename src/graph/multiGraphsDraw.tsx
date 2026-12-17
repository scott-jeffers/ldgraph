/**
 * Drawings for graphs that look at many variables of a Multiple variables table at once:
 * scatterplot matrix, parallel coordinates, cell plot, ternary plot, 3D scatter and contour plot.
 * Each keeps the frame of the other graphs: title on top, legend on the right, axis titles in bold.
 */
import { scaleLinear } from 'd3-scale';
import type { DataTable, Graph, MultiPick } from '../model/types';
import { usedRows } from '../model/factory';
import { mv, withMove } from './moved';
import { shapePath } from './palette';
import { rich } from './richText';
import { look, AXIS, EmptyNote, LABEL_PT, PT, TICK, TICK_PT, TITLE_PT, YAxis, colorOf, fmtTick, niceY, shapeOf, textWidth, titleBand, yAxisWidth } from './GraphSVG';
import { heatColor } from './moreGraphs';
import { categoryVars, cell, clusterLayout, completeRows, dendrogramPath, contourGrid, isoBands, numberVars, pickedVars, project3d, rangeOf, rowGroups, ternaryPoints, ternaryXY, varName } from './multiGraphs';

type Linear = ReturnType<typeof scaleLinear<number, number>>;
const FS = () => TICK_PT * PT;

function title(o: Graph['options'], x: number) {
  if (!o.title) return null;
  return (
    <text x={x} y={TITLE_PT * PT} textAnchor="middle" fontSize={TITLE_PT * PT} {...look('title')} data-el="title" tabIndex={-1} transform={mv('title')}>
      {rich(o.title, TITLE_PT * PT)}
    </text>
  );
}
const titleTop = (o: Graph['options']) => (o.title ? titleBand() : 6);

/** The group legend on the right: one marker and label per group. Returns its width and drawing. */
function groupLegend(o: Graph['options'], groups: { levels: string[] } | null, name: string, x: number, top: number) {
  if (!groups || !groups.levels.length) return { w: 0, el: null };
  const fs = FS();
  const shown = groups.levels.slice(0, 16);
  const w = Math.max(textWidth(name, TICK_PT), ...shown.map((l) => textWidth(l, TICK_PT) + 14)) + 10;
  return {
    w,
    el: (xx: number) => (
      <g transform={withMove('legend', `translate(${xx},${top + 2})`)} {...look('legend')} data-el="legend" tabIndex={-1}>
        <text y={0} dy="0.71em" fontSize={fs} fontWeight={700}>
          {name}
        </text>
        {shown.map((l, k) => (
          <g key={l} transform={`translate(0,${fs + 6 + k * (fs + 4)})`} data-legend-i={k}>
            <path transform={`translate(4,${fs / 2})`} d={shapePath(shapeOf(k), 3.2)} fill={colorOf(o.palette, k)} />
            <text x={12} y={fs / 2} dy="0.32em" fontSize={fs}>
              {l}
            </text>
          </g>
        ))}
      </g>
    ),
    x,
  };
}

/** Cuts a label to fit a width, with an ellipsis. */
function fitText(text: string, width: number, pt: number) {
  if (textWidth(text, pt) <= width) return text;
  let n = text.length;
  while (n > 1 && textWidth(`${text.slice(0, n)}…`, pt) > width) n--;
  return `${text.slice(0, n)}…`;
}

/** Keeps ticks only as close as their labels allow: all of them, else the first and last, else just the first. */
function fewTicks(ticks: number[], span: number, each: number) {
  if (ticks.length * each <= span) return ticks;
  if (ticks.length > 1 && 2 * each <= span) return [ticks[0], ticks[ticks.length - 1]];
  return ticks.slice(0, 1);
}

/** A bottom number axis. */
function bottomAxis(x: Linear, left: number, right: number, bottom: number, label: string, H: number) {
  const ticks = x.ticks(Math.max(4, Math.min(7, Math.floor((right - left) / 48))));
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  return (
    <>
      <g data-el="axis-x" tabIndex={-1} {...look('ticks')}>
        <line x1={left} x2={right} y1={bottom} y2={bottom} stroke="#000" strokeWidth={AXIS} strokeLinecap="square" />
        {ticks.map((t) => (
          <g key={t} transform={`translate(${x(t)},${bottom})`}>
            <line y2={TICK} stroke="#000" strokeWidth={AXIS} />
            <text y={TICK + 3} dy="0.71em" textAnchor="middle" fontSize={FS()}>
              {fmtTick(t, step)}
            </text>
          </g>
        ))}
      </g>
      {label && (
        <text x={(left + right) / 2} y={H - 4} textAnchor="middle" fontSize={LABEL_PT * PT} {...look('xTitle')} data-el="axis-x" tabIndex={-1} transform={mv('xTitle')}>
          {rich(label, LABEL_PT * PT)}
        </text>
      )}
    </>
  );
}

const groupName = (t: DataTable, pick: MultiPick | undefined) => (pick?.group !== undefined && pick?.group !== null ? varName(t, pick.group) : '');

// ------------------------------------------------------------------ Scatterplot matrix

/** Every picked variable against every other, names and a small histogram on the diagonal. */
export function splomGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const vars = pickedVars(table, o.multi, 8);
  if (vars.length < 2) return <EmptyNote W={W} H={H} text="A scatterplot matrix needs two or more number variables" />;
  const groups = rowGroups(table, o.multi);
  const titleH = titleTop(o);
  const leg = groupLegend(o, groups, groupName(table, o.multi), 0, titleH);
  const fs = FS();
  const left = fs * 3.2 + 6;
  const bottomPad = fs + TICK + 8;
  const right = W - 6 - (leg.w ? leg.w + 10 : 0);
  const size = Math.max(10, Math.min((right - left) / vars.length, (H - titleH - bottomPad - 4) / vars.length));
  const k = vars.length;
  const scales = vars.map((c) => {
    const [lo, hi] = rangeOf(table, c);
    return scaleLinear().domain([lo, hi]).nice(4);
  });
  const rows = usedRows(table);
  const r = Math.max(0.9, Math.min(2.4, size / 40));
  const gap = 3;
  const cells: React.ReactNode[] = [];
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++) {
      const x0 = left + j * size;
      const y0 = titleH + i * size;
      const inner = size - gap;
      const xs = scales[j].copy().range([x0 + 2, x0 + inner - 2]);
      const ys = scales[i].copy().range([y0 + inner - 2, y0 + 2]);
      const body: React.ReactNode[] = [];
      if (i === j) {
        // Diagonal: the variable's name over a histogram of its values.
        const vals: number[] = [];
        for (let rr = 0; rr < rows; rr++) {
          const v = cell(table, vars[i], rr);
          if (v !== null) vals.push(v);
        }
        const [lo, hi] = scales[i].domain();
        const nb = 10;
        const counts = new Array(nb).fill(0);
        for (const v of vals) counts[Math.min(nb - 1, Math.max(0, Math.floor(((v - lo) / (hi - lo || 1)) * nb)))]++;
        const top = Math.max(1, ...counts);
        const bw = (inner - 4) / nb;
        counts.forEach((c, b) =>
          body.push(<rect key={b} x={x0 + 2 + b * bw + 0.3} width={Math.max(0.3, bw - 0.6)} y={y0 + inner - 2 - (c / top) * inner * 0.55} height={(c / top) * inner * 0.55} fill={colorOf(o.palette, 0)} fillOpacity={0.28} />),
        );
        body.push(
          <text key="n" x={x0 + inner / 2} y={y0 + inner * 0.28} textAnchor="middle" fontSize={Math.min(LABEL_PT * PT, inner / 7)} fontWeight={700}>
            {fitText(varName(table, vars[i]), inner - 6, Math.min(LABEL_PT, inner / 7 / PT))}
            <title>{varName(table, vars[i])}</title>
          </text>,
        );
      } else {
        for (let rr = 0; rr < rows; rr++) {
          const vx = cell(table, vars[j], rr);
          const vy = cell(table, vars[i], rr);
          if (vx === null || vy === null) continue;
          const g = groups ? groups.of(rr) : 0;
          if (g < 0) continue;
          body.push(<path key={rr} transform={`translate(${xs(vx).toFixed(1)},${ys(vy).toFixed(1)})`} d={shapePath(shapeOf(g), r)} fill={colorOf(o.palette, g)} fillOpacity={0.75} data-el="point" data-i={g} />);
        }
      }
      cells.push(
        <g key={`${i}-${j}`} data-el="series" data-i={0}>
          <rect x={x0} y={y0} width={inner} height={inner} fill="none" stroke="#000" strokeWidth={AXIS} />
          {body}
        </g>,
      );
    }
  // Ticks on the outer edges: left column and bottom row.
  const ticks: React.ReactNode[] = [];
  for (let i = 0; i < k; i++) {
    const inner = size - gap;
    const ys = scales[i].copy().range([titleH + i * size + inner - 2, titleH + i * size + 2]);
    const yt = fewTicks(ys.ticks(3), inner, fs * 1.3);
    const ystep = yt.length > 1 ? yt[1] - yt[0] : 1;
    yt.forEach((t) =>
      ticks.push(
        <g key={`yt${i}-${t}`} transform={`translate(${left},${ys(t)})`}>
          <line x2={-TICK * 0.7} stroke="#000" strokeWidth={AXIS} />
          <text x={-TICK - 2} dy="0.32em" textAnchor="end" fontSize={fs * 0.85}>
            {fmtTick(t, ystep)}
          </text>
        </g>,
      ),
    );
    const xs = scales[i].copy().range([left + i * size + 2, left + i * size + inner - 2]);
    const xt = fewTicks(xs.ticks(3), inner, Math.max(...xs.ticks(3).map((t) => textWidth(fmtTick(t, 1), TICK_PT * 0.85))) + 6);
    const xstep = xt.length > 1 ? xt[1] - xt[0] : 1;
    const by = titleH + k * size - gap;
    xt.forEach((t) =>
      ticks.push(
        <g key={`xt${i}-${t}`} transform={`translate(${xs(t)},${by})`}>
          <line y2={TICK * 0.7} stroke="#000" strokeWidth={AXIS} />
          <text y={TICK + 2} dy="0.71em" textAnchor="middle" fontSize={fs * 0.85}>
            {fmtTick(t, xstep)}
          </text>
        </g>,
      ),
    );
  }
  return (
    <g>
      {title(o, (left + right) / 2)}
      {cells}
      {ticks}
      {leg.el?.(left + k * size + 8)}
    </g>
  );
}

// ------------------------------------------------------------------ Parallel coordinates

/** One vertical axis per variable, each running from its own smallest to largest value; each row is a line across them. */
export function parallelGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const vars = pickedVars(table, o.multi, 12);
  if (vars.length < 2) return <EmptyNote W={W} H={H} text="Parallel coordinates need two or more number variables" />;
  const groups = rowGroups(table, o.multi);
  const titleH = titleTop(o);
  const fs = FS();
  const leg = groupLegend(o, groups, groupName(table, o.multi), 0, titleH);
  const left = 18;
  const right = W - 18 - (leg.w ? leg.w + 10 : 0);
  const top = titleH + fs + 6;
  const step0 = (right - left) / Math.max(1, vars.length - 1);
  // Names that do not fit side by side take two staggered lines.
  const stagger = vars.some((c) => textWidth(varName(table, c), LABEL_PT * 0.9) > step0 * 0.95);
  const nameH = LABEL_PT * PT * 0.9 + 4;
  const bottom = H - fs - 10 - nameH * (stagger ? 2 : 1);
  const step = step0;
  const scales = vars.map((c) => scaleLinear().domain(rangeOf(table, c)).range([bottom, top]));
  const rows = completeRows(table, vars);
  const lines = rows.map((r) => {
    const g = groups ? groups.of(r) : 0;
    if (g < 0) return null;
    const d = vars.map((c, k) => `${k ? 'L' : 'M'}${(left + k * step).toFixed(1)},${scales[k](cell(table, c, r)!).toFixed(1)}`).join('');
    return <path key={r} d={d} fill="none" stroke={colorOf(o.palette, g)} strokeOpacity={rows.length > 200 ? 0.25 : 0.55} strokeWidth={0.9} data-el="point" data-i={g} />;
  });
  return (
    <g>
      {title(o, (left + right) / 2)}
      <g data-el="series" data-i={0}>
        {lines}
      </g>
      {vars.map((c, k) => {
        const x = left + k * step;
        const [lo, hi] = scales[k].domain();
        const name = varName(table, c);
        const end = k === 0 || k === vars.length - 1;
        // Labels on the same line sit one (or, staggered, two) steps apart; end labels grow one way only.
        const room = (stagger ? 2 : 1) * step * 0.95;
        const label = fitText(name, end ? room / 2 : room, LABEL_PT * 0.9 * 1.1);
        return (
          <g key={c} data-el="axis-x" tabIndex={-1}>
            <line x1={x} x2={x} y1={top} y2={bottom} stroke="#000" strokeWidth={AXIS} />
            <text x={x} y={top - 4} textAnchor={k === 0 ? 'start' : k === vars.length - 1 ? 'end' : 'middle'} fontSize={fs * 0.9} fill="#333">
              {fmtTick(hi, (hi - lo) / 4)}
            </text>
            <text x={x} y={bottom + fs + 2} textAnchor={k === 0 ? 'start' : k === vars.length - 1 ? 'end' : 'middle'} fontSize={fs * 0.9} fill="#333">
              {fmtTick(lo, (hi - lo) / 4)}
            </text>
            <text x={x} y={bottom + fs + 4 + nameH * (stagger && k % 2 ? 2 : 1)} textAnchor={k === 0 ? 'start' : k === vars.length - 1 ? 'end' : 'middle'} fontSize={LABEL_PT * PT * 0.9} fontWeight={700}>
              {label}
              <title>{name}</title>
            </text>
          </g>
        );
      })}
      {leg.el?.(right + 18)}
    </g>
  );
}

// ------------------------------------------------------------------ Cell plot

/** Every row as a strip of cells, one per variable, each shaded within its own variable from smallest (light) to largest (dark). */
export function cellPlotGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const vars = pickedVars(table, o.multi, 30);
  if (!vars.length) return <EmptyNote W={W} H={H} text="A cell plot needs at least one number variable" />;
  const groups = rowGroups(table, o.multi);
  const rows = usedRows(table);
  if (!rows) return <EmptyNote W={W} H={H} text="Enter values to draw cells" />;
  const titleH = titleTop(o);
  const fs = FS();
  const lay = o.multi?.cluster ? clusterLayout(table, vars) : null;
  const order = lay ? lay.rowOrder : Array.from({ length: rows }, (_, r) => r);
  const cols = lay ? lay.colOrder : vars;
  const showRowNames = rows <= 40;
  const rowName = (r: number) => table.rowTitles?.[r] || `${r + 1}`;
  const rowW = showRowNames ? Math.min(W * 0.25, Math.max(...Array.from({ length: rows }, (_, r) => textWidth(rowName(r), TICK_PT))) + 6) : 0;
  const groupW = groups ? 10 : 0;
  const treeW = lay?.rowTree ? Math.min(70, W * 0.14) : 0;
  const treeH = lay?.colTree ? Math.min(44, H * 0.12) : 0;
  const keyW = 46;
  const left = 4 + treeW + rowW + groupW;
  const right = W - keyW - 6;
  const headH = fs * 2 + 6;
  const top = titleH + treeH + headH;
  const bottom = H - 4;
  const cw = (right - left) / vars.length;
  const ch = (bottom - top) / rows;
  const cw2 = cw;
  const ranges = cols.map((c) => rangeOf(table, c));
  const out: React.ReactNode[] = [];
  for (let q = 0; q < rows; q++) {
    const r = order[q];
    const y = top + q * ch;
    if (groups) {
      const g = groups.of(r);
      out.push(<rect key={`g${r}`} x={left - groupW} y={y} width={groupW - 2} height={Math.max(0.3, ch - (ch > 4 ? 0.5 : 0))} fill={g < 0 ? '#eee' : colorOf(o.palette, g)} />);
    }
    if (showRowNames)
      out.push(
        <text key={`n${r}`} x={left - groupW - 4} y={y + ch / 2} dy="0.32em" textAnchor="end" fontSize={Math.min(fs, ch * 0.8)}>
          {rowName(r)}
        </text>,
      );
    cols.forEach((c, k) => {
      const v = cell(table, c, r);
      const [lo, hi] = ranges[k];
      const t = v === null ? null : (v - lo) / (hi - lo || 1);
      out.push(
        <rect key={`${r}-${k}`} x={left + k * cw} y={y} width={Math.max(0.3, cw - (cw > 4 ? 0.5 : 0))} height={Math.max(0.3, ch - (ch > 4 ? 0.5 : 0))} fill={t === null ? '#fff' : heatColor(t)} stroke={t === null ? '#ddd' : 'none'} strokeWidth={0.4} data-el="point" data-i={k} data-v={v ?? undefined}>
          <title>{`${rowName(r)}, ${varName(table, c)}: ${v ?? '—'}`}</title>
        </rect>,
      );
    });
  }
  const key = Array.from({ length: 7 }, (_, i) => i / 6);
  return (
    <g>
      {title(o, (left + right) / 2)}
      {lay?.rowTree && (
        <path
          d={dendrogramPath(lay.rowTree.merges, lay.rowTree.leaves, (i) => top + i * ch + ch / 2, left - groupW - rowW - 3, 4, false)}
          fill="none"
          stroke="#000"
          strokeWidth={AXIS * 0.8}
          data-el="dendrogram"
        />
      )}
      {lay?.colTree && (
        <path
          d={dendrogramPath(lay.colTree.merges, lay.colTree.leaves, (i) => left + i * cw2 + cw2 / 2, titleH + treeH, titleH + 2, true)}
          fill="none"
          stroke="#000"
          strokeWidth={AXIS * 0.8}
          data-el="dendrogram"
        />
      )}
      {cols.map((c, k) => {
        const name = varName(table, c);
        const maxChars = Math.max(2, Math.floor(cw / (fs * 0.55)));
        return (
          <text key={c} x={left + k * cw + cw / 2} y={titleH + treeH + headH - 6} textAnchor="middle" fontSize={fs} {...look('xTitle')} data-el="axis-x" tabIndex={-1}>
            {name.length > maxChars ? `${name.slice(0, maxChars - 1)}…` : name}
          </text>
        );
      })}
      <g data-el="series" data-i={0}>
        {out}
      </g>
      <g transform={withMove('legend', `translate(${right + 10},${top})`)} {...look('legend')} data-el="legend" tabIndex={-1}>
        <text y={-6} fontSize={fs * 0.9}>
          high
        </text>
        {key.map((k, i) => (
          <rect key={i} x={0} y={i * 12} width={14} height={12} fill={heatColor(1 - k)} />
        ))}
        <text y={7 * 12 + fs + 2} fontSize={fs * 0.9}>
          low
        </text>
      </g>
    </g>
  );
}

// ------------------------------------------------------------------ Ternary plot

/** Three parts of a whole, each row a point inside a triangle whose corners are 100% of one part. */
export function ternaryGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const nums = numberVars(table);
  const m = o.multi ?? {};
  const [a, b, c] = [m.x ?? nums[0], m.y ?? nums[1], m.z ?? nums[2]];
  if ([a, b, c].some((v) => v === undefined) || new Set([a, b, c]).size < 3) return <EmptyNote W={W} H={H} text="A ternary plot needs three number variables that are parts of a whole" />;
  const pts = ternaryPoints(table, a, b, c);
  if (!pts.length) return <EmptyNote W={W} H={H} text="Enter three parts (zero or more) for each row" />;
  const groups = rowGroups(table, o.multi);
  const titleH = titleTop(o);
  const fs = FS();
  const leg = groupLegend(o, groups, groupName(table, o.multi), 0, titleH);
  const availW = W - 12 - (leg.w ? leg.w + 14 : 0) - fs * 4;
  const availH = H - titleH - fs * 2 - 16 - fs * 2 - LABEL_PT * PT - 3;
  const side = Math.max(40, Math.min(availW, availH / (Math.sqrt(3) / 2)));
  const ox = 6 + fs * 2 + (availW - side) / 2;
  const oy = titleH + fs * 2 + 6 + side * (Math.sqrt(3) / 2);
  const at = (p: [number, number, number]) => {
    const [x, y] = ternaryXY(p, side);
    return [ox + x, oy - y];
  };
  const grid: React.ReactNode[] = [];
  for (let k = 1; k < 5; k++) {
    const f = k / 5;
    // Lines of equal A, B and C at 20% steps.
    const lines: [[number, number, number], [number, number, number]][] = [
      [[f, 1 - f, 0], [f, 0, 1 - f]],
      [[1 - f, f, 0], [0, f, 1 - f]],
      [[1 - f, 0, f], [0, 1 - f, f]],
    ];
    lines.forEach(([p, q], li) => {
      const [x1, y1] = at(p);
      const [x2, y2] = at(q);
      grid.push(<line key={`${k}-${li}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#d9d9e3" strokeWidth={0.6} />);
    });
    // Labels along each side.
    const [ax, ay] = at([f, 0, 1 - f]);
    grid.push(<text key={`la${k}`} x={ax + 4} y={ay} dy="0.32em" fontSize={fs * 0.85} fill="#555">{`${k * 20}%`}</text>);
    const [bx, by] = at([0, f, 1 - f]);
    grid.push(<text key={`lb${k}`} x={bx} y={by + fs + 2} textAnchor="middle" fontSize={fs * 0.85} fill="#555">{`${k * 20}%`}</text>);
    const [cx, cy] = at([1 - f, 0, f]);
    grid.push(<text key={`lc${k}`} x={cx - 4} y={cy} dy="0.32em" textAnchor="end" fontSize={fs * 0.85} fill="#555">{`${k * 20}%`}</text>);
  }
  const [tA, tB, tC] = [at([1, 0, 0]), at([0, 1, 0]), at([0, 0, 1])];
  return (
    <g>
      {title(o, ox + side / 2)}
      {grid}
      <path d={`M${tA[0]},${tA[1]}L${tB[0]},${tB[1]}L${tC[0]},${tC[1]}Z`} fill="none" stroke="#000" strokeWidth={AXIS} data-el="axis-x" tabIndex={-1} />
      <text x={tA[0]} y={tA[1] - 6} textAnchor="middle" fontSize={LABEL_PT * PT} fontWeight={700}>
        {varName(table, a)}
      </text>
      <text x={Math.max(2, tB[0] - fs * 2)} y={tB[1] + fs * 2 + 6} textAnchor="start" fontSize={LABEL_PT * PT} fontWeight={700}>
        {varName(table, b)}
      </text>
      <text x={tC[0] + fs * 2} y={tC[1] + fs * 2 + 6 + (textWidth(varName(table, b), LABEL_PT) + textWidth(varName(table, c), LABEL_PT) + 10 > side + fs * 4 ? LABEL_PT * PT + 3 : 0)} textAnchor="end" fontSize={LABEL_PT * PT} fontWeight={700}>
        {varName(table, c)}
      </text>
      <g data-el="series" data-i={0}>
        {pts.map(({ row, p }) => {
          const g = groups ? groups.of(row) : 0;
          if (g < 0) return null;
          const [x, y] = at(p);
          return (
            <path key={row} transform={`translate(${x.toFixed(1)},${y.toFixed(1)})`} d={shapePath(shapeOf(g), 3)} fill={colorOf(o.palette, g)} fillOpacity={0.85} data-el="point" data-i={g}>
              <title>{`Row ${row + 1}: ${p.map((v) => `${(v * 100).toFixed(1)}%`).join(', ')}`}</title>
            </path>
          );
        })}
      </g>
      {leg.el?.(W - leg.w - 4)}
    </g>
  );
}

// ------------------------------------------------------------------ 3D scatter

const CUBE: [number, number, number][][] = [
  [[-1, -1, -1], [1, -1, -1]], [[-1, 1, -1], [1, 1, -1]], [[-1, -1, 1], [1, -1, 1]], [[-1, 1, 1], [1, 1, 1]],
  [[-1, -1, -1], [-1, 1, -1]], [[1, -1, -1], [1, 1, -1]], [[-1, -1, 1], [-1, 1, 1]], [[1, -1, 1], [1, 1, 1]],
  [[-1, -1, -1], [-1, -1, 1]], [[1, -1, -1], [1, -1, 1]], [[-1, 1, -1], [-1, 1, 1]], [[1, 1, -1], [1, 1, 1]],
];

/** Three variables in a box seen from an angle; nearer points are drawn larger and on top. */
export function scatter3dGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const nums = numberVars(table);
  const m = o.multi ?? {};
  const [xi, yi, zi] = [m.x ?? nums[0], m.y ?? nums[1], m.z ?? nums[2]];
  if ([xi, yi, zi].some((v) => v === undefined)) return <EmptyNote W={W} H={H} text="A 3D scatter needs three number variables" />;
  const rows = completeRows(table, [xi, yi, zi]);
  if (!rows.length) return <EmptyNote W={W} H={H} text="Enter X, Y and Z values to draw points" />;
  const groups = rowGroups(table, o.multi);
  const yaw = m.yaw ?? 35;
  const pitch = m.pitch ?? 20;
  const titleH = titleTop(o);
  const fs = FS();
  const leg = groupLegend(o, groups, groupName(table, o.multi), 0, titleH);
  const right = W - 6 - (leg.w ? leg.w + 10 : 0);
  const cx = (6 + right) / 2;
  const cy = (titleH + H) / 2;
  const scale = Math.min(right - 6, H - titleH - fs * 2) / 4;
  const rx = rangeOf(table, xi);
  const ry = rangeOf(table, yi);
  const rz = rangeOf(table, zi);
  const norm = (v: number, [lo, hi]: [number, number]) => ((v - lo) / (hi - lo || 1)) * 2 - 1;
  const P = (p: [number, number, number]) => {
    const q = project3d(p[0], p[1], p[2], yaw, pitch);
    return { x: cx + q.sx * scale, y: cy - q.sy * scale, d: q.depth };
  };
  const pts = rows
    .map((r) => {
      const q = P([norm(cell(table, xi, r)!, rx), norm(cell(table, yi, r)!, ry), norm(cell(table, zi, r)!, rz)]);
      return { r, ...q, g: groups ? groups.of(r) : 0 };
    })
    .filter((p) => p.g >= 0)
    .sort((a, b) => b.d - a.d);
  const placed: { x: number; y: number; w: number }[] = [];
  const lineH = LABEL_PT * PT + 3;
  const axisEnd = (p: [number, number, number], label: string, lo: number, hi: number) => {
    const q = P(p);
    const range = ` (${fmtTick(lo, (hi - lo) / 4)}–${fmtTick(hi, (hi - lo) / 4)})`;
    const w = textWidth(label, LABEL_PT) + textWidth(range, TICK_PT * 0.85);
    const xx = Math.max(4 + w / 2, Math.min(right - w / 2, q.x));
    let yy = Math.max(titleH + fs, Math.min(H - fs, q.y));
    // Move a name off any name already placed, up if there is room above, else down.
    for (let tries = 0; tries < 4; tries++) {
      const hit = placed.find((b) => Math.abs(b.y - yy) < lineH && Math.abs(b.x - xx) < (b.w + w) / 2 + 4);
      if (!hit) break;
      yy = hit.y - lineH >= titleH + fs ? hit.y - lineH : hit.y + lineH;
    }
    placed.push({ x: xx, y: yy, w });
    return (
      <text x={xx} y={yy} dy="0.32em" textAnchor="middle" fontSize={LABEL_PT * PT} fontWeight={700} paintOrder="stroke" stroke="#fff" strokeWidth={3} strokeLinejoin="round">
        {label}
        <tspan fontWeight={400} fontSize={fs * 0.85}>{range}</tspan>
      </text>
    );
  };
  return (
    <g>
      {title(o, cx)}
      <g data-el="axis-x" tabIndex={-1} {...look('ticks')}>
        {CUBE.map(([a, b], k) => {
          const p = P(a);
          const q = P(b);
          return <line key={k} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={k < 4 && a[2] === -1 ? '#888' : '#c9c8d6'} strokeWidth={k === 0 || k === 4 || k === 8 ? AXIS * 1.4 : 0.6} />;
        })}
      </g>
      <g data-el="series" data-i={0}>
        {pts.map((p) => (
          <circle key={p.r} cx={p.x} cy={p.y} r={2.2 + 1.2 * (1 - (p.d + 1.8) / 3.6)} fill={colorOf(o.palette, p.g)} fillOpacity={0.55 + 0.35 * (1 - (p.d + 1.8) / 3.6)} stroke="#fff" strokeWidth={0.5} data-el="point" data-i={p.g}>
            <title>{`Row ${p.r + 1}: ${cell(table, xi, p.r)}, ${cell(table, yi, p.r)}, ${cell(table, zi, p.r)}`}</title>
          </circle>
        ))}
      </g>
      <g data-el="axis-y" tabIndex={-1} {...look('ticks')}>
        {axisEnd([1.35, -1, -1], varName(table, xi), rx[0], rx[1])}
        {axisEnd([-1, 1.35, -1], varName(table, yi), ry[0], ry[1])}
        {axisEnd([-1, -1, 1.25], varName(table, zi), rz[0], rz[1])}
      </g>
      {leg.el?.(right + 10)}
    </g>
  );
}

// ------------------------------------------------------------------ Contour plot

/** Z shaded over X and Y in bands, light (low) to dark (high), with the measured points on top. */
export function contourGraph(table: DataTable, graph: Graph, W: number, H: number) {
  const o = graph.options;
  const nums = numberVars(table);
  const m = o.multi ?? {};
  const [xi, yi, zi] = [m.x ?? nums[0], m.y ?? nums[1], m.z ?? nums[2]];
  if ([xi, yi, zi].some((v) => v === undefined)) return <EmptyNote W={W} H={H} text="A contour plot needs three number variables: X, Y and Z" />;
  const grid = contourGrid(table, xi, yi, zi);
  if (!grid) return <EmptyNote W={W} H={H} text="Enter at least three rows with different X and Y values" />;
  const titleH = titleTop(o);
  const fs = FS();
  const zs = grid.z.flat();
  const zlo = Math.min(...zs);
  const zhi = Math.max(...zs);
  const bands = Math.max(3, Math.min(14, m.bands ?? 8));
  const levels = Array.from({ length: bands }, (_, k) => zlo + ((zhi - zlo) * k) / bands);
  const keyW = Math.max(textWidth(varName(table, zi), TICK_PT), textWidth(fmtTick(zhi, (zhi - zlo) / bands), TICK_PT) + 20) + 12;
  const xTitle = o.xTitle || varName(table, xi);
  const yTitle = o.yTitle || varName(table, yi);
  const bottom = H - (fs + 10) - (xTitle ? LABEL_PT * PT + 8 : 0) - 2;
  const y0 = niceY(grid.ys[0], grid.ys[grid.ys.length - 1], false);
  const left = yAxisWidth(y0, yTitle) + 2;
  const right = W - 6 - keyW;
  const x = scaleLinear().domain([grid.xs[0], grid.xs[grid.xs.length - 1]]).range([left, right]);
  const y = scaleLinear().domain([grid.ys[0], grid.ys[grid.ys.length - 1]]).range([bottom, titleH]);
  // Grid units (column, row) to the page.
  const gx = (c: number) => x(grid.xs[0] + ((grid.xs[grid.xs.length - 1] - grid.xs[0]) * c) / (grid.xs.length - 1));
  const gy = (r: number) => y(grid.ys[0] + ((grid.ys[grid.ys.length - 1] - grid.ys[0]) * r) / (grid.ys.length - 1));
  const rows = completeRows(table, [xi, yi, zi]);
  return (
    <g>
      {title(o, (left + right) / 2)}
      <g data-el="series" data-i={0}>
        {levels.map((lv, k) => {
          const rings = k === 0 ? [[[0, 0], [grid.xs.length - 1, 0], [grid.xs.length - 1, grid.ys.length - 1], [0, grid.ys.length - 1]] as [number, number][]] : isoBands(grid.z, lv);
          const d = rings.map((ring) => `M${ring.map(([c, r]) => `${gx(c).toFixed(1)},${gy(r).toFixed(1)}`).join('L')}Z`).join('');
          return <path key={k} d={d} fill={heatColor(k / (bands - 1))} fillRule="evenodd" stroke={heatColor(k / (bands - 1))} strokeWidth={0.3} />;
        })}
        {m.points !== false && rows.map((r) => (
          <circle key={r} cx={x(cell(table, xi, r)!)} cy={y(cell(table, yi, r)!)} r={1.3} fill="#fff" stroke="#000" strokeWidth={0.5} data-el="point" data-i={0}>
            <title>{`Row ${r + 1}: ${varName(table, zi)} ${cell(table, zi, r)}`}</title>
          </circle>
        ))}
      </g>
      <rect x={left} y={titleH} width={right - left} height={bottom - titleH} fill="none" stroke="#000" strokeWidth={AXIS} />
      <YAxis y={y} left={left} top={titleH} bottom={bottom} title={yTitle} right={right} />
      {bottomAxis(x, left, right, bottom, xTitle, H)}
      <g transform={withMove('legend', `translate(${right + 10},${titleH + 2})`)} {...look('legend')} data-el="legend" tabIndex={-1}>
        <text y={0} dy="0.71em" fontSize={fs} fontWeight={700}>
          {varName(table, zi)}
        </text>
        {levels
          .map((lv, k) => ({ lv, k }))
          .reverse()
          .map(({ lv, k }, i) => (
            <g key={k} transform={`translate(0,${fs + 6 + i * (fs + 3)})`}>
              <rect width={12} height={fs} fill={heatColor(k / (bands - 1))} />
              <text x={16} y={fs / 2} dy="0.32em" fontSize={fs * 0.9} fill="#000">
                {`${fmtTick(lv, (zhi - zlo) / bands)}+`}
              </text>
            </g>
          ))}
      </g>
      {grid.gridded ? null : (
        <text x={right + 10} y={titleH + 2 + fs + 6 + bands * (fs + 3) + fs} fontSize={fs * 0.8} fill="#666">
          <tspan x={right + 10}>Filled between</tspan>
          <tspan x={right + 10} dy="1.2em">points by inverse</tspan>
          <tspan x={right + 10} dy="1.2em">distance weighting</tspan>
        </text>
      )}
    </g>
  );
}

// ------------------------------------------------------------------ Maps

/** Each place shaded by its value, light for low and dark for high, with places that have no value left white. */
export function mapGraph(table: DataTable, graph: Graph, W: number, H: number, geo: typeof import('./mapGeo')) {
  const o = graph.options;
  const m = o.multi ?? {};
  const cats = categoryVars(table);
  const nums = numberVars(table);
  const ri = m.region ?? cats[0];
  const vi = m.value ?? nums[0];
  if (ri === undefined || !table.datasets[ri]?.levels) return <EmptyNote W={W} H={H} text="A map needs a column of place names (states or countries)" />;
  if (vi === undefined) return <EmptyNote W={W} H={H} text="A map needs a number column to shade each place by" />;
  const levels = table.datasets[ri].levels!;
  // Mean value for each place name (rows can repeat a place, as in yearly data).
  const sums = new Map<string, { s: number; n: number; name: string }>();
  for (let r = 0; r < usedRows(table); r++) {
    const code = cell(table, ri, r);
    const v = cell(table, vi, r);
    if (code === null || v === null) continue;
    const name = levels[code - 1];
    if (!name) continue;
    const k = geo.fold(name);
    const cur = sums.get(k) ?? { s: 0, n: 0, name };
    cur.s += v;
    cur.n++;
    sums.set(k, cur);
  }
  const names = [...sums.values()].map((x) => x.name);
  const kind = m.map ?? geo.guessMap(names);
  const titleH = titleTop(o);
  const fs = FS();
  const keyW = 64;
  const vals = [...sums.values()].map((x) => x.s / x.n);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const places = geo.mapPlaces(kind, [
    [6, titleH + 4],
    [W - keyW - 10, H - fs - 10],
  ]);
  const matched = new Set<string>();
  const shapes = places.map((p, i) => {
    const k = p.keys.find((key) => sums.has(key));
    const rec = k ? sums.get(k)! : null;
    if (k) matched.add(k);
    const v = rec ? rec.s / rec.n : null;
    const t = v === null ? null : (v - lo) / (hi - lo || 1);
    return (
      <path key={p.name + i} d={p.d} fill={t === null ? '#fff' : heatColor(t)} stroke="#777" strokeWidth={0.4} strokeLinejoin="round" data-el="point" data-i={i} data-v={v ?? undefined}>
        <title>{v === null ? p.name : `${p.name}: ${fmtTick(v, Math.abs(hi - lo) / 100 || 1)}`}</title>
      </path>
    );
  });
  const missing = [...sums.keys()].filter((k) => !matched.has(k)).map((k) => sums.get(k)!.name);
  const key = Array.from({ length: 7 }, (_, i) => i / 6);
  const step = Math.abs(hi - lo) / 6 || 1;
  return (
    <g>
      {title(o, (W - keyW) / 2)}
      <g data-el="series" data-i={0}>
        {shapes}
      </g>
      <g transform={withMove('legend', `translate(${W - keyW},${titleH + 14})`)} {...look('legend')} data-el="legend" tabIndex={-1}>
        <text y={-6} fontSize={fs} fontWeight={700}>
          {varName(table, vi)}
        </text>
        {key.map((k, i) => (
          <g key={i}>
            <rect x={0} y={i * 12} width={14} height={12} fill={heatColor(1 - k)} />
            {(i === 0 || i === 6 || i === 3) && (
              <text x={18} y={i * 12 + 6} dy="0.32em" fontSize={fs * 0.9}>
                {fmtTick(hi - k * (hi - lo), step)}
              </text>
            )}
          </g>
        ))}
      </g>
      {missing.length > 0 && (
        <text x={6} y={H - 4} fontSize={fs * 0.9} fill="#666" data-el="note">
          {`Not on this map: ${missing.slice(0, 6).join(', ')}${missing.length > 6 ? ` and ${missing.length - 6} more` : ''}`}
        </text>
      )}
    </g>
  );
}
