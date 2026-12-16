/**
 * Profile-likelihood (asymmetrical) confidence intervals for curve-fit parameters
 * (Venzon & Moolgavkar 1988; Motulsky & Christopoulos, Fitting Models to Biological Data
 * Using Linear and Nonlinear Regression, 2004, ch. 18): a parameter's limits are where the
 * sum of squares, refit with that parameter held fixed, reaches
 * SS_best × (1 + F(α; 1, df) / df).
 */
import { qt } from './distributions';
import { pointWeights, type FitResult, type ModelId } from './nonlinear';

type F = (x: number, p: number[]) => number;

/** Levenberg-Marquardt minimization of the sum of squares; returns the minimum SS. */
function minSS(f: F, xs: number[], ys: number[], p0: number[], w: number[]): { ss: number; p: number[] } {
  const k = p0.length;
  let p = [...p0];
  const sw = w.map(Math.sqrt);
  const sse = (q: number[]) => xs.reduce((s, x, i) => s + w[i] * (ys[i] - f(x, q)) ** 2, 0);
  let cur = sse(p);
  if (k === 0) return { ss: cur, p };
  let lambda = 1e-3;
  for (let it = 0; it < 500; it++) {
    const J = xs.map((x, i) =>
      p.map((v, j) => {
        const h = 1e-7 * (Math.abs(v) + 1e-7);
        const a = [...p];
        const b = [...p];
        a[j] += h;
        b[j] -= h;
        return (sw[i] * (f(x, a) - f(x, b))) / (2 * h);
      }),
    );
    const r = xs.map((x, i) => sw[i] * (ys[i] - f(x, p)));
    const JTJ = p.map((_, a) => p.map((_, b) => J.reduce((s, row) => s + row[a] * row[b], 0)));
    const JTr = p.map((_, a) => J.reduce((s, row, i) => s + row[a] * r[i], 0));
    let improved = false;
    for (let tries = 0; tries < 30; tries++) {
      const A = JTJ.map((row, a) => row.map((v, b) => (a === b ? v * (1 + lambda) + 1e-30 : v)));
      const step = gauss(A, JTr);
      if (!step) {
        lambda *= 10;
        continue;
      }
      const next = p.map((v, j) => v + step[j]);
      const s = sse(next);
      if (Number.isFinite(s) && s <= cur) {
        const rel = (cur - s) / Math.max(cur, 1e-300);
        p = next;
        cur = s;
        lambda = Math.max(lambda / 10, 1e-15);
        improved = true;
        if (rel < 1e-15) return { ss: cur, p };
        break;
      }
      lambda *= 10;
    }
    if (!improved) break;
  }
  return { ss: cur, p };
}

function gauss(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-300) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const q = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= q * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}

/** Profile-likelihood CI of every parameter; a side that never reaches the threshold is Infinity. Constant parameters get [value, value]. */
export function profileCIs(_id: ModelId, xs: number[], ys: number[], fit: FitResult, confidence = fit.confidence): [number, number][] {
  const w = pointWeights(ys, fit.weight);
  // F(α; 1, df) is the square of the two-tailed t critical value.
  const F1 = qt(1 - (1 - confidence) / 2, fit.df) ** 2;
  const target = fit.ss * (1 + F1 / fit.df);
  const free = fit.params.map((_, i) => i).filter((i) => !fit.fixed[i]);
  return fit.params.map((best, j) => {
    if (fit.fixed[j]) return [best, best] as [number, number];
    const freeOthers = free.filter((i) => i !== j);
    const others = freeOthers.map((i) => fit.params[i]);
    const withFixed = (v: number): F => (x, q) => {
      const p = [...fit.params];
      p[j] = v;
      freeOthers.forEach((i, k) => (p[i] = q[k]));
      return fit.f(x, p);
    };
    let start = others;
    const ssAt = (v: number) => {
      const r = minSS(withFixed(v), xs, ys, start, w);
      if (Number.isFinite(r.ss)) start = r.p;
      return r.ss;
    };
    const step0 = Number.isFinite(fit.se[j]) && fit.se[j] > 0 ? fit.se[j] : Math.abs(best) * 0.1 || 0.1;
    const side = (dir: 1 | -1): number => {
      start = others;
      let inner = best;
      let step = step0;
      let outer = best + dir * step;
      let s = ssAt(outer);
      let n = 0;
      while (s < target && n < 40) {
        inner = outer;
        step *= 1.6;
        outer = best + dir * step;
        s = ssAt(outer);
        n++;
      }
      // Unreached, or only reached absurdly far out: the data do not bound this side.
      if (!(s >= target) || step > 1000 * step0) return dir * Infinity;
      for (let it = 0; it < 80 && Math.abs(outer - inner) > 1e-10 * (Math.abs(best) + 1e-10); it++) {
        const mid = (inner + outer) / 2;
        if (ssAt(mid) < target) inner = mid;
        else outer = mid;
      }
      return (inner + outer) / 2;
    };
    return [side(-1), side(1)] as [number, number];
  });
}
