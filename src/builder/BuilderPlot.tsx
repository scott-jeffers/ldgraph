import { scaleLinear } from "d3-scale";
import { colorFor, shapePath, SHAPES } from "../graph/palette";
import { heatColor } from "../graph/moreGraphs";
import { describe } from "../stats/descriptive";
import { lowess } from "../stats/lowess";
import { lineFit, type Spec, type View, type ViewPoint } from "./model";
import { t } from "../i18n";

const W = 660;
const FONT = "Arimo, Arial, sans-serif";

/** A small deterministic spread for points in a category, so the same data always lands the same way. */
const jitter = (i: number) => ((((i * 2654435761) >>> 0) % 1000) / 1000 - 0.5) * 0.5;

function extent(vs: number[]): [number, number] {
  if (!vs.length) return [0, 1];
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of vs) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  return [lo, hi];
}

const short = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const num = (v: number) => String(+v.toPrecision(4));

/** Mean with the chosen error: SD, SEM or the 95% CI of the mean. */
export function meanAndError(vals: number[], errors: Spec["errors"]): { mean: number; lo: number; hi: number; n: number } {
  const d = describe(vals);
  if (errors === "none" || d.n < 2) return { mean: d.mean, lo: d.mean, hi: d.mean, n: d.n };
  if (errors === "ci95") return { mean: d.mean, lo: d.ciLow, hi: d.ciHigh, n: d.n };
  const e = errors === "sem" ? d.sem : d.sd;
  return { mean: d.mean, lo: d.mean - e, hi: d.mean + e, n: d.n };
}

/**
 * The builder's live preview: every panel of the view drawn small, with shared or own axes,
 * in a wrapped row or a grid when the data is split across and down.
 * Drawn for looking, not for export; "Make this a graph" turns it into real graphs.
 */
