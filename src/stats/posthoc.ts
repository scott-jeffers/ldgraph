/**
 * Multiple comparisons after ANOVA: Tukey, Bonferroni, Šídák, Holm-Šídák, Fisher's LSD
 * (all pairs or against a control) and Dunnett (against a control). Each comparison uses
 * a standard error, degrees of freedom and test statistic supplied by the caller, so the
 * same code serves ordinary and repeated-measures ANOVA.
 */
import { lgamma, pnorm, ptukey, qt, qtukey, tTwoTailed } from "./distributions";
import { holmSidak } from "./multiple";

export type PostHocMethod =
  | "tukey"
  | "bonferroni"
  | "sidak"
  | "holm-sidak"
  | "lsd"
  | "dunnett"
  | "games-howell"
  | "dunnett-t3";
export type CompareFamily = "all" | "control";

export const POSTHOC_NAMES: Record<PostHocMethod, string> = {
  tukey: "Tukey's",
  bonferroni: "Bonferroni's",
  sidak: "Šídák's",
  "holm-sidak": "Holm-Šídák",
  lsd: "Fisher's LSD",
  dunnett: "Dunnett's",
  "games-howell": "Games-Howell's",
  "dunnett-t3": "Dunnett's T3",
};

export interface PairInput {
  a: number;
  b: number;
  /** Mean of a minus mean of b. */
  diff: number;
  /** Standard error of the difference. */
  se: number;
  df: number;
}

export interface PostHocRow extends PairInput {
  /** t, or q for Tukey. */
  stat: number;
  statName: "t" | "q";
  p: number;
  /** Absent for Holm-Šídák, which has no matching confidence intervals. */
  ciLow?: number;
  ciHigh?: number;
}

/** Pairs to compare: every pair, or each group against the control. */
export function pairsFor(
  k: number,
  family: CompareFamily,
  control = 0,
): [number, number][] {
  const out: [number, number][] = [];
  if (family === "control") {
    for (let j = 0; j < k; j++) if (j !== control) out.push([control, j]);
  } else
    for (let i = 0; i < k; i++)
      for (let j = i + 1; j < k; j++) out.push([i, j]);
  return out;
}

export function postHoc(
  pairs: PairInput[],
  method: PostHocMethod,
  k: number,
  confidence = 0.95,
  dunnettLambdas?: number[],
): PostHocRow[] {
  const m = pairs.length;
  const alpha = 1 - confidence;
  if (method === "dunnett-t3") {
    // Dunnett (1980) T3: Welch t for each pair, referred to the studentized maximum
    // modulus distribution for m comparisons, which is the Dunnett distribution with
    // uncorrelated comparisons (every λ = 0).
    const zeros = pairs.map(() => 0);
    return pairs.map((c) => {
      const t = Math.abs(c.diff) / c.se;
      const crit = dunnettCritical(confidence, zeros, c.df);
      return { ...c, stat: t, statName: "t" as const, p: clamp(dunnettUpper(t, zeros, c.df)), ciLow: c.diff - crit * c.se, ciHigh: c.diff + crit * c.se };
    });
  }
  if (method === "tukey" || method === "games-howell") {
    // Games-Howell (1976) is Tukey-Kramer with each pair's own Welch standard error and df.
    return pairs.map((c) => {
      // Tukey-Kramer: q = |diff| / (SE/√2).
      const q = Math.abs(c.diff) / (c.se / Math.SQRT2);
      const qc = tukeyCrit(confidence, k, c.df) / Math.SQRT2;
      return {
        ...c,
        stat: q,
        statName: "q" as const,
        p: clamp(1 - ptukey(q, k, c.df)),
        ciLow: c.diff - qc * c.se,
        ciHigh: c.diff + qc * c.se,
      };
    });
  }
  const raw = pairs.map((c) => ({
    ...c,
    stat: Math.abs(c.diff) / c.se,
    statName: "t" as const,
  }));
  if (method === "dunnett") {
    const lam = dunnettLambdas ?? pairs.map(() => Math.SQRT1_2);
    const crits = new Map<number, number>();
    return raw.map((c) => {
      if (!crits.has(c.df))
        crits.set(c.df, dunnettCritical(confidence, lam, c.df));
      const crit = crits.get(c.df)!;
      return {
        ...c,
        p: clamp(dunnettUpper(c.stat, lam, c.df)),
        ciLow: c.diff - crit * c.se,
        ciHigh: c.diff + crit * c.se,
      };
    });
  }
  if (method === "holm-sidak") {
    const adj = holmSidak(raw.map((c) => tTwoTailed(c.stat, c.df)));
    return raw.map((c, i) => ({ ...c, p: adj[i] }));
  }
  const level =
    method === "bonferroni"
      ? alpha / m
      : method === "sidak"
        ? 1 - (1 - alpha) ** (1 / m)
        : alpha;
  return raw.map((c) => {
    const p0 = tTwoTailed(c.stat, c.df);
    const p =
      method === "bonferroni"
        ? Math.min(1, p0 * m)
        : method === "sidak"
          ? 1 - (1 - p0) ** m
          : p0;
    const crit = qt(1 - level / 2, c.df);
    return {
      ...c,
      p: clamp(p),
      ciLow: c.diff - crit * c.se,
      ciHigh: c.diff + crit * c.se,
    };
  });
}

