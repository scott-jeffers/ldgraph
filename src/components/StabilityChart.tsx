/**
 * Shelf-life chart drawn from the stability analysis: each batch's results and fitted line, the
 * one-sided (or two-sided) 95% confidence bound of the mean, the acceptance limits, and the time
 * where the bound first meets a limit (ICH Q1E).
 */
import { scaleLinear } from 'd3-scale';
import type { StabilitySpec } from '../analysis/stability';
import { fmt } from '../stats/format';
import { colorFor, SHAPES } from '../graph/palette';
import { t } from '../i18n';

const W = 760;
const H = 380;
const M = { l: 58, r: 112, t: 16, b: 46 };

function marker(shape: (typeof SHAPES)[number], x: number, y: number, r: number, fill: string) {
  switch (shape) {
    case 'square':
      return <rect x={x - r * 0.88} y={y - r * 0.88} width={r * 1.76} height={r * 1.76} fill={fill} />;
    case 'triangle':
      return <path d={`M${x},${y - r * 1.1}L${x + r},${y + r * 0.75}L${x - r},${y + r * 0.75}Z`} fill={fill} />;
    case 'triangle-down':
      return <path d={`M${x},${y + r * 1.1}L${x + r},${y - r * 0.75}L${x - r},${y - r * 0.75}Z`} fill={fill} />;
    case 'diamond':
      return <path d={`M${x},${y - r * 1.2}L${x + r * 1.1},${y}L${x},${y + r * 1.2}L${x - r * 1.1},${y}Z`} fill={fill} />;
    case 'hexagon': {
      const p = Array.from({ length: 6 }, (_, k) => `${x + r * Math.cos((Math.PI / 3) * k)},${y + r * Math.sin((Math.PI / 3) * k)}`);
      return <path d={`M${p.join('L')}Z`} fill={fill} />;
    }
    default:
      return <circle cx={x} cy={y} r={r} fill={fill} />;
  }
}