export function BuilderPlot({ view, spec, label }: { view: View; spec: Spec; label?: (rec: number) => string }) {
  const n = view.panels.length;
  const grid = view.grid;
  const cols = grid ? grid.cols.length : n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const legendH = view.colorLevels.length || view.shade ? 26 : 0;
  const rowHead = grid ? 18 : 0;
  const colHead = grid && grid.cols[0] !== null ? 18 : 0;
  const pw = (W - rowHead) / cols;
  const ph = Math.max(140, Math.min(340, 420 / rows + (rows === 1 ? 0 : 20)));
  const H = legendH + colHead + rows * ph;
  const color = (c: number) => spec.colors[view.colorLevels[c]] ?? colorFor(spec.palette, c);
  const shape = (c: number) => SHAPES[c % SHAPES.length];
  const fillOf = (pt: ViewPoint) => (pt.shade !== undefined ? heatColor(0.15 + 0.85 * pt.shade) : color(pt.c));
  const sets = Math.max(1, view.colorLevels.length);
  const tip = (pt: ViewPoint) => `${label ? `${label(pt.rec)}: ` : ""}${typeof pt.x === "number" ? `${view.xName} ${num(pt.x)}, ` : pt.x ? `${pt.x}, ` : ""}${view.yName} ${num(pt.y)}`;

  // Shared ranges, worked out once over every panel.
  const allY = view.panels.flatMap((p) => p.points.map((pt) => pt.y));
  const allX = view.kind === "scatter" ? view.panels.flatMap((p) => p.points.map((pt) => pt.x as number)) : [];
  const histDomain = extent(allY);
  const bins = scaleLinear().domain(histDomain).nice(12).ticks(12);
  const binOf = (v: number) => Math.min(bins.length - 2, Math.max(0, bins.findIndex((b, i) => v >= b && v < (bins[i + 1] ?? Infinity))));
  const histMax = (pts: ViewPoint[]) => {
    const counts = new Map<string, number>();
    for (const pt of pts) {
      const k = `${spec.stacked ? 0 : pt.c}:${binOf(pt.y)}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return Math.max(1, ...counts.values());
  };
  const sizeMax = Math.max(1e-9, ...view.panels.flatMap((p) => p.points.map((pt) => pt.size ?? 0)));
  const sharedHistMax = Math.max(1, ...view.panels.map((p) => histMax(p.points)));

  // Category summaries: the Y range bars and error bars need, so shared axes hold them too.
  const stackTop = (pts: ViewPoint[], lv: string) => {
    let s = 0;
    for (let c = 0; c < sets; c++) {
      const v = pts.filter((pt) => pt.x === lv && pt.c === c).map((pt) => pt.y);
      if (v.length) s += Math.max(0, describe(v).mean);
    }
    return s;
  };
  const summaryRange = (pts: ViewPoint[]): number[] => {
    if (view.kind !== "categories" || spec.mark === "box") return [];
    const out: number[] = [];
    for (const lv of view.xLevels) {
      if (spec.mark === "bars" && spec.stacked) out.push(stackTop(pts, lv));
      for (let c = 0; c < sets; c++) {
        const v = pts.filter((pt) => pt.x === lv && pt.c === c).map((pt) => pt.y);
        if (!v.length) continue;
        const m = meanAndError(v, spec.errors);
        if (Number.isFinite(m.lo)) out.push(m.lo, m.hi);
      }
    }
    return out;
  };
  const yRangeOf = (pts: ViewPoint[]) => [...pts.map((pt) => pt.y), ...summaryRange(pts)];
  const sharedYRange = view.panels.flatMap((p) => yRangeOf(p.points));

  return (
    <svg className="gb-plot" viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={t("Preview of the graph")} fontFamily={FONT}>
      <rect width={W} height={H} fill="#fff" />
      {view.colorLevels.length > 0 && (
        <g transform="translate(12,16)" fontSize={11}>
          {view.colorLevels.slice(0, 12).map((lv, c) => (
            <g key={lv} transform={`translate(${c * Math.min(110, (W - 24) / Math.min(12, view.colorLevels.length))},0)`}>
              <path d={shapePath(shape(c), 4)} fill={color(c)} />
              <text x={9} y={4}>
                {short(lv, 14)}
              </text>
            </g>
          ))}
        </g>
      )}
      {view.shade && (
        <g transform="translate(12,8)" fontSize={11}>
          <text x={0} y={12}>
            {view.shade.name}
          </text>
          {Array.from({ length: 24 }, (_, k) => (
            <rect key={k} x={110 + k * 6} y={3} width={6} height={10} fill={heatColor(0.15 + (0.85 * k) / 23)} />
          ))}
          <text x={104} y={12} textAnchor="end" fill="#444">
            {num(view.shade.min)}
          </text>
          <text x={260} y={12} fill="#444">
            {num(view.shade.max)}
          </text>
        </g>
      )}
      {grid && colHead > 0 &&
        grid.cols.map((c, k) => (
          <text key={`ch${k}`} x={rowHead + k * pw + pw / 2 + 18} y={legendH + 13} textAnchor="middle" fontSize={11.5} fontWeight={700}>
            {short(c ?? "", 22)}
          </text>
        ))}
      {grid &&
        grid.rows.map((r, k) => (
          <text key={`rh${k}`} transform={`translate(${13},${legendH + colHead + k * ph + ph / 2}) rotate(-90)`} textAnchor="middle" fontSize={11.5} fontWeight={700}>
            {short(r ?? "", 22)}
          </text>
        ))}
      {view.panels.map((panel, i) => {
        const ox = rowHead + (i % cols) * pw;
        const oy = legendH + colHead + Math.floor(i / cols) * ph;
        const titled = panel.title !== null && !grid;
        const m = { l: 46, r: 10, t: titled ? 22 : 10, b: 34 };
        const iw = pw - m.l - m.r;
        const ih = ph - m.t - m.b;
        let y = scaleLinear().range([ih, 0]);
        let x = scaleLinear().range([0, iw]);
        const body: React.ReactNode[] = [];
        let xTicks: { pos: number; label: string }[] = [];

        if (view.kind === "hist") {
          x = x.domain([bins[0], bins[bins.length - 1]]);
          const top = spec.shared ? sharedHistMax : histMax(panel.points);
          y = y.domain([0, top]).nice();
          const base = bins.slice(0, -1).map(() => 0);
          for (let c = 0; c < sets; c++) {
            const counts = bins.slice(0, -1).map(() => 0);
            panel.points.filter((pt) => pt.c === c).forEach((pt) => counts[binOf(pt.y)]++);
            counts.forEach((k, b) => {
              if (!k) return;
              const y0 = spec.stacked ? base[b] : 0;
              body.push(<rect key={`h${c}-${b}`} x={x(bins[b]) + 0.5} width={Math.max(0.5, x(bins[b + 1]) - x(bins[b]) - 1)} y={y(y0 + k)} height={y(y0) - y(y0 + k)} fill={color(c)} fillOpacity={sets > 1 && !spec.stacked ? 0.45 : 0.75} />);
              if (spec.stacked) base[b] += k;
            });
          }
          xTicks = x.ticks(5).map((v) => ({ pos: x(v), label: String(v) }));
        } else if (view.kind === "scatter") {
          y = y.domain(extent(spec.shared ? allY : panel.points.map((pt) => pt.y))).nice();
          x = x.domain(extent(spec.shared ? allX : panel.points.map((pt) => pt.x as number))).nice();
          for (let c = 0; c < sets; c++) {
            const pts = panel.points.filter((pt) => pt.c === c);
            if (spec.mark === "line" && pts.length > 1) {
              const s = [...pts].sort((a, b) => (a.x as number) - (b.x as number));
              body.push(<path key={`l${c}`} d={`M${s.map((p) => `${x(p.x as number).toFixed(1)},${y(p.y).toFixed(1)}`).join("L")}`} fill="none" stroke={color(c)} strokeWidth={1.2} />);
            }
            pts.forEach((p, k) => {
              const r = p.size !== undefined ? 2 + 14 * Math.sqrt(Math.max(0, p.size) / sizeMax) : spec.pointSize;
              const at = `translate(${x(p.x as number).toFixed(1)},${y(p.y).toFixed(1)})`;
              body.push(
                p.size !== undefined ? (
                  <circle key={`p${c}-${k}`} cx={x(p.x as number)} cy={y(p.y)} r={r} fill={fillOf(p)} fillOpacity={0.35} stroke={fillOf(p)} strokeWidth={0.8}>
                    <title>{tip(p)}</title>
                  </circle>
                ) : (
                  <path key={`p${c}-${k}`} transform={at} d={shapePath(shape(c), r)} fill={fillOf(p)} fillOpacity={0.85}>
                    <title>{tip(p)}</title>
                  </path>
                ),
              );
            });
            const xy = pts.map((p) => ({ x: p.x as number, y: p.y }));
            if (spec.trend === "linear") {
              const f = lineFit(xy);
              if (f) {
                const [a, b] = x.domain();
                const lo = Math.min(...xy.map((p) => p.x));
                const hi = Math.max(...xy.map((p) => p.x));
                const x0 = Math.max(a, lo);
                const x1 = Math.min(b, hi);
                body.push(<line key={`f${c}`} x1={x(x0)} x2={x(x1)} y1={y(f.intercept + f.slope * x0)} y2={y(f.intercept + f.slope * x1)} stroke={color(c)} strokeWidth={2} />);
              }
            } else if (spec.trend === "smooth" && xy.length > 2) {
              const s = lowess(
                xy.map((p) => p.x),
                xy.map((p) => p.y),
              );
              body.push(<path key={`s${c}`} d={`M${s.x.map((v, k) => `${x(v).toFixed(1)},${y(s.y[k]).toFixed(1)}`).join("L")}`} fill="none" stroke={color(c)} strokeWidth={2} />);
            }
          }
          xTicks = x.ticks(5).map((v) => ({ pos: x(v), label: String(v) }));
        } else {
          // Categories along X, dodged by color (or stacked bars).
          y = y.domain(extent(spec.shared ? sharedYRange : yRangeOf(panel.points))).nice();
          if (spec.mark === "bars") y = y.domain([Math.min(0, y.domain()[0]), y.domain()[1]]).nice();
          const xs = view.xLevels;
          const band = iw / Math.max(1, xs.length);
          const stack = spec.mark === "bars" && spec.stacked;
          const slot = stack ? band * 0.8 : (band * 0.8) / sets;
          xs.forEach((lv, xi) => {
            let base = 0;
            for (let c = 0; c < sets; c++) {
              const pts = panel.points.filter((pt) => pt.x === lv && pt.c === c);
              const vals = pts.map((pt) => pt.y);
              if (!vals.length) continue;
              const cx = xi * band + band * 0.1 + slot * ((stack ? 0 : c) + 0.5);
              const d = describe(vals);
              const me = meanAndError(vals, spec.errors);
              const errBar = (key: string) =>
                spec.errors !== "none" && me.n > 1 && Number.isFinite(me.lo) ? (
                  <g key={key} stroke="#222" strokeWidth={1}>
                    <line x1={cx} x2={cx} y1={y(me.lo)} y2={y(me.hi)} />
                    <line x1={cx - 3} x2={cx + 3} y1={y(me.lo)} y2={y(me.lo)} />
                    <line x1={cx - 3} x2={cx + 3} y1={y(me.hi)} y2={y(me.hi)} />
                  </g>
                ) : null;
              const dots = (key: string, size: number) =>
                pts.forEach((pt, k) =>
                  body.push(
                    <path key={`${key}${k}`} transform={`translate(${(cx + jitter(k) * slot).toFixed(1)},${y(pt.y).toFixed(1)})`} d={shapePath(shape(c), size)} fill={fillOf(pt)} fillOpacity={0.7}>
                      <title>{tip(pt)}</title>
                    </path>,
                  ),
                );
              if (spec.mark === "box") {
                const bw = Math.min(28, slot * 0.7);
                body.push(
                  <g key={`b${xi}-${c}`} stroke={color(c)} strokeWidth={1.1}>
                    <line x1={cx} x2={cx} y1={y(d.min)} y2={y(d.q1)} />
                    <line x1={cx} x2={cx} y1={y(d.q3)} y2={y(d.max)} />
                    <rect x={cx - bw / 2} width={bw} y={y(d.q3)} height={Math.max(0.5, y(d.q1) - y(d.q3))} fill={color(c)} fillOpacity={0.15} />
                    <line x1={cx - bw / 2} x2={cx + bw / 2} y1={y(d.median)} y2={y(d.median)} strokeWidth={2} />
                  </g>,
                );
                if (spec.points) dots(`bp${xi}-${c}-`, spec.pointSize * 0.7);
              } else if (spec.mark === "bars") {
                const bw = stack ? Math.min(40, slot * 0.7) : Math.min(34, slot * 0.8);
                const top = stack ? base + Math.max(0, me.mean) : me.mean;
                const bottom = stack ? base : 0;
                body.push(<rect key={`r${xi}-${c}`} x={cx - bw / 2} width={bw} y={y(Math.max(bottom, top))} height={Math.abs(y(top) - y(bottom))} fill={color(c)} fillOpacity={0.75} />);
                if (stack) base = top;
                else {
                  if (spec.points) dots(`rp${xi}-${c}-`, spec.pointSize * 0.7);
                  body.push(errBar(`re${xi}-${c}`));
                }
              } else if (spec.mark === "line") {
                if (spec.points) dots(`lp${xi}-${c}-`, spec.pointSize * 0.7);
                body.push(errBar(`le${xi}-${c}`));
              } else {
                dots(`d${xi}-${c}-`, spec.pointSize * 0.85);
                body.push(<line key={`m${xi}-${c}`} x1={cx - slot * 0.32} x2={cx + slot * 0.32} y1={y(d.mean)} y2={y(d.mean)} stroke="#222" strokeWidth={1.6} />);
                body.push(errBar(`pe${xi}-${c}`));
              }
            }
          });
          // Means joined across categories for the Line mark.
          if (spec.mark === "line")
            for (let c = 0; c < sets; c++) {
              const pts = xs
                .map((lv, xi) => {
                  const vals = panel.points.filter((pt) => pt.x === lv && pt.c === c).map((pt) => pt.y);
                  return vals.length ? [xi * band + band * 0.1 + slot * (c + 0.5), y(describe(vals).mean)] : null;
                })
                .filter((p): p is number[] => !!p);
              if (pts.length > 1) body.push(<path key={`ml${c}`} d={`M${pts.map((p) => p.join(",")).join("L")}`} fill="none" stroke={color(c)} strokeWidth={1.6} />);
              pts.forEach((p, k) => body.push(<path key={`mk${c}-${k}`} transform={`translate(${p[0]},${p[1]})`} d={shapePath(shape(c), spec.pointSize)} fill={color(c)} />));
            }
          const every = Math.ceil(xs.length / Math.max(1, Math.floor(iw / 44)));
          xTicks = xs.map((lv, xi) => ({ pos: xi * band + band / 2, label: xi % every ? "" : short(lv, 10) }));
        }

        let caption: string | null = null;
        if (spec.caption && panel.points.length) {
          const d = describe(panel.points.map((pt) => pt.y));
          caption = `N ${d.n}  ·  ${t("Mean")} ${num(d.mean)}  ·  ${t("Median")} ${num(d.median)}`;
        }

        return (
          <g key={i} transform={`translate(${ox + m.l},${oy + m.t})`} fontSize={10}>
            {titled && (
              <text x={iw / 2} y={-8} textAnchor="middle" fontSize={11.5} fontWeight={700}>
                {short(panel.title ?? "", 30)}
              </text>
            )}
            {y.ticks(4).map((v) => (
              <g key={`y${v}`}>
                <line x1={0} x2={iw} y1={y(v)} y2={y(v)} stroke="#eceaf3" />
                <text x={-6} y={y(v) + 3.5} textAnchor="end" fill="#444">
                  {v}
                </text>
              </g>
            ))}
            <g>{body}</g>
            {caption && (
              <text x={iw - 4} y={10} textAnchor="end" fontSize={9.5} fill="#333" className="gb-caption">
                {caption}
              </text>
            )}
            <line x1={0} x2={0} y1={0} y2={ih} stroke="#222" />
            <line x1={0} x2={iw} y1={ih} y2={ih} stroke="#222" />
            {xTicks.map((tk, k) => (
              <text key={k} x={tk.pos} y={ih + 14} textAnchor="middle" fill="#444">
                {tk.label}
              </text>
            ))}
            {i % cols === 0 && (
              <text transform={`translate(${-36},${ih / 2}) rotate(-90)`} textAnchor="middle" fontSize={11}>
                {short(view.yName, 40)}
              </text>
            )}
            {Math.floor(i / cols) === rows - 1 && (
              <text x={iw / 2} y={ih + 29} textAnchor="middle" fontSize={11}>
                {view.xName}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