const tukeyCache = new Map<string, number>();
function tukeyCrit(confidence: number, k: number, df: number): number {
  const key = `${confidence}|${k}|${df}`;
  let v = tukeyCache.get(key);
  if (v === undefined) {
    v = qtukey(confidence, k, df);
    tukeyCache.set(key, v);
  }
  return v;
}

const clamp = (p: number) => Math.max(0, Math.min(1, p));

// ------------------------------------------------------------------ Dunnett

/** Gauss-Legendre nodes and weights on [-1, 1], computed once. */
const GL = (() => {
  const n = 128;
  const x: number[] = [];
  const w: number[] = [];
  for (let i = 1; i <= n; i++) {
    let z = Math.cos((Math.PI * (i - 0.25)) / (n + 0.5));
    let dp = 0;
    for (let it = 0; it < 100; it++) {
      let p0 = 1;
      let p1 = z;
      for (let k = 2; k <= n; k++)
        [p0, p1] = [p1, ((2 * k - 1) * z * p1 - (k - 1) * p0) / k];
      dp = (n * (z * p1 - p0)) / (z * z - 1);
      const dz = p1 / dp;
      z -= dz;
      if (Math.abs(dz) < 1e-15) break;
    }
    x.push(z);
    w.push(2 / ((1 - z * z) * dp * dp));
  }
  return { x, w };
})();

function integrate(f: (x: number) => number, a: number, b: number): number {
  const h = (b - a) / 2;
  const c = (a + b) / 2;
  let s = 0;
  for (let i = 0; i < GL.x.length; i++) s += GL.w[i] * f(c + h * GL.x[i]);
  return s * h;
}

/** P(max |Z_i| ≥ c) for Z_i = λ_i W + √(1−λ_i²) E_i, all standard normal. Integrating the tail directly keeps small P values accurate. */
function normalUpper(c: number, lam: number[]): number {
  return integrate(
    (w) => {
      let inside = 1;
      for (const l of lam) {
        const s = Math.sqrt(1 - l * l);
        inside *= pnorm((c - l * w) / s) - pnorm((-c - l * w) / s);
      }
      return (Math.exp(-0.5 * w * w) / Math.sqrt(2 * Math.PI)) * (1 - inside);
    },
    -9,
    9,
  );
}

/**
 * Two-sided Dunnett distribution, upper tail: P(max |T_i| ≥ t) where the T_i share the
 * control group. λ_i = √(n_i / (n_i + n_control)) sets the correlation between comparisons.
 */
export function dunnettUpper(t: number, lam: number[], df: number): number {
  if (!Number.isFinite(df) || df > 5000) return normalUpper(t, lam);
  // Integrate over s = √(χ²_df / df).
  const logC =
    (df / 2) * Math.log(df) - (df / 2 - 1) * Math.log(2) - lgamma(df / 2);
  const dens = (s: number) =>
    s <= 0 ? 0 : Math.exp(logC + (df - 1) * Math.log(s) - (df * s * s) / 2);
  const spread = 9 / Math.sqrt(2 * df);
  const lo = Math.max(0, 1 - spread * 1.2);
  const hi = 1 + spread * 1.6 + (df < 5 ? 6 : 0);
  // Split the range so the density's peak is well sampled.
  const mid = Math.min(hi, Math.max(lo, 1));
  const f = (s: number) => dens(s) * normalUpper(t * s, lam);
  return Math.max(
    0,
    Math.min(1, integrate(f, lo, mid) + integrate(f, mid, hi)),
  );
}

export function dunnettCdf(t: number, lam: number[], df: number): number {
  return 1 - dunnettUpper(t, lam, df);
}

const critCache = new Map<string, number>();

/**
 * Two-sided Dunnett critical value. The root lies between the unadjusted t critical value
 * and the Šídák one (Šídák's inequality), so the Illinois variant of regula falsi on
 * log P converges in a handful of steps.
 */
export function dunnettCritical(
  confidence: number,
  lam: number[],
  df: number,
): number {
  const alpha = 1 - confidence;
  const key = `${confidence}|${df}|${lam.map((l) => l.toFixed(12)).join(",")}`;
  const hit = critCache.get(key);
  if (hit !== undefined) return hit;
  const m = lam.length;
  const f = (c: number) => Math.log(dunnettUpper(c, lam, df)) - Math.log(alpha);
  let a = qt(1 - alpha / 2, df) * 0.999;
  let b = qt(1 - (1 - (1 - alpha) ** (1 / m)) / 2, df) * 1.001 + 1e-9;
  let fa = f(a);
  let fb = f(b);
  let c = (a + b) / 2;
  if (!(fa > 0 && fb < 0)) {
    // Fall back to bisection over a wide range.
    a = 0;
    b = 30;
    for (let i = 0; i < 50; i++) {
      c = (a + b) / 2;
      if (dunnettUpper(c, lam, df) > alpha) a = c;
      else b = c;
    }
  } else {
    let side = 0;
    for (let i = 0; i < 60 && b - a > 1e-10; i++) {
      c = (fa * b - fb * a) / (fa - fb);
      const fc = f(c);
      if (fc === 0) break;
      if (fc > 0) {
        a = c;
        fa = fc;
        if (side === -1) fb /= 2;
        side = -1;
      } else {
        b = c;
        fb = fc;
        if (side === 1) fa /= 2;
        side = 1;
      }
      if (Math.abs(fc) < 1e-12) break;
    }
  }
  critCache.set(key, c);
  return c;
}
