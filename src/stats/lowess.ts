/**
 * LOWESS smoother (locally weighted scatterplot smoothing).
 * Method: Cleveland WS (1979), "Robust locally weighted regression and smoothing
 * scatterplots", J Am Stat Assoc 74:829-836. Each point gets a straight line fitted to
 * its nearest `frac` share of the data with tricube weights; `iterations` robustness
 * passes then down-weight points with large residuals (bisquare weights on residual / 6·median).
 * Defaults match the usual reference implementations: frac = 2/3, 3 robustness passes.
 */
export function lowess(xs: number[], ys: number[], frac = 2 / 3, iterations = 3): { x: number[]; y: number[] } {
  const order = xs.map((_, i) => i).filter((i) => Number.isFinite(xs[i]) && Number.isFinite(ys[i])).sort((a, b) => xs[a] - xs[b]);
  const x = order.map((i) => xs[i]);
  const y = order.map((i) => ys[i]);
  const n = x.length;
  if (n < 2) return { x, y: [...y] };
  const k = Math.min(n, Math.max(2, Math.floor(frac * n + 1e-10)));
  const robust = new Array(n).fill(1);
  let fit = new Array(n).fill(0);
  for (let pass = 0; pass <= iterations; pass++) {
    let left = 0;
    let right = k - 1;
    for (let i = 0; i < n; i++) {
      // Slide the window of k nearest points along the sorted X.
      while (right < n - 1 && x[i] - x[left] > x[right + 1] - x[i]) {
        left++;
        right++;
      }
      const radius = Math.max(x[i] - x[left], x[right] - x[i]);
      let sw = 0;
      let swx = 0;
      let swy = 0;
      const w: number[] = [];
      for (let j = left; j <= right; j++) {
        const d = radius > 0 ? Math.abs(x[j] - x[i]) / radius : 0;
        const tri = d < 1 ? (1 - d ** 3) ** 3 : 0;
        const wj = tri * robust[j];
        w.push(wj);
        sw += wj;
        swx += wj * x[j];
        swy += wj * y[j];
      }
      if (sw <= 0) {
        fit[i] = y[i];
        continue;
      }
      const mx = swx / sw;
      const my = swy / sw;
      let sxx = 0;
      let sxy = 0;
      for (let j = left; j <= right; j++) {
        const wj = w[j - left];
        sxx += wj * (x[j] - mx) ** 2;
        sxy += wj * (x[j] - mx) * (y[j] - my);
      }
      // A local line, or the local weighted mean where X barely varies.
      fit[i] = sxx > 1e-12 * (radius * radius || 1) * sw ? my + (sxy / sxx) * (x[i] - mx) : my;
    }
    if (pass === iterations) break;
    const res = y.map((v, i) => Math.abs(v - fit[i]));
    const sorted = [...res].sort((a, b) => a - b);
    const mid = Math.floor(n / 2);
    const med = n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    const s = 6 * med;
    if (s <= 0) break;
    for (let i = 0; i < n; i++) {
      const u = res[i] / s;
      robust[i] = u < 1 ? (1 - u * u) ** 2 : 0;
    }
    fit = [...fit];
  }
  return { x, y: fit };
}