export function StabilityChart({ spec }: { spec: StabilitySpec }) {
  const allX = spec.batches.flatMap((b) => b.pts.map((p) => p[0]));
  const xHi = Math.max(...allX, ...spec.bounds.flatMap((b) => b.x));
  const x = scaleLinear().domain([Math.min(0, ...allX), xHi]).range([M.l, W - M.r]).nice();
  const ys = [
    ...spec.batches.flatMap((b) => b.pts.map((p) => p[1])),
    ...(spec.lower != null ? [spec.lower] : []),
    ...(spec.upper != null ? [spec.upper] : []),
  ];
  // Bounds only widen the scale as far as the limits, so a runaway bound cannot flatten the data.
  const lo0 = Math.min(...ys);
  const hi0 = Math.max(...ys);
  const span = hi0 - lo0 || 1;
  const bVals = spec.bounds.flatMap((b) => [...(spec.lower != null ? b.lower : []), ...(spec.upper != null ? b.upper : [])]).filter(Number.isFinite);
  const lo = Math.max(Math.min(lo0, ...bVals), lo0 - span * 0.15);
  const hi = Math.min(Math.max(hi0, ...bVals), hi0 + span * 0.15);
  const y = scaleLinear().domain([lo, hi]).range([H - M.b, M.t]).nice();
  const [x0, x1] = x.domain();
  const [y0, y1] = y.domain();
  const clipY = (v: number) => Math.min(Math.max(v, y0), y1);
  const path = (xs: number[], vs: number[]) => xs.map((xv, i) => `${i ? 'L' : 'M'}${x(xv).toFixed(1)},${y(clipY(vs[i])).toFixed(1)}`).join('');
  const shelfX = spec.beyond ? null : spec.shelfLife;
  const pct = `${fmt(100 * spec.level)}%`;
  const limits = [
    ...(spec.lower != null ? [{ v: spec.lower, name: t('Lower limit') }] : []),
    ...(spec.upper != null ? [{ v: spec.upper, name: t('Upper limit') }] : []),
  ];

  return (
    <div className="stab" data-learn="shelf-life">
      <div className="spc-card">
        <div className="spc-head">
          <h3>{t('Shelf life')}</h3>
          <span className="stab-verdict">
            {spec.beyond ? t('Beyond {t} (inside the limit at every time drawn)', { t: fmt(spec.shelfLife) }) : fmt(spec.shelfLife)}
          </span>
        </div>
        <svg className="stab-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('Shelf-life chart')}>
          <defs>
            <clipPath id="stab-clip">
              <rect x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b} />
            </clipPath>
          </defs>
          {y.ticks(6).map((v) => (
            <g key={`y${v}`}>
              <line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} className="stab-grid" />
              <text x={M.l - 6} y={y(v)} dy="0.32em" textAnchor="end" className="spc-tick">
                {fmt(v)}
              </text>
            </g>
          ))}
          {x.ticks(8).map((v) => (
            <text key={`x${v}`} x={x(v)} y={H - M.b + 16} textAnchor="middle" className="spc-tick">
              {fmt(v)}
            </text>
          ))}
          <line x1={M.l} x2={W - M.r} y1={H - M.b} y2={H - M.b} className="stab-axis" />
          <line x1={M.l} x2={M.l} y1={M.t} y2={H - M.b} className="stab-axis" />
          <text x={(M.l + W - M.r) / 2} y={H - 8} textAnchor="middle" className="stab-title">
            {spec.xTitle}
          </text>
          {limits.map((l) => (
            <g key={l.name}>
              <line x1={M.l} x2={W - M.r} y1={y(l.v)} y2={y(l.v)} className="spc-spec" />
              <text x={W - M.r + 6} y={y(l.v)} dy="0.32em" className="spc-tag spec">
                {l.name} {fmt(l.v)}
              </text>
            </g>
          ))}
          <g clipPath="url(#stab-clip)">
            {spec.bounds.map((b, k) => {
              const c = spec.bounds.length === 1 && spec.batches.length > 1 ? 'var(--text)' : colorFor('stain', k);
              return (
                <g key={b.name}>
                  {spec.lower != null && <path d={path(b.x, b.lower)} className="stab-bound" stroke={c} />}
                  {spec.upper != null && <path d={path(b.x, b.upper)} className="stab-bound" stroke={c} />}
                </g>
              );
            })}
            {spec.batches.map((b, k) => (
              <line
                key={b.name}
                x1={x(x0)}
                x2={x(x1)}
                y1={y(b.line.intercept + b.line.slope * x0)}
                y2={y(b.line.intercept + b.line.slope * x1)}
                className="stab-fit"
                stroke={colorFor('stain', k)}
              />
            ))}
          </g>
          {spec.batches.map((b, k) => (
            <g key={b.name}>
              {b.pts.map(([px, py], i) => (
                <g key={i}>
                  {marker(SHAPES[k % SHAPES.length], x(px), y(py), 4, colorFor('stain', k))}
                  <title>{`${b.name}: ${fmt(px)}, ${fmt(py)}`}</title>
                </g>
              ))}
            </g>
          ))}
          {shelfX != null && shelfX >= x0 && shelfX <= x1 && (
            <g>
              <line x1={x(shelfX)} x2={x(shelfX)} y1={M.t} y2={H - M.b} className="stab-shelf" />
              <text x={x(shelfX) + 5} y={M.t + 4} dy="0.71em" className="stab-shelf-tag">
                {t('Shelf life')} {fmt(shelfX)}
              </text>
            </g>
          )}
        </svg>
        <ul className="stab-legend">
          {spec.batches.map((b, k) => (
            <li key={b.name}>
              <svg width="14" height="14" aria-hidden="true">
                {marker(SHAPES[k % SHAPES.length], 7, 7, 4.2, colorFor('stain', k))}
              </svg>
              {b.name}
            </li>
          ))}
          <li>
            <svg width="22" height="10" aria-hidden="true">
              <line x1="0" x2="22" y1="5" y2="5" className="stab-bound" stroke="var(--text)" />
            </svg>
            {t('{pct} confidence bound of the mean', { pct })}
          </li>
        </ul>
      </div>
      <p className="hint stab-hint">
        {t('The shelf life is the earliest time at which the confidence bound of the mean meets a limit. Batches share a line when the tests for equal slopes and intercepts give P of 0.25 or more.')}
      </p>
    </div>
  );
}
