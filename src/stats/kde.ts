/**
 * Gaussian kernel density estimate, used to draw violin plots.
 *
 * Bandwidth follows Silverman's rule of thumb in the form SciPy's gaussian_kde uses for
 * bw_method="silverman": h = s · (3n/4)^(−1/5), where s is the sample SD (n − 1).
 * B. W. Silverman, Density Estimation for Statistics and Data Analysis (Chapman & Hall, 1986), §3.4.2.
 */
export function silvermanBandwidth(values: readonly number[]): number {
  const n = values.length;
  if (n < 2) return NaN;
  const m = values.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(values.reduce((a, v) => a + (v - m) ** 2, 0) / (n - 1));
  return sd * ((3 * n) / 4) ** (-1 / 5);
}

/** Density at each x. Returns NaN everywhere when the values have no spread. */
export function kde(values: readonly number[], xs: readonly number[], h = silvermanBandwidth(values)): number[] {
  const n = values.length;
  if (!(h > 0)) return xs.map(() => NaN);
  const c = 1 / (n * h * Math.sqrt(2 * Math.PI));
  return xs.map((x) => {
    let s = 0;
    for (const v of values) {
      const z = (x - v) / h;
      s += Math.exp(-0.5 * z * z);
    }
    return c * s;
  });
}
