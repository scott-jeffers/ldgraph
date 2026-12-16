import { describe as suite, expect, it } from "vitest";
import ref from "./fixtures/reference.json";
import {
  autoBins,
  binCounts,
  brownForsytheAnova,
  oneSampleT,
  oneSampleWilcoxon,
  welchAnova,
  welchPair,
} from "../src/stats/moreTests";
import { postHoc } from "../src/stats/posthoc";

function close(actual: number, expected: number, rel = 1e-8, abs = 1e-12) {
  const ok =
    Math.abs(actual - expected) <= Math.max(abs, rel * Math.abs(expected));
  if (!ok)
    throw new Error(
      `expected ${expected}, got ${actual} (diff ${actual - expected})`,
    );
}

suite("one-sample tests vs SciPy", () => {
  const R = ref.onesample;
  it("one-sample t test", () => {
    const r = oneSampleT(R.x, R.mu);
    close(r.t, R.t);
    close(r.df, R.df);
    close(r.p, R.p);
    close(r.ciLow, R.ciLow);
    close(r.ciHigh, R.ciHigh);
  });
  it("Wilcoxon signed-rank test, exact", () => {
    const r = oneSampleWilcoxon(R.x, R.mu);
    expect(r.exact).toBe(true);
    close(r.sumPositive, R.Tplus);
    close(r.p, R.wilcoxonP);
  });
});

suite("one-way ANOVA without equal variances vs statsmodels and SciPy", () => {
  const U = ref.unequalvar;
  it("Welch's ANOVA", () => {
    const r = welchAnova(U.groups);
    close(r.F, U.welch.F);
    close(r.dfd, U.welch.dfd);
    close(r.p, U.welch.p);
  });
  it("Brown-Forsythe ANOVA", () => {
    const r = brownForsytheAnova(U.groups);
    close(r.F, U.bf.F);
    close(r.dfd, U.bf.dfd);
    close(r.p, U.bf.p);
  });
  const k = U.groups.length;
  const pairs: [number, number][] = [];
  for (let i = 0; i < k; i++)
    for (let j = i + 1; j < k; j++) pairs.push([i, j]);
  const inputs = pairs.map(([a, b]) => ({
    a,
    b,
    ...welchPair(U.groups[a], U.groups[b]),
  }));
  it("Games-Howell", () => {
    postHoc(inputs, "games-howell", k).forEach((c, i) => {
      close(c.se, U.gamesHowell.se[i]);
      close(c.df, U.gamesHowell.df[i]);
      close(c.p, U.gamesHowell.p[i], 1e-6);
    });
  });
  it("Dunnett's T3", () => {
    postHoc(inputs, "dunnett-t3", k).forEach((c, i) =>
      close(c.p, U.gamesHowell.t3p[i], 1e-6, 1e-9),
    );
  });
});

suite("frequency distribution vs NumPy", () => {
  it("counts values in bins like numpy.histogram", () => {
    const H = ref.histogram;
    expect(binCounts(H.x, H.edges)).toEqual(H.counts);
  });
  it("picks a tidy automatic bin width", () => {
    const b = autoBins(ref.histogram.x);
    expect(
      [1, 2, 2.5, 5].some(
        (m) =>
          Math.abs(b.width / 10 ** Math.floor(Math.log10(b.width)) - m) < 1e-9,
      ),
    ).toBe(true);
    expect(b.edges[0]).toBeLessThanOrEqual(2.3);
    expect(b.edges[b.edges.length - 1]).toBeGreaterThan(12.6);
  });
});
