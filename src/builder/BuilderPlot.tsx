import { scaleLinear } from "d3-scale";
import { colorFor, shapePath, SHAPES } from "../graph/palette";
import { describe } from "../stats/descriptive";
import { lineFit, type Spec, type View, type ViewPoint } from "./model";
import { t } from "../i18n";

const W = 660;
const FONT = "Arimo, Arial, sans-serif";

/** A small deterministic spread for points in a category, so the same data always lands the same way. */
const jitter = (i: number) => ((((i * 2654435761) >>> 0) % 1000) / 1000 - 0.5) * 0.5;

function extent(vs: number[]): [number, number] {
  if (!vs.length) return [0, 1];
  let lo = Math.min(...vs);
  let hi = Math.max(...vs);
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  return [lo, hi];
}

/**
 * The builder's live preview: every panel of the view drawn small, with shared or own axes.
 * Drawn for looking, not for export; "Make this a graph" turns it into real graphs.
 */
export function BuilderPlot({ view, spec }: { view: View; spec: Spec }) {
  const n = view.panels.length;
  const cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const rows = Math.ceil(n / cols);
  const legendH = view.colorLevels.length ? 26 : 0;
  const pw = W / cols;
  const ph = Math.max(150, Math.min(340, 420 / rows + (rows === 1 ? 0 : 20)));
  const H = legendH + rows * ph;
  const color = (c: number) => colorFor(spec.palette, c);
  const shape = (c: number) => SHAPES[c % SHAPES.length];

  // Shared ranges, worked out once over every panel.
  const allY = view.panels.flatMap((p) => p.points.map((pt) => pt.y));
  const allX = view.kind === "scatter" ? view.panels.flatMap((p) => p.points.map((pt) => pt.x as number)) : [];
  const histDomain = extent(allY);
  const bins = scaleLinear().domain(histDomain).nice(12).ticks(12);
  const binOf = (v: number) => Math.min(bins.length - 2, Math.max(0, bins.findIndex((b, i) => v >= b && v < (bins[i + 1] ?? Infinity))));
  const histMax = (pts: ViewPoint[]) => {
    const counts = new Map<string, number>();
    for (const pt of pts) {
      const k = `${pt.c}:${binOf(pt.y)}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return Math.max(1, ...counts.values());
  };
  const sizeMax = Math.max(1e-9, ...view.panels.flatMap((p) => p.points.map((pt) => pt.size ?? 0)));
  const sharedHistMax = Math.max(1, ...view.panels.map((p) => histMax(p.points)));

  return (
    <svg className="gb-plot" viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={t("Preview of the graph")} fontFamily={FONT}>
      <rect width={W} height={H} fill="#fff" />
      {view.colorLevels.length > 0 && (
        <g transform="translate(12,16)" fontSize={11}>
          {view.colorLevels.slice(0, 12).map((lv, c) => (
            <g key={lv} transform={`translate(${c * Math.min(110, (W - 24) / Math.min(12, view.colorLevels.length))},0)`}>
              <path d={shapePath(shape(c), 4)} fill={color(c)} />
              <text x={9} y={4}>
                {lv.length > 14 ? `${lv.slice(0, 13)}…` : lv}
              </text>
            </g>
          ))}
        </g>
      )}
      {view.panels.map((panel, i) => {
        const ox = (i % cols) * pw;
        const oy = legendH + Math.floor(i / cols) * ph;
        const m = { l: 46, r: 10, t: panel.title !== null ? 22 : 10, b: 34 };
        const iw = pw - m.l - m.r;
        const ih = ph - m.t - m.b;
        const ownY = panel.points.map((pt) => pt.y);
        let y = scaleLinear().range([ih, 0]);
        let x = scaleLinear().range([0, iw]);
        const body: React.ReactNode[] = [];
        let xTicks: { pos: number; label: string }[] = [];

        if (view.kind === "hist") {
          x = x.domain([bins[0], bins[bins.length - 1]]);
          const top = spec.shared ? sharedHistMax : histMax(panel.points);
          y = y.domain([0, top]).nice();
          const sets = Math.max(1, view.colorLevels.length);
          for (let c = 0; c < sets; c++) {
            const counts = bins.slice(0, -1).map(() => 0);
            panel.points.filter((pt) => pt.c === c).forEach((pt) => counts[binOf(pt.y)]++);
            counts.forEach((k, b) => {
              if (!k) return;
              body.push(<rect key={`h${c}-${b}`} x={x(bins[b]) + 0.5} width={Math.max(0.5, x(bins[b + 1]) - x(bins[b]) - 1)} y={y(k)} height={ih - y(k)} fill={color(c)} fillOpacity={sets > 1 ? 0.45 : 0.75} />);
            });
          }
          xTicks = x.ticks(5).map((v) => ({ pos: x(v), label: String(v) }));
        } else if (view.kind === "scatter") {
          y = y.domain(extent(spec.shared ? allY : ownY)).nice();
          x = x.domain(extent(spec.shared ? allX : panel.points.map((pt) => pt.x as number))).nice();
          const sets = Math.max(1, view.colorLevels.length);
          for (let c = 0; c < sets; c++) {
            const pts = panel.points.filter((pt) => pt.c === c).map((pt) => ({ x: pt.x as number, y: pt.y, size: pt.size }));
            if (spec.mark === "line" && pts.length > 1) {
              const s = [...pts].sort((a, b) => a.x - b.x);
              body.push(<path key={`l${c}`} d={`M${s.map((p) => `${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join("L")}`} fill="none" stroke={color(c)} strokeWidth={1.2} />);
            }
            pts.forEach((p, k) => {
              const r = p.size !== undefined ? 2 + 14 * Math.sqrt(Math.max(0, p.size) / sizeMax) : spec.pointSize;
              body.push(
                p.size !== undefined ? (
                  <circle key={`p${c}-${k}`} cx={x(p.x)} cy={y(p.y)} r={r} fill={color(c)} fillOpacity={0.35} stroke={color(c)} strokeWidth={0.8} />
                ) : (
                  <path key={`p${c}-${k}`} transform={`translate(${x(p.x).toFixed(1)},${y(p.y).toFixed(1)})`} d={shapePath(shape(c), r)} fill={color(c)} fillOpacity={0.85} />
                ),
              );
            });
            if (spec.smoother === "linear") {
              const f = lineFit(pts);
              if (f) {
                const [a, b] = x.domain();
                const lo = Math.min(...pts.map((p) => p.x));
                const hi = Math.max(...pts.map((p) => p.x));
                const x0 = Math.max(a, lo);
                const x1 = Math.min(b, hi);
                body.push(<line key={`f${c}`} x1={x(x0)} x2={x(x1)} y1={y(f.intercept + f.slope * x0)} y2={y(f.intercept + f.slope * x1)} stroke={color(c)} strokeWidth={2} />);
              }
            }
          }
          xTicks = x.ticks(5).map((v) => ({ pos: x(v), label: String(v) }));
        } else {
          // Categories along X, dodged by color.
          y = y.domain(extent(spec.shared ? allY : ownY)).nice();
          if (spec.mark === "bars") y = y.domain([Math.min(0, y.domain()[0]), y.domain()[1]]).nice();
          const xs = view.xLevels;
          const band = iw / Math.max(1, xs.length);
          const sets = Math.max(1, view.colorLevels.length);
          const slot = (band * 0.8) / sets;
          xs.forEach((lv, xi) => {
            for (let c = 0; c < sets; c++) {
              const vals = panel.points.filter((pt) => pt.x === lv && pt.c === c).map((pt) => pt.y);
              if (!vals.length) continue;
              const cx = xi * band + band * 0.1 + slot * (c + 0.5);
              const d = describe(vals);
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
              } else if (spec.mark === "bars") {
                const bw = Math.min(34, slot * 0.8);
                body.push(
                  <g key={`r${xi}-${c}`}>
                    <rect x={cx - bw / 2} width={bw} y={y(Math.max(0, d.mean))} height={Math.abs(y(d.mean) - y(0))} fill={color(c)} fillOpacity={0.75} />
                    {d.n > 1 && <line x1={cx} x2={cx} y1={y(d.mean - d.sd)} y2={y(d.mean + d.sd)} stroke="#222" strokeWidth={1} />}
                  </g>,
                );
              } else {
                vals.forEach((v, k) =>
                  body.push(<path key={`d${xi}-${c}-${k}`} transform={`translate(${(cx + jitter(k) * slot).toFixed(1)},${y(v).toFixed(1)})`} d={shapePath(shape(c), spec.pointSize * 0.85)} fill={color(c)} fillOpacity={0.75} />),
                );
                body.push(<line key={`m${xi}-${c}`} x1={cx - slot * 0.32} x2={cx + slot * 0.32} y1={y(d.mean)} y2={y(d.mean)} stroke="#222" strokeWidth={1.6} />);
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
              if (pts.length > 1) body.push(<path key={`ml${c}`} d={`M${pts.map((p) => p.join(",")).join("L")}`} fill="none" stroke={color(c)} strokeWidth={1.4} />);
            }
          const every = Math.ceil(xs.length / Math.max(1, Math.floor(iw / 44)));
          xTicks = xs.map((lv, xi) => ({ pos: xi * band + band / 2, label: xi % every ? "" : lv.length > 10 ? `${lv.slice(0, 9)}…` : lv }));
        }

        return (
          <g key={i} transform={`translate(${ox + m.l},${oy + m.t})`} fontSize={10}>
            {panel.title !== null && (
              <text x={iw / 2} y={-8} textAnchor="middle" fontSize={11.5} fontWeight={700}>
                {panel.title}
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
            <line x1={0} x2={0} y1={0} y2={ih} stroke="#222" />
            <line x1={0} x2={iw} y1={ih} y2={ih} stroke="#222" />
            {xTicks.map((tk, k) => (
              <text key={k} x={tk.pos} y={ih + 14} textAnchor="middle" fill="#444">
                {tk.label}
              </text>
            ))}
            {(i % cols === 0) && (
              <text transform={`translate(${-36},${ih / 2}) rotate(-90)`} textAnchor="middle" fontSize={11}>
                {view.yName}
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
