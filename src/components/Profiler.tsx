/**
 * Prediction profiler for a designed experiment: one panel per response and factor showing the
 * predicted response as that factor moves (others held), with its 95% confidence band. Drag in a
 * panel or type a setting; set goals for desirability and find the best settings.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Analysis } from '../model/types';
import type { ProfilerSpec } from '../analysis/doe';
import { maximizeInBox, overallDesirability, desirability, termValue, type GoalSpec } from '../stats/doe';
import { qt } from '../stats/distributions';
import { fmt } from '../stats/format';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { newTable } from '../model/factory';
import { t } from '../i18n';

const PW = 168;
const PH = 112;
const PAD = { l: 6, r: 6, t: 8, b: 8 };

type Resp = ProfilerSpec['responses'][number];

function predictor(r: Resp) {
  const tc = qt(0.975, r.dfe);
  return (x: number[]) => {
    const row = [1, ...r.terms.map((tm) => termValue(tm, x))];
    const y = row.reduce((s, v, j) => s + v * r.coef[j], 0);
    const v = row.reduce((s, a, u) => s + a * row.reduce((w, b, q) => w + b * r.xtxInv[u][q], 0), 0) * r.mse;
    return { y, half: tc * Math.sqrt(Math.max(0, v)) };
  };
}

export function Profiler({ analysis, spec }: { analysis: Analysis; spec: ProfilerSpec }) {
  const k = spec.factors.length;
  const preds = useMemo(() => spec.responses.map(predictor), [spec]);
  const init = analysis.options.doeAt?.length === k ? analysis.options.doeAt : spec.factors.map((f) => (f.lo + f.hi) / 2);
  const [at, setAt] = useState<number[]>(init);
  const [goals, setGoals] = useState<Record<string, GoalSpec>>(() => {
    const saved = analysis.options.doeGoals ?? {};
    return Object.fromEntries(spec.responses.map((r) => [r.id, saved[r.id] ?? { goal: 'none', low: r.min, high: r.max }]));
  });
  // Save settings and goals with the analysis a moment after they stop changing.
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const o = analysis.options;
      const same = JSON.stringify(o.doeAt) === JSON.stringify(at) && JSON.stringify(o.doeGoals ?? {}) === JSON.stringify(goals);
      if (!same) useStore.getState().updateAnalysis(analysis.id, { options: { ...o, doeAt: at, doeGoals: goals } });
    }, 500);
    return () => window.clearTimeout(timer.current);
  }, [at, goals, analysis.id, analysis.options]);

  const gList = spec.responses.map((r) => goals[r.id]);
  const anyGoal = gList.some((g) => g && g.goal !== 'none');
  const D = (x: number[]) => overallDesirability(preds.map((p) => p(x).y), gList);
  const lo = spec.factors.map((f) => f.lo);
  const hi = spec.factors.map((f) => f.hi);
  const actual = (j: number, c: number) => spec.factors[j].mid + c * spec.factors[j].half;
  const coded = (j: number, v: number) => (v - spec.factors[j].mid) / spec.factors[j].half;

  // Curves across each factor's range, the others held at their current settings.
  const STEPS = 40;
  const sweep = (f: (x: number[]) => { y: number; half: number }, j: number) =>
    Array.from({ length: STEPS + 1 }, (_, i) => {
      const x = at.slice();
      x[j] = lo[j] + ((hi[j] - lo[j]) * i) / STEPS;
      return { c: x[j], ...f(x) };
    });

  const rows = spec.responses.map((r, ri) => {
    const curves = spec.factors.map((_, j) => sweep(preds[ri], j));
    const all = curves.flat();
    const ymin = Math.min(...all.map((p) => p.y - p.half), r.min);
    const ymax = Math.max(...all.map((p) => p.y + p.half), r.max);
    return { r, curves, ymin, ymax, now: preds[ri](at) };
  });
  const dRow = anyGoal
    ? spec.factors.map((_, j) =>
        Array.from({ length: STEPS + 1 }, (_, i) => {
          const x = at.slice();
          x[j] = lo[j] + ((hi[j] - lo[j]) * i) / STEPS;
          return { c: x[j], y: D(x), half: 0 };
        }),
      )
    : null;

  const setFactor = (j: number, c: number) => setAt((a) => a.map((v, q) => (q === j ? Math.min(hi[j], Math.max(lo[j], c)) : v)));

  const findBest = () => {
    if (!anyGoal) return;
    const best = maximizeInBox(D, k, lo, hi);
    setAt(best.x);
    useUI.getState().toast(t('Best settings found: desirability {d}.', { d: fmt(best.value) }));
  };

  const contourTable = () => {
    if (k < 2) return;
    const ri = Math.max(0, gList.findIndex((g) => g && g.goal !== 'none'));
    const r = spec.responses[ri];
    const N = 21;
    const tb = newTable('multi', t('Contour of {name}', { name: r.name }), { datasets: 3, rows: N * N });
    tb.datasets[0].title = spec.factors[0].name;
    tb.datasets[1].title = spec.factors[1].name;
    tb.datasets[2].title = r.name;
    for (let i = 0; i < N; i++)
      for (let q = 0; q < N; q++) {
        const x = at.slice();
        x[0] = lo[0] + ((hi[0] - lo[0]) * i) / (N - 1);
        x[1] = lo[1] + ((hi[1] - lo[1]) * q) / (N - 1);
        const row = i * N + q;
        tb.datasets[0].values[row][0] = +actual(0, x[0]).toPrecision(6);
        tb.datasets[1].values[row][0] = +actual(1, x[1]).toPrecision(6);
        tb.datasets[2].values[row][0] = +preds[ri](x).y.toPrecision(6);
      }
    const st = useStore.getState();
    st.addTable('multi', tb.name, tb);
    const g = useStore.getState().project.graphs.find((x) => x.tableId === tb.id);
    if (g) {
      st.updateGraph(g.id, { style: 'contour' as never, multi: { x: 0, y: 1, z: 2, points: false } });
      st.select({ kind: 'graph', id: g.id });
    }
    useUI.getState().toast(t('Made a table of predictions over the first two factors, with a contour plot.'));
  };

  const panel = ({ pts, ymin, ymax, j, d }: { pts: { c: number; y: number; half: number }[]; ymin: number; ymax: number; j: number; d?: boolean }) => {
    const X = (c: number) => PAD.l + ((c - lo[j]) / (hi[j] - lo[j] || 1)) * (PW - PAD.l - PAD.r);
    const Y = (y: number) => PH - PAD.b - ((y - ymin) / (ymax - ymin || 1)) * (PH - PAD.t - PAD.b);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.c).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
    const band = d
      ? ''
      : pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.c).toFixed(1)},${Y(p.y + p.half).toFixed(1)}`).join('') +
        pts
          .slice()
          .reverse()
          .map((p) => `L${X(p.c).toFixed(1)},${Y(p.y - p.half).toFixed(1)}`)
          .join('') +
        'Z';
    const cur = pts.reduce((b, p) => (Math.abs(p.c - at[j]) < Math.abs(b.c - at[j]) ? p : b), pts[0]);
    const drag = (e: React.PointerEvent<SVGSVGElement>) => {
      const box = e.currentTarget.getBoundingClientRect();
      const fx = (e.clientX - box.left) / box.width;
      setFactor(j, lo[j] + ((fx * PW - PAD.l) / (PW - PAD.l - PAD.r)) * (hi[j] - lo[j]));
    };
    return (
      <svg
        key={`${d ? 'd' : 'p'}${j}`}
        className={`prof-plot${d ? ' d' : ''}`}
        viewBox={`0 0 ${PW} ${PH}`}
        role="slider"
        aria-label={spec.factors[j].name}
        aria-valuenow={+actual(j, at[j]).toPrecision(6)}
        aria-valuemin={+actual(j, lo[j]).toPrecision(6)}
        aria-valuemax={+actual(j, hi[j]).toPrecision(6)}
        tabIndex={0}
        onKeyDown={(e) => {
          const step = (hi[j] - lo[j]) / 20;
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setFactor(j, at[j] - step);
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setFactor(j, at[j] + step);
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={(e) => e.buttons === 1 && drag(e)}
      >
        <rect x={PAD.l} y={PAD.t} width={PW - PAD.l - PAD.r} height={PH - PAD.t - PAD.b} className="prof-frame" />
        {band && <path d={band} className="prof-band" />}
        <path d={line} className="prof-line" />
        <line x1={X(at[j])} x2={X(at[j])} y1={PAD.t} y2={PH - PAD.b} className="prof-now" />
        <line x1={PAD.l} x2={PW - PAD.r} y1={Y(cur.y)} y2={Y(cur.y)} className="prof-level" />
      </svg>
    );
  };

  return (
    <div className="profiler" data-learn="profiler">
      <div className="prof-grid" style={{ gridTemplateColumns: `minmax(150px, 190px) repeat(${k}, ${PW}px)` }}>
        {rows.map(({ r, curves, ymin, ymax, now }) => (
          <div className="prof-row" key={r.id} style={{ display: 'contents' }}>
            <div className="prof-resp">
              <span className="prof-name">{r.name}</span>
              <span className="prof-value">{fmt(now.y)}</span>
              <span className="prof-ci">± {fmt(now.half)}</span>
              <span className="prof-range">
                {fmt(ymin)} – {fmt(ymax)}
              </span>
            </div>
            {curves.map((pts, j) => (
              panel({ pts, ymin, ymax, j })
            ))}
          </div>
        ))}
        {dRow && (
          <div className="prof-row" style={{ display: 'contents' }}>
            <div className="prof-resp">
              <span className="prof-name">{t('Desirability')}</span>
              <span className="prof-value">{fmt(D(at))}</span>
              <span className="prof-range">0 – 1</span>
            </div>
            {dRow.map((pts, j) => (
              panel({ pts, ymin: 0, ymax: 1, j, d: true })
            ))}
          </div>
        )}
        <div />
        {spec.factors.map((f, j) => (
          <label key={j} className="prof-factor">
            <span>{f.name}</span>
            <input
              type="number"
              step="any"
              value={+actual(j, at[j]).toPrecision(5)}
              onChange={(e) => Number.isFinite(+e.target.value) && e.target.value !== '' && setFactor(j, coded(j, +e.target.value))}
            />
            <small>
              {fmt(actual(j, lo[j]))} – {fmt(actual(j, hi[j]))}
            </small>
          </label>
        ))}
      </div>

      <fieldset className="prof-goals">
        <legend>{t('Goals')}</legend>
        {spec.responses.map((r) => {
          const g = goals[r.id];
          const set = (patch: Partial<GoalSpec>) => setGoals((o) => ({ ...o, [r.id]: { ...o[r.id], ...patch } }));
          return (
            <div className="prof-goal" key={r.id}>
              <span className="prof-gname">{r.name}</span>
              <select value={g.goal} onChange={(e) => set({ goal: e.target.value as GoalSpec['goal'] })} aria-label={t('Goal for {name}', { name: r.name })}>
                <option value="none">{t('No goal')}</option>
                <option value="maximize">{t('Maximize')}</option>
                <option value="minimize">{t('Minimize')}</option>
                <option value="target">{t('Hit a target')}</option>
              </select>
              {g.goal !== 'none' && (
                <>
                  <label>
                    {g.goal === 'maximize' ? t('Unacceptable below') : t('Low')}
                    <input type="number" step="any" value={g.low} onChange={(e) => set({ low: +e.target.value })} />
                  </label>
                  {g.goal === 'target' && (
                    <label>
                      {t('Target')}
                      <input type="number" step="any" value={g.target ?? (g.low + g.high) / 2} onChange={(e) => set({ target: +e.target.value })} />
                    </label>
                  )}
                  <label>
                    {g.goal === 'minimize' ? t('Unacceptable above') : t('High')}
                    <input type="number" step="any" value={g.high} onChange={(e) => set({ high: +e.target.value })} />
                  </label>
                  <span className="prof-d">d = {fmt(desirability(rows.find((x) => x.r.id === r.id)!.now.y, g))}</span>
                </>
              )}
            </div>
          );
        })}
        <p className="hint">{t('Each goal turns a response into a desirability from 0 (unacceptable) to 1 (ideal); the overall desirability is their geometric mean.')}</p>
      </fieldset>

      <div className="prof-actions">
        <button className="btn primary" disabled={!anyGoal} onClick={findBest} title={anyGoal ? undefined : t('Set a goal for at least one response first.')}>
          {t('Find best settings')}
        </button>
        <button className="btn" disabled={k < 2} onClick={contourTable}>
          {t('Make a contour plot')}
        </button>
        <button className="btn ghost" onClick={() => setAt(spec.factors.map((f) => (f.lo + f.hi) / 2))}>
          {t('Reset to the center')}
        </button>
      </div>
      <p className="hint">{t('Drag across a panel, use the arrow keys, or type a setting. Shaded bands are 95% confidence intervals of the predicted mean.')}</p>
    </div>
  );
}
