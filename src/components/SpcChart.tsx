/**
 * Shewhart control chart drawn from the analysis output: the statistic over time with its center
 * line and 3-sigma limits, points that break a run rule marked, and the dispersion chart below.
 */
import { useState } from 'react';
import type { SpcSpec } from '../analysis/spc';
import type { ChartPanel } from '../stats/spc';
import { RULE_TEXT } from '../stats/spc';
import { fmt } from '../stats/format';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { newTable } from '../model/factory';
import { t, tn } from '../i18n';
import { translateLabel, useResultsTranslator } from '../i18n/results';

const W = 760;
const L = 52;
const R = 96;

function Panel({ p, h, unit, specs, tr }: { p: ChartPanel; h: number; unit: string; specs?: { lsl?: number; usl?: number }; tr: (s: string) => string }) {
  const T = 12;
  const B = 22;
  const ys = p.y.filter((v): v is number => v != null && Number.isFinite(v));
  const lines = [p.center, p.ucl, ...(p.lcl != null ? [p.lcl] : [])];
  const specVals = [specs?.lsl, specs?.usl].filter((v): v is number => v != null);
  let lo = Math.min(...ys, ...lines);
  let hi = Math.max(...ys, ...lines);
  // Spec limits only widen the scale when they are near the data.
  for (const s of specVals) if (s > lo - (hi - lo) && s < hi + (hi - lo)) [lo, hi] = [Math.min(lo, s), Math.max(hi, s)];
  const pad = (hi - lo) * 0.08 || 1;
  lo -= pad;
  hi += pad;
  const n = p.y.length;
  const X = (i: number) => L + (n <= 1 ? 0 : (i / (n - 1)) * (W - L - R));
  const Y = (v: number) => T + ((hi - v) / (hi - lo)) * (h - T - B);
  const flagged = new Map(p.flags.map((f) => [f.i, f.rules]));
  const d = p.y
    .map((v, i) => (v == null ? null : `${X(i).toFixed(1)},${Y(v).toFixed(1)}`))
    .reduce<string>((acc, pt, i, all) => (pt == null ? acc : acc + (i === 0 || all[i - 1] == null ? 'M' : 'L') + pt), '');
  const step = Math.max(1, Math.ceil(n / 12 / 5) * 5);
  const ticks = Array.from({ length: n }, (_, i) => i).filter((i) => i === 0 || (i + 1) % step === 0);
  const tag = (v: number, text: string, cls: string) => (
    <text x={W - R + 6} y={Y(v)} dy="0.32em" className={`spc-tag ${cls}`}>
      {text} {fmt(v)}
    </text>
  );
  return (
    <svg className="spc-panel" viewBox={`0 0 ${W} ${h}`} role="img" aria-label={t('{stat} chart', { stat: tr(p.stat) })}>
      <text x={8} y={T + 2} dy="0.71em" className="spc-stat">
        {tr(p.stat)}
      </text>
      {specVals.map((s, k) =>
        s >= lo && s <= hi ? (
          <g key={`s${k}`}>
            <line x1={L} x2={W - R} y1={Y(s)} y2={Y(s)} className="spc-spec" />
            {tag(s, s === specs?.lsl ? 'LSL' : 'USL', 'spec')}
          </g>
        ) : null,
      )}
      <line x1={L} x2={W - R} y1={Y(p.ucl)} y2={Y(p.ucl)} className="spc-limit" />
      {p.lcl != null && <line x1={L} x2={W - R} y1={Y(p.lcl)} y2={Y(p.lcl)} className="spc-limit" />}
      <line x1={L} x2={W - R} y1={Y(p.center)} y2={Y(p.center)} className="spc-center" />
      {tag(p.ucl, 'UCL', 'lim')}
      {p.lcl != null && tag(p.lcl, 'LCL', 'lim')}
      {tag(p.center, t('CL'), 'cl')}
      <path d={d} className="spc-line" />
      {p.y.map((v, i) =>
        v == null ? null : (
          <circle key={i} cx={X(i)} cy={Y(v)} r={flagged.has(i) ? 4.6 : 2.8} className={flagged.has(i) ? 'spc-pt bad' : 'spc-pt'}>
            <title>
              {`${unit} ${i + 1}: ${fmt(v)}`}
              {flagged.has(i) ? `\n${flagged.get(i)!.map((r) => tr(RULE_TEXT[r])).join('\n')}` : ''}
            </title>
          </circle>
        ),
      )}
      {ticks.map((i) => (
        <text key={i} x={X(i)} y={h - 6} textAnchor="middle" className="spc-tick">
          {i + 1}
        </text>
      ))}
    </svg>
  );
}

export function SpcChart({ spec }: { spec: SpcSpec }) {
  const [at, setAt] = useState(0);
  const rt = useResultsTranslator();
  const tr = (s: string) => (rt ? translateLabel(s, rt) : s);
  const c = spec.charts[Math.min(at, spec.charts.length - 1)];
  const unit = c.chart.kind === 'imr' ? t('Point') : t('Subgroup');

  const makeGraph = () => {
    const p = c.chart.location;
    const n = p.y.length;
    const tb = newTable('xy', t('Control chart of {name}', { name: c.name }), { datasets: 4, rows: n });
    tb.xTitle = unit;
    const titles = [tr(p.stat), t('Center line'), 'UCL', 'LCL'];
    titles.forEach((ti, j) => (tb.datasets[j].title = ti));
    for (let i = 0; i < n; i++) {
      tb.x[i] = i + 1;
      tb.datasets[0].values[i][0] = p.y[i];
      tb.datasets[1].values[i][0] = p.center;
      tb.datasets[2].values[i][0] = p.ucl;
      tb.datasets[3].values[i][0] = p.lcl;
    }
    const st = useStore.getState();
    st.addTable('xy', tb.name, tb);
    const g = useStore.getState().project.graphs.find((x) => x.tableId === tb.id);
    if (g) {
      st.updateGraph(g.id, { style: 'points-line' });
      st.select({ kind: 'graph', id: g.id });
    }
    useUI.getState().toast(t('Made a table of the chart and a graph you can format and put in a layout.'));
  };

  const flags = c.chart.location.flags.length + c.chart.dispersion.flags.length;
  return (
    <div className="spc" data-learn="control-chart">
      {spec.charts.length > 1 && (
        <div className="spc-pick" role="tablist" aria-label={t('Data set')}>
          {spec.charts.map((x, i) => (
            <button key={i} role="tab" aria-selected={i === at} className={i === at ? 'on' : ''} onClick={() => setAt(i)}>
              {x.name}
            </button>
          ))}
        </div>
      )}
      <div className="spc-card">
        <div className="spc-head">
          <h3>{c.name}</h3>
          <span className={flags ? 'spc-verdict bad' : 'spc-verdict ok'}>
            {flags ? tn(flags, '{n} out-of-control signal', '{n} out-of-control signals') : t('In control')}
          </span>
        </div>
        <Panel p={c.chart.location} h={230} unit={unit} specs={{ lsl: c.lsl, usl: c.usl }} tr={tr} />
        <Panel p={c.chart.dispersion} h={140} unit={unit} tr={tr} />
        <p className="spc-axis">{c.chart.kind === 'imr' ? t('Point, in the order measured') : t('Subgroup of {n}, in the order measured', { n: c.chart.n })}</p>
      </div>
      <div className="spc-actions">
        <button className="btn" onClick={makeGraph}>
          {t('Make a graph of this chart')}
        </button>
        <p className="hint">{t('Large marked points break a run rule; hover over one to see which. Limits are 3 sigma from the center line, from the within-subgroup SD.')}</p>
      </div>
    </div>
  );
}
