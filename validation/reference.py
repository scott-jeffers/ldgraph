"""Generate reference values with SciPy for the LDGraph statistics test suite.

Run:  python3 validation/reference.py > tests/fixtures/reference.json
The datasets are classic public examples (R's PlantGrowth and sleep data sets)
plus a few small hand-made sets with unequal group sizes.
"""
import json
import numpy as np
from scipy import stats

PLANT = {
    "ctrl": [4.17, 5.58, 5.18, 6.11, 4.50, 4.61, 5.17, 4.53, 5.33, 5.14],
    "trt1": [4.81, 4.17, 4.41, 3.59, 5.87, 3.83, 6.03, 4.89, 4.32, 4.69],
    "trt2": [6.31, 5.12, 5.54, 5.50, 5.37, 5.29, 4.92, 6.15, 5.80, 5.26],
}
SLEEP = {
    "g1": [0.7, -1.6, -0.2, -1.2, -0.1, 3.4, 3.7, 0.8, 0.0, 2.0],
    "g2": [1.9, 0.8, 1.1, 0.1, -0.1, 4.4, 5.5, 1.6, 4.6, 3.4],
}
UNEQUAL = [
    [12.1, 13.4, 11.8, 12.9, 14.2],
    [15.3, 16.1, 14.8, 15.9, 17.2, 16.4, 15.0],
    [13.0, 12.2, 13.9, 12.7],
    [18.4, 17.1, 19.0, 18.2, 17.7, 18.9],
]

out = {"dist": {}, "tests": {}}

out["dist"]["t_two"] = [[t, df, 2 * stats.t.sf(abs(t), df)] for t, df in [(0.5, 3), (2.1, 10), (-4.06, 9), (1.86, 17.776), (8.0, 4), (0.01, 120), (3.3, 1)]]
out["dist"]["qt"] = [[p, df, stats.t.ppf(p, df)] for p, df in [(0.975, 1), (0.975, 5), (0.975, 18), (0.995, 27), (0.9, 3.5), (0.975, 1000)]]
out["dist"]["f_upper"] = [[f, a, b, stats.f.sf(f, a, b)] for f, a, b in [(4.846, 2, 27), (1.0, 3, 10), (12.5, 1, 8), (0.3, 4, 40), (2.2, 9, 9)]]
out["dist"]["chisq_upper"] = [[x, df, stats.chi2.sf(x, df)] for x, df in [(2.878, 2), (10.0, 3), (0.5, 1), (30, 12)]]
out["dist"]["pnorm"] = [[z, stats.norm.cdf(z)] for z in [-6, -3.2, -1, 0, 0.3, 1.96, 4.5]]
out["dist"]["ptukey"] = [[q, k, df, stats.studentized_range.cdf(q, k, df)] for q, k, df in [(3.5, 3, 27), (1.2, 3, 27), (4.2, 4, 18), (2.0, 2, 5), (5.5, 6, 30), (3.0, 5, 200), (3.9, 3, 1000)]]
out["dist"]["qtukey"] = [[p, k, df, stats.studentized_range.ppf(p, k, df)] for p, k, df in [(0.95, 3, 27), (0.95, 4, 18), (0.99, 5, 40)]]

def ttest_unpaired(a, b, equal_var):
    r = stats.ttest_ind(b, a, equal_var=equal_var)
    ci = r.confidence_interval(0.95)
    return {"t": r.statistic, "df": r.df, "p": r.pvalue, "ciLow": ci.low, "ciHigh": ci.high,
            "diff": float(np.mean(b) - np.mean(a))}

def ttest_paired(a, b):
    r = stats.ttest_rel(b, a)
    ci = r.confidence_interval(0.95)
    pr = stats.pearsonr(a, b)
    return {"t": r.statistic, "df": r.df, "p": r.pvalue, "ciLow": ci.low, "ciHigh": ci.high,
            "r": pr.statistic, "rP_one": pr.pvalue / 2 if pr.statistic > 0 else 1 - pr.pvalue / 2}

def var_f(a, b):
    va, vb = np.var(a, ddof=1), np.var(b, ddof=1)
    if va >= vb:
        F, d1, d2 = va / vb, len(a) - 1, len(b) - 1
    else:
        F, d1, d2 = vb / va, len(b) - 1, len(a) - 1
    return {"F": F, "p": min(1.0, 2 * stats.f.sf(F, d1, d2))}

out["tests"]["sleep_unpaired"] = ttest_unpaired(SLEEP["g1"], SLEEP["g2"], True) | {"ftest": var_f(SLEEP["g1"], SLEEP["g2"])}
out["tests"]["sleep_welch"] = ttest_unpaired(SLEEP["g1"], SLEEP["g2"], False)
out["tests"]["sleep_paired"] = ttest_paired(SLEEP["g1"], SLEEP["g2"])

def anova(groups):
    f = stats.f_oneway(*groups)
    tk = stats.tukey_hsd(*groups)
    ci = tk.confidence_interval(0.95)
    rows = []
    for i in range(len(groups)):
        for j in range(i + 1, len(groups)):
            rows.append({"a": i, "b": j, "diff": float(tk.statistic[i, j]), "p": float(tk.pvalue[i, j]),
                         "ciLow": float(ci.low[i, j]), "ciHigh": float(ci.high[i, j])})
    bf = stats.levene(*groups, center="median")
    bt = stats.bartlett(*groups)
    allv = np.concatenate(groups)
    ssb = sum(len(g) * (np.mean(g) - allv.mean()) ** 2 for g in groups)
    sst = ((allv - allv.mean()) ** 2).sum()
    return {"F": f.statistic, "p": f.pvalue, "rSquared": ssb / sst, "ssb": ssb, "sst": sst,
            "bf": {"F": bf.statistic, "p": bf.pvalue}, "bartlett": {"chi2": bt.statistic, "p": bt.pvalue},
            "tukey": rows}

out["tests"]["plant_anova"] = anova([PLANT["ctrl"], PLANT["trt1"], PLANT["trt2"]])
out["tests"]["unequal_anova"] = anova(UNEQUAL)

xs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
ys = [1.1, 2.9, 5.2, 6.8, 9.1, 11.2, 12.7, 15.3, 16.8, 19.2]
lr = stats.linregress(xs, ys)
n = len(xs)
tc = stats.t.ppf(0.975, n - 2)
out["tests"]["linreg"] = {"x": xs, "y": ys, "slope": lr.slope, "intercept": lr.intercept, "r2": lr.rvalue ** 2,
                          "p": lr.pvalue, "slopeSE": lr.stderr, "interceptSE": lr.intercept_stderr,
                          "slopeCI": [lr.slope - tc * lr.stderr, lr.slope + tc * lr.stderr]}

desc = PLANT["ctrl"]
out["tests"]["describe"] = {"values": desc, "mean": float(np.mean(desc)), "sd": float(np.std(desc, ddof=1)),
                             "sem": float(stats.sem(desc)), "median": float(np.median(desc)),
                             "q1": float(np.percentile(desc, 25, method="weibull")),
                             "q3": float(np.percentile(desc, 75, method="weibull"))}

# ---------- Rank tests, normality, correlation, AUC, nonlinear regression (v0.4) ----------
import pandas as pd
import scikit_posthocs as sp
from scipy.optimize import curve_fit
from statsmodels.stats.diagnostic import normal_ad, lilliefors

NOTIES_A = [1.1, 2.3, 3.5, 4.2, 5.9]
NOTIES_B = [2.8, 6.1, 7.4, 8.0, 9.3, 10.2]
PAIR_A = [10.2, 11.5, 9.8, 12.1, 10.9, 11.7, 9.4, 12.8]
PAIR_B = [11.0, 12.9, 9.5, 14.3, 12.6, 11.1, 10.9, 15.2]
more = {}

def mw(a, b, exact):
    r = stats.mannwhitneyu(a, b, alternative="two-sided", method="exact" if exact else "asymptotic", use_continuity=False)
    u = min(r.statistic, len(a) * len(b) - r.statistic)
    hl = float(np.median([y - x for x in a for y in b]))
    return {"a": a, "b": b, "U": float(u), "p": float(r.pvalue), "hl": hl}

more["mw_exact"] = mw(NOTIES_A, NOTIES_B, True)
more["mw_ties"] = mw(PLANT["ctrl"], PLANT["trt1"], False)

def wil(a, b, exact):
    d = np.array(b) - np.array(a)
    r = stats.wilcoxon(d, zero_method="wilcox", correction=False, method="exact" if exact else "approx")
    nz = d[d != 0]
    rk = stats.rankdata(np.abs(nz))
    return {"a": a, "b": b, "p": float(r.pvalue), "sumPos": float(rk[nz > 0].sum()), "sumNeg": float(-rk[nz < 0].sum())}

more["wilcoxon_exact"] = wil(PAIR_A, PAIR_B, True)
more["wilcoxon_ties"] = wil(SLEEP["g1"], SLEEP["g2"], False)

def kw(groups):
    r = stats.kruskal(*groups)
    df = pd.DataFrame({"v": np.concatenate(groups), "g": np.concatenate([[i] * len(g) for i, g in enumerate(groups)])})
    d = sp.posthoc_dunn(df, val_col="v", group_col="g", p_adjust="bonferroni")
    pairs = [{"a": i, "b": j, "p": float(d.iloc[i, j])} for i in range(len(groups)) for j in range(i + 1, len(groups))]
    return {"H": float(r.statistic), "p": float(r.pvalue), "dunn": pairs}

more["kw_plant"] = kw([PLANT["ctrl"], PLANT["trt1"], PLANT["trt2"]])
more["kw_unequal"] = kw(UNEQUAL)
FR = [[7.0, 9.9, 8.5, 5.1, 10.3], [5.3, 5.7, 4.7, 3.5, 7.7], [4.9, 7.6, 5.5, 2.8, 8.4], [8.8, 8.9, 8.1, 3.3, 9.1]]
fr = stats.friedmanchisquare(*FR)
more["friedman"] = {"cols": FR, "Q": float(fr.statistic), "p": float(fr.pvalue)}

def norm_all(x):
    sw = stats.shapiro(x)
    k2 = stats.normaltest(x)
    ad, adp = normal_ad(np.array(x))
    ks, ksp = lilliefors(np.array(x), dist="norm", pvalmethod="approx")
    return {"x": x, "sw": [float(sw.statistic), float(sw.pvalue)], "k2": [float(k2.statistic), float(k2.pvalue)],
            "ad": [float(ad), float(adp)], "ks": [float(ks), float(ksp)],
            "skew": float(stats.skew(x, bias=False)), "kurt": float(stats.kurtosis(x, bias=False))}

rng = np.random.default_rng(7)
more["normal_plant"] = norm_all(PLANT["ctrl"] + PLANT["trt2"])
more["normal_skewed"] = norm_all([round(float(v), 3) for v in rng.lognormal(0, 0.9, 40)])
more["normal_small"] = norm_all([2.1, 3.4, 1.9, 5.6, 2.2])
more["normal_n3"] = {"x": [1.0, 2.0, 4.0], "sw": [float(stats.shapiro([1.0, 2.0, 4.0]).statistic), float(stats.shapiro([1.0, 2.0, 4.0]).pvalue)]}

pr = stats.pearsonr(xs, ys)
ci = pr.confidence_interval(0.95)
sr = stats.spearmanr(xs[:8] + [3.5, 2.0], ys[:8] + [9.0, 4.0])
more["corr"] = {"x": xs, "y": ys, "r": float(pr.statistic), "p": float(pr.pvalue), "ci": [float(ci.low), float(ci.high)],
                "sx": xs[:8] + [3.5, 2.0], "sy": ys[:8] + [9.0, 4.0], "rs": float(sr.statistic), "ps": float(sr.pvalue)}

AX = [0, 1, 2, 4, 6, 8, 12]
AY = [[0.1, 0.3, 0.2], [2.1, 2.6, 1.8], [4.9, 5.4, 4.4], [3.2, 3.9, 3.0], [1.6, 2.0, 1.1], [0.6, 0.9, 0.4], [0.2, 0.1, 0.3]]
m = np.array([np.mean(r) for r in AY]); sdv = np.array([np.std(r, ddof=1) for r in AY])
w = np.zeros(len(AX))
for i in range(len(AX) - 1):
    dx = AX[i + 1] - AX[i]; w[i] += dx / 2; w[i + 1] += dx / 2
se = float(np.sqrt(np.sum(w ** 2 * sdv ** 2 / 3)))
dfa = len(AX) * 2
tc = stats.t.ppf(0.975, dfa)
area = float(np.trapezoid(m, AX))
more["auc"] = {"x": AX, "y": AY, "area": area, "se": se, "ci": [area - tc * se, area + tc * se]}

DX = np.log10([1e-10, 1e-9, 3e-9, 1e-8, 3e-8, 1e-7, 3e-7, 1e-6, 3e-6, 1e-5])
DY = [[2.1, 3.5, 5.8, 15.2, 35.7, 62.4, 81.3, 92.6, 96.1, 98.3], [1.8, 2.9, 6.2, 17.1, 33.4, 65.1, 79.8, 91.2, 97.5, 99.1],
      [2.5, 3.1, 4.9, 14.8, 37.2, 60.8, 83.1, 93.4, 95.8, 97.9]]
fx = np.concatenate([DX] * 3); fy = np.concatenate(DY)
def f4(x, b, t, l, h): return b + (t - b) / (1 + 10 ** ((l - x) * h))
p4, c4 = curve_fit(f4, fx, fy, p0=[0, 100, -7, 1], ftol=1e-15, xtol=1e-15, gtol=1e-15)
res = fy - f4(fx, *p4); ss4 = float(np.sum(res ** 2))
more["fit4"] = {"x": fx.tolist(), "y": fy.tolist(), "p": p4.tolist(), "se": np.sqrt(np.diag(c4)).tolist(), "ss": ss4,
                "r2": 1 - ss4 / float(np.sum((fy - fy.mean()) ** 2))}
EX = np.array([0, 1, 2, 3, 4, 6, 8, 10, 15, 20], float)
EY = np.array([98.1, 74.2, 58.0, 44.5, 37.9, 26.1, 21.0, 18.2, 15.1, 14.7])
def fd(x, y0, pl, k): return (y0 - pl) * np.exp(-k * x) + pl
pd_, cd_ = curve_fit(fd, EX, EY, p0=[100, 10, 0.2], ftol=1e-15, xtol=1e-15, gtol=1e-15)
more["decay"] = {"x": EX.tolist(), "y": EY.tolist(), "p": pd_.tolist(), "se": np.sqrt(np.diag(cd_)).tolist()}
MX = np.array([0.5, 1, 2, 4, 8, 16, 32], float)
MY = np.array([0.9, 1.5, 2.6, 3.6, 4.4, 5.1, 5.3])
pm, cm = curve_fit(lambda x, v, k: v * x / (k + x), MX, MY, p0=[5, 3], ftol=1e-15, xtol=1e-15, gtol=1e-15)
more["mm"] = {"x": MX.tolist(), "y": MY.tolist(), "p": pm.tolist(), "se": np.sqrt(np.diag(cm)).tolist()}


# More curve-fit equations: synthetic data from known parameters plus fixed noise.
rng = np.random.default_rng(20261216)
def mk(f, x, ptrue, sd):
    x = np.asarray(x, float)
    return x, f(x, *ptrue) + rng.normal(0, sd, len(x))
def fit5(x, b, t, l, h, s_):
    lxb = l + (1 / h) * np.log10(2 ** (1 / s_) - 1)
    return b + (t - b) / (1 + 10 ** ((lxb - x) * h)) ** s_
def hill(x, bm, kd, h): return bm * np.abs(x) ** h / (np.abs(kd) ** h + np.abs(x) ** h)
def totb(x, bm, kd, ns): return bm * x / (kd + x) + ns * x
def dec2(x, y0, pl, pf, kf, ks):
    sp = y0 - pl
    return pl + sp * pf / 100 * np.exp(-kf * x) + sp * (1 - pf / 100) * np.exp(-ks * x)
def as2(x, y0, pl, pf, kf, ks):
    sp = pl - y0
    return y0 + sp * pf / 100 * (1 - np.exp(-kf * x)) + sp * (1 - pf / 100) * (1 - np.exp(-ks * x))
def boltz(x, b, t, v, sl): return b + (t - b) / (1 + np.exp((v - x) / sl))
def powr(x, a, b_): return a * np.abs(x) ** b_
def p3(x, a, b_, c, d): return a + b_ * x + c * x ** 2 + d * x ** 3
CASES = {
    "fivePL": (fit5, np.repeat(np.linspace(-9, -4, 11), 2), [5, 100, -6.5, 1.2, 0.6], 2.0, [0, 100, -6.5, 1, 1]),
    "hill": (hill, np.repeat([0.1, 0.3, 1, 2, 4, 8, 16, 32, 64], 2), [120, 5, 1.8], 3.0, [120, 5, 1]),
    "totalbind": (totb, [0.5, 1, 2, 4, 8, 12, 16, 24, 32, 48], [800, 6, 4], 15.0, [800, 6, 0]),
    "decay2": (dec2, [0, 0.5, 1, 2, 3, 4, 6, 8, 10, 15, 20, 30, 40, 60], [100, 5, 60, 1.5, 0.08], 1.0, [100, 5, 50, 1, 0.1]),
    "assoc2": (as2, [0, 0.5, 1, 2, 3, 4, 6, 8, 10, 15, 20, 30, 40, 60], [2, 90, 40, 1.2, 0.06], 1.0, [2, 90, 50, 1, 0.1]),
    "boltzmann": (boltz, np.linspace(-80, 20, 15), [2, 98, -35, 8], 2.0, [0, 100, -30, 10]),
    "power": (powr, [1, 2, 3, 5, 8, 12, 18, 25, 40], [3.5, 0.75], 0.5, [3, 1]),
    "poly3": (p3, np.linspace(-3, 3, 13), [1.5, -2, 0.7, 0.4], 0.3, [0, 0, 0, 0]),
}
curves = {}
for name, (f, x, ptrue, sd, p0) in CASES.items():
    xx, yy = mk(f, x, ptrue, sd)
    pp, cc = curve_fit(f, xx, yy, p0=p0, ftol=1e-15, xtol=1e-15, gtol=1e-15, maxfev=100000)
    curves[name] = {"x": xx.tolist(), "y": yy.tolist(), "p": pp.tolist(), "se": np.sqrt(np.diag(cc)).tolist(),
                    "ss": float(np.sum((yy - f(xx, *pp)) ** 2))}
more["curves"] = curves

# Weighted and constrained fits (curve_fit with relative sigma; fixed parameter via a closure).
_h = curves["hill"]; _hx, _hy = np.asarray(_h["x"]), np.asarray(_h["y"])
def _cf(f, x, y, p0, sigma=None):
    pp, cc = curve_fit(f, x, y, p0=p0, sigma=sigma, absolute_sigma=False, ftol=1e-15, xtol=1e-15, gtol=1e-15, maxfev=100000)
    return {"p": pp.tolist(), "se": np.sqrt(np.diag(cc)).tolist()}
more["fitOpts"] = {
    "w_y2": _cf(hill, _hx, _hy, [120, 5, 1], sigma=np.abs(_hy)),
    "w_y": _cf(hill, _hx, _hy, [120, 5, 1], sigma=np.sqrt(np.abs(_hy))),
    "fixed_h": _cf(lambda x, bm, kd: hill(x, bm, kd, 1.5), _hx, _hy, [120, 5]),
    "custom": _cf(lambda x, b, t, v, sl: b + (t - b) / (1 + np.exp((v - x) / sl)), np.asarray(curves["boltzmann"]["x"]), np.asarray(curves["boltzmann"]["y"]), [0, 100, -30, 10]),
}

# Profile-likelihood CIs (Venzon & Moolgavkar 1988): refit with one parameter fixed and find
# where SS = SS_best * (1 + F(0.05; 1, df) / df).
from scipy.optimize import least_squares, brentq
def profile_ci(f, xx, yy, pp, se, conf=0.95):
    df_ = len(xx) - len(pp)
    ssb = float(np.sum((yy - f(xx, *pp)) ** 2))
    target = ssb * (1 + stats.f.ppf(conf, 1, df_) / df_)
    out_ = []
    for j in range(len(pp)):
        others = [v for i, v in enumerate(pp) if i != j]
        def ss_at(v):
            def res(q):
                full = list(q[:j]) + [v] + list(q[j:])
                return yy - f(xx, *full)
            r = least_squares(res, others, xtol=1e-15, ftol=1e-15, gtol=1e-15, max_nfev=20000)
            return float(np.sum(r.fun ** 2)) - target
        lims = []
        for d in (-1, 1):
            step = se[j]
            while ss_at(pp[j] + d * step) < 0: step *= 1.6
            lims.append(brentq(ss_at, pp[j], pp[j] + d * step, xtol=1e-12))
        out_.append(lims)
    return out_
# Robust (Cauchy loss) fit with a fixed scale, as scipy least_squares(loss="cauchy", f_scale=s).
_rx = np.repeat([0.1, 0.3, 1, 2, 4, 8, 16, 32, 64], 2).astype(float)
_ry = hill(_rx, 100, 4, 1.2) + np.random.default_rng(11).normal(0, 3, len(_rx)); _ry[7] += 40; _ry[12] -= 35
_lr = least_squares(lambda p: _ry - hill(_rx, *p), [100, 4, 1], loss="cauchy", f_scale=4.0, xtol=1e-15, ftol=1e-15, gtol=1e-15, max_nfev=20000)
more["robust"] = {"x": _rx.tolist(), "y": _ry.tolist(), "scale": 4.0, "p": _lr.x.tolist()}

more["profile"] = {name: profile_ci(CASES[name][0], np.asarray(curves[name]["x"]), np.asarray(curves[name]["y"]),
                                    curves[name]["p"], curves[name]["se"]) for name in ("hill", "boltzmann", "power")}

# ---------- Survival, contingency, two-way ANOVA, multiple t tests, nested (v0.5) ----------
import statsmodels.api as sm
import statsmodels.formula.api as smf
from statsmodels.duration.survfunc import SurvfuncRight, survdiff
from statsmodels.stats.multitest import multipletests

AML_M = [[9, 1], [13, 1], [13, 0], [18, 1], [23, 1], [28, 0], [31, 1], [34, 1], [45, 0], [48, 1], [161, 0]]
AML_N = [[5, 1], [5, 1], [8, 1], [8, 1], [12, 1], [16, 0], [23, 1], [27, 1], [30, 1], [33, 1], [43, 1], [45, 1]]
AML_3 = [[3, 1], [7, 1], [10, 0], [15, 1], [22, 1], [40, 0], [41, 1]]
def km(g):
    sf = SurvfuncRight([t for t, e in g], [e for t, e in g])
    return {"times": sf.surv_times.tolist(), "surv": sf.surv_prob.tolist(), "se": sf.surv_prob_se.tolist(), "median": float(sf.quantile(0.5))}
def sd(groups, weight=None):
    t = [x for g in groups for x, e in g]; e = [x for g in groups for _, x in g]
    gr = [i for i, g in enumerate(groups) for _ in g]
    chi, p = survdiff(t, e, gr, weight_type=weight)
    return [float(chi), float(p)]
more["surv"] = {"m": AML_M, "n": AML_N, "g3": AML_3, "kmM": km(AML_M), "kmN": km(AML_N),
                "logrank": sd([AML_M, AML_N]), "gehan": sd([AML_M, AML_N], "gb"), "logrank3": sd([AML_M, AML_N, AML_3])}

# Survival at chosen times with log-log CIs (Kalbfleisch & Prentice), from statsmodels' KM and Greenwood SE.
def _surv_at(g, times):
    sf = SurvfuncRight([t for t, e in g], [e for t, e in g]); z = stats.norm.ppf(0.975); out_ = []
    for T in times:
        k = np.searchsorted(sf.surv_times, T, side="right") - 1
        S = 1.0 if k < 0 else float(sf.surv_prob[k]); se = 0.0 if k < 0 else float(sf.surv_prob_se[k])
        if 0 < S < 1:
            sl = se / (S * abs(np.log(S))); lo, hi = S ** np.exp(z * sl), S ** np.exp(-z * sl)
        else:
            lo = hi = S
        out_.append({"t": T, "S": S, "se": se, "lo": float(lo), "hi": float(hi), "risk": int(sum(1 for t, e in g if t >= T))})
    return out_
more["survAt"] = {"m": _surv_at(AML_M, [0, 10, 13, 20, 30, 48, 100]), "n": _surv_at(AML_N, [5, 7, 24, 40])}

ASP = [[104, 10933], [189, 10845]]
SMALL = [[3, 9], [10, 4]]
R3 = [[12, 30, 18], [20, 25, 9]]
from scipy.stats.contingency import relative_risk, odds_ratio
def cont(t):
    c = stats.chi2_contingency(t, correction=False)
    cy = stats.chi2_contingency(t, correction=True)
    f = stats.fisher_exact(t)
    rr = relative_risk(t[0][0], t[0][0] + t[0][1], t[1][0], t[1][0] + t[1][1])
    rrci = rr.confidence_interval(0.95)
    orr = odds_ratio(t, kind="sample")
    orci = orr.confidence_interval(0.95)
    return {"t": t, "chi2": float(c.statistic), "p": float(c.pvalue), "chi2y": float(cy.statistic), "py": float(cy.pvalue),
            "fisher": float(f.pvalue), "rr": float(rr.relative_risk), "rrci": [float(rrci.low), float(rrci.high)],
            "or": float(orr.statistic), "orci": [float(orci.low), float(orci.high)]}
more["cont_aspirin"] = cont(ASP)
more["cont_small"] = cont(SMALL)
c3 = stats.chi2_contingency(R3, correction=False)
more["cont_r3"] = {"t": R3, "chi2": float(c3.statistic), "p": float(c3.pvalue), "df": int(c3.dof)}

TG_OJ = [[15.2, 21.5, 17.6, 9.7, 14.5, 10, 8.2, 9.4, 16.5, 9.7], [19.7, 23.3, 23.6, 26.4, 20, 25.2, 25.8, 21.2, 14.5, 27.3], [25.5, 26.4, 22.4, 24.5, 24.8, 30.9, 26.4, 27.3, 29.4, 23]]
TG_VC = [[4.2, 11.5, 7.3, 5.8, 6.4, 10, 11.2, 11.2, 5.2, 7], [16.5, 16.5, 15.2, 17.3, 22.5, 17.3, 13.6, 14.5, 18.8, 15.5], [23.6, 18.5, 33.9, 25.5, 26.4, 32.5, 26.7, 21.5, 23.3, 29.5]]
def anova2(cells):
    rows = []
    for i, r in enumerate(cells):
        for j, c in enumerate(r):
            for v in c:
                rows.append({"y": v, "r": str(i), "c": str(j)})
    df = pd.DataFrame(rows)
    m = smf.ols("y ~ C(r, Sum) * C(c, Sum)", data=df).fit()
    a = sm.stats.anova_lm(m, typ=3)
    return {"cells": cells, "inter": [float(a.loc["C(r, Sum):C(c, Sum)", "F"]), float(a.loc["C(r, Sum):C(c, Sum)", "PR(>F)"]), float(a.loc["C(r, Sum):C(c, Sum)", "sum_sq"])],
            "row": [float(a.loc["C(r, Sum)", "F"]), float(a.loc["C(r, Sum)", "PR(>F)"]), float(a.loc["C(r, Sum)", "sum_sq"])],
            "col": [float(a.loc["C(c, Sum)", "F"]), float(a.loc["C(c, Sum)", "PR(>F)"]), float(a.loc["C(c, Sum)", "sum_sq"])],
            "res": [float(a.loc["Residual", "sum_sq"]), float(a.loc["Residual", "df"])]}
tooth = [[TG_OJ[i], TG_VC[i]] for i in range(3)]
more["anova2_tooth"] = anova2(tooth)
# Šídák comparisons within each row (pooled MS residual)
r2 = more["anova2_tooth"]; msr = r2["res"][0] / r2["res"][1]; dfr = r2["res"][1]
sid = []
for i in range(3):
    d = np.mean(TG_OJ[i]) - np.mean(TG_VC[i]); se = np.sqrt(msr * (1 / 10 + 1 / 10)); t = d / se
    p = 2 * stats.t.sf(abs(t), dfr); sid.append({"diff": float(d), "p": float(1 - (1 - p) ** 3)})
more["anova2_tooth"]["sidak"] = sid
unb = [[[5.1, 6.2, 5.8], [7.9, 8.4]], [[6.0, 6.6, 7.1, 6.3], [9.8, 10.4, 9.9]], [[5.5, 4.9], [8.1, 8.8, 7.7]]]
more["anova2_unbalanced"] = anova2(unb)
three = [[[5.1, 6.2, 5.8], [7.9, 8.4, 8.0], [6.5, 6.9, 7.2]], [[6.0, 6.6, 7.1], [9.8, 10.4, 9.9], [7.0, 7.7, 7.1]]]
more["anova2_three"] = anova2(three)
msr3 = more["anova2_three"]["res"][0] / more["anova2_three"]["res"][1]; df3 = more["anova2_three"]["res"][1]
tk = []
for i in range(2):
    for a in range(3):
        for b in range(a + 1, 3):
            d = np.mean(three[i][a]) - np.mean(three[i][b]); q = abs(d) / np.sqrt(msr3 / 2 * (2 / 3))
            tk.append(float(stats.studentized_range.sf(q, 3, df3)))
more["anova2_three"]["tukey"] = tk
# single value per cell: additive model
single = [[[5.1], [7.9], [6.6]], [[6.0], [9.8], [7.2]], [[5.5], [8.1], [6.1]], [[6.4], [8.8], [7.5]]]
rows_ = [{"y": c[0], "r": str(i), "c": str(j)} for i, r in enumerate(single) for j, c in enumerate(r)]
ma = smf.ols("y ~ C(r, Sum) + C(c, Sum)", data=pd.DataFrame(rows_)).fit(); aa = sm.stats.anova_lm(ma, typ=3)
more["anova2_single"] = {"cells": single, "row": [float(aa.loc["C(r, Sum)", "F"]), float(aa.loc["C(r, Sum)", "PR(>F)"])], "col": [float(aa.loc["C(c, Sum)", "F"]), float(aa.loc["C(c, Sum)", "PR(>F)"])]}

MT = [([12.1, 13.4, 11.8, 12.9], [15.3, 16.1, 14.8, 15.9]), ([8.2, 9.1, 7.7, 8.8], [8.9, 9.5, 8.1, 9.0]), ([20.1, 22.4, 19.8, 21.5], [25.2, 27.0, 24.1, 26.3]),
      ([5.5, 6.1, 5.2, 5.9], [5.7, 6.0, 5.4, 6.2]), ([30.2, 28.9, 31.5, 29.7], [33.1, 34.0, 32.2, 33.8]), ([1.1, 1.4, 0.9, 1.3], [1.6, 1.9, 1.5, 1.8])]
ps = [float(stats.ttest_ind(a, b).pvalue) for a, b in MT]
hs = multipletests(ps, alpha=0.05, method="holm-sidak")
bky = multipletests(ps, alpha=0.01, method="fdr_tsbky")
more["multi_t"] = {"rows": [[a, b] for a, b in MT], "p": ps, "holm": hs[1].tolist(), "holmRej": [bool(x) for x in hs[0]], "q": bky[1].tolist(), "disc": [bool(x) for x in bky[0]]}

WT = [[21.3, 19.8, 22.6, 20.4, 21.9], [18.2, 17.5, 19.1, 16.8, 18.7], [24.1, 22.9, 25.3, 23.6, 24.8]]
KO = [[26.1, 24.7, 27.3, 25.2, 26.8], [22.4, 21.9, 23.6, 20.8, 22.9], [29.8, 28.2, 30.4, 29.1, 31.0]]
def nested(groups):
    rows = []
    sid = 0
    for g, subs in enumerate(groups):
        for sub in subs:
            for v in sub:
                rows.append({"y": v, "g": str(g), "s": f"s{sid}"})
            sid += 1
    df = pd.DataFrame(rows)
    m = smf.mixedlm("y ~ C(g)", df, groups=df["s"]).fit(reml=True)
    names = [n for n in m.fe_params.index if n.startswith("C(g)")]
    return {"groups": groups, "diff": [float(m.fe_params[n]) for n in names], "se": [float(m.bse_fe[n]) for n in names],
            "sigma2": float(m.scale), "subj2": float(m.cov_re.iloc[0, 0])}
more["nested_bal"] = nested([WT, KO])
more["nested_unb"] = nested([[[5.1, 5.6, 4.9], [6.3, 6.0], [5.4, 5.9, 5.2, 5.7]], [[7.2, 6.8, 7.5], [8.1, 7.6, 7.9], [6.9, 7.3]], [[6.0, 6.4], [5.8, 6.1, 6.3], [6.6, 6.2, 6.9]]])
out["more"] = more


# Summary data (mean, SD, n) as copied from a paper: t tests straight from the summaries.
SUMM = {"m1": 15.2, "s1": 3.1, "n1": 8, "m2": 19.85, "s2": 4.4, "n2": 11}
summ = {"input": SUMM}
for name, eq in (("pooled", True), ("welch", False)):
    r = stats.ttest_ind_from_stats(SUMM["m1"], SUMM["s1"], SUMM["n1"], SUMM["m2"], SUMM["s2"], SUMM["n2"], equal_var=eq)
    summ[name] = {"t": r.statistic, "p": r.pvalue}
# One-way ANOVA from means, SDs and n.
GS = [(10.0, 2.0, 5), (12.5, 2.5, 6), (15.1, 3.2, 4)]
N = sum(n for _, _, n in GS); grand = sum(m * n for m, _, n in GS) / N
ssb = sum(n * (m - grand) ** 2 for m, _, n in GS); ssw = sum((n - 1) * s ** 2 for _, s, n in GS)
dfb, dfw = len(GS) - 1, N - len(GS)
F = (ssb / dfb) / (ssw / dfw)
summ["anova"] = {"groups": GS, "F": F, "p": stats.f.sf(F, dfb, dfw), "dfb": dfb, "dfw": dfw}
out["summary"] = summ

# Multiple comparisons after one-way ANOVA (UNEQUAL groups): raw t tests on the pooled
# residual variance, then statsmodels' adjustments; Dunnett from scipy.stats.dunnett.
from statsmodels.stats.multitest import multipletests
def posthoc(groups):
    k = len(groups); N = sum(len(g) for g in groups); dfw = N - k
    msw = sum(((np.array(g) - np.mean(g)) ** 2).sum() for g in groups) / dfw
    pairs = [(i, j) for i in range(k) for j in range(i + 1, k)]
    def tp(i, j):
        se = np.sqrt(msw * (1 / len(groups[i]) + 1 / len(groups[j])))
        t = (np.mean(groups[i]) - np.mean(groups[j])) / se
        return t, 2 * stats.t.sf(abs(t), dfw), se
    raw = [tp(i, j) for i, j in pairs]
    praw = [r[1] for r in raw]
    res = {"pairs": pairs, "raw": praw, "t": [abs(r[0]) for r in raw]}
    for name, meth in (("bonferroni", "bonferroni"), ("sidak", "sidak"), ("holm_sidak", "holm-sidak")):
        res[name] = list(multipletests(praw, method=meth)[1])
    m = len(pairs)
    tb = stats.t.ppf(1 - 0.05 / (2 * m), dfw)
    res["bonferroni_ci"] = [[(np.mean(groups[i]) - np.mean(groups[j])) - tb * r[2], (np.mean(groups[i]) - np.mean(groups[j])) + tb * r[2]] for (i, j), r in zip(pairs, raw)]
    d = stats.dunnett(*groups[1:], control=groups[0], random_state=1)
    dci = d.confidence_interval(0.95)
    # scipy.stats.dunnett integrates by quasi-Monte Carlo, which is noisy for tiny P values,
    # so P values also come from adaptive quadrature of the same distribution.
    from scipy import integrate
    n0 = len(groups[0]); lam = [np.sqrt(len(g) / (len(g) + n0)) for g in groups[1:]]
    def up_norm(c):
        def inner(w):
            pr = 1.0
            for l in lam:
                sd_ = np.sqrt(1 - l * l)
                pr *= stats.norm.cdf((c - l * w) / sd_) - stats.norm.cdf((-c - l * w) / sd_)
            return stats.norm.pdf(w) * (1 - pr)
        return integrate.quad(inner, -10, 10, epsabs=1e-15, limit=200)[0]
    dens = lambda s_: stats.chi.pdf(s_ * np.sqrt(dfw), dfw) * np.sqrt(dfw)
    pq = [integrate.quad(lambda s_: dens(s_) * up_norm(t * s_), 0, 8, epsabs=1e-15, limit=200)[0] for t in np.abs(d.statistic)]
    res["dunnett"] = {"p": pq, "p_scipy": list(d.pvalue), "t": list(np.abs(d.statistic)), "ciLow": list(dci.low), "ciHigh": list(dci.high)}
    return res
out["posthoc"] = {"unequal": posthoc(UNEQUAL), "plant": posthoc([PLANT["ctrl"], PLANT["trt1"], PLANT["trt2"]])}

# Repeated-measures one-way ANOVA: statsmodels AnovaRM (sphericity assumed), and the
# Geisser-Greenhouse epsilon from the eigenvalues of the orthonormal-contrast covariance.
import pandas as pd
from statsmodels.stats.anova import AnovaRM
RM = [[45, 50, 55, 61], [42, 42, 45, 49], [36, 41, 43, 47], [39, 35, 40, 46], [51, 55, 59, 60], [44, 49, 56, 58], [38, 41, 41, 45]]
df_rm = pd.DataFrame([{"subj": i, "cond": j, "y": v} for i, r in enumerate(RM) for j, v in enumerate(r)])
arm = AnovaRM(df_rm, "y", "subj", within=["cond"]).fit().anova_table
X = np.array(RM, float); kk = X.shape[1]
Q = np.linalg.qr(np.vstack([np.ones(kk), np.eye(kk)[:-1]]).T)[0][:, 1:]
lam = np.linalg.eigvalsh(Q.T @ np.cov(X, rowvar=False) @ Q)
eps = lam.sum() ** 2 / ((kk - 1) * (lam ** 2).sum())
Fv = float(arm["F Value"].iloc[0]); d1, d2 = float(arm["Num DF"].iloc[0]), float(arm["Den DF"].iloc[0])
out["rm"] = {"data": RM, "F": Fv, "dfn": d1, "dfd": d2, "p": float(arm["Pr > F"].iloc[0]), "epsilon": eps,
             "pGG": stats.f.sf(Fv, d1 * eps, d2 * eps)}

# Two-way ANOVA multiple comparisons and repeated measures.
# Ordinary: cells[row][col] with unequal n. Raw t tests use the residual mean square of the
# full OLS model; Tukey from scipy.stats.studentized_range; Dunnett by quadrature (as above);
# Bonferroni, Šídák and Holm-Šídák from statsmodels over the whole family.
import statsmodels.formula.api as smf
from statsmodels.stats.anova import anova_lm
TW = [[[23.1, 25.4, 22.8, 24.9], [28.3, 30.1, 27.6], [26.2, 24.8, 27.9, 25.5, 26.7]],
      [[21.5, 20.2, 22.9], [31.8, 33.4, 30.9, 32.2], [27.1, 28.8, 26.4]],
      [[19.8, 21.1, 20.4, 18.9], [34.6, 32.9, 35.8], [29.3, 30.6, 28.1, 31.0]]]
df_tw = pd.DataFrame([{"r": i, "c": j, "y": v} for i, row in enumerate(TW) for j, cell in enumerate(row) for v in cell])
fit_tw = smf.ols("y ~ C(r) * C(c)", df_tw).fit()
MSE, DFE = fit_tw.mse_resid, fit_tw.df_resid
cm = [[np.mean(c) for c in row] for row in TW]
cn = [[len(c) for c in row] for row in TW]
def adjust(diffs, ses, df, k):
    t = np.abs(np.array(diffs) / np.array(ses))
    praw = 2 * stats.t.sf(t, df)
    return {"diff": list(diffs), "se": list(ses), "raw": list(praw),
            "tukey": list(stats.studentized_range.sf(t * np.sqrt(2), k, df)),
            "bonferroni": list(multipletests(praw, method="bonferroni")[1]),
            "sidak": list(multipletests(praw, method="sidak")[1]),
            "holm_sidak": list(multipletests(praw, method="holm-sidak")[1])}
def dunnett_p(tvals, lam, df):
    from scipy import integrate
    def up_norm(c):
        def inner(w):
            pr = 1.0
            for l in lam:
                sd_ = np.sqrt(1 - l * l)
                pr *= stats.norm.cdf((c - l * w) / sd_) - stats.norm.cdf((-c - l * w) / sd_)
            return stats.norm.pdf(w) * (1 - pr)
        return integrate.quad(inner, -10, 10, epsabs=1e-15, limit=200)[0]
    dens = lambda s_: stats.chi.pdf(s_ * np.sqrt(df), df) * np.sqrt(df)
    return [integrate.quad(lambda s_: dens(s_) * up_norm(abs(t) * s_), 0, 8, epsabs=1e-15, limit=200)[0] for t in tvals]
R_, C_ = 3, 3
# Compare columns within each row (Tukey per row, k = 3; other tests over all 9 comparisons).
pairs3 = [(0, 1), (0, 2), (1, 2)]
wr = {"diff": [], "se": []}
for i in range(R_):
    for a, b in pairs3:
        wr["diff"].append(cm[i][a] - cm[i][b]); wr["se"].append(np.sqrt(MSE * (1 / cn[i][a] + 1 / cn[i][b])))
wr = adjust(wr["diff"], wr["se"], DFE, 3)
# Each column against the first column, within each row (Dunnett per row).
dn = []
for i in range(R_):
    ts = [(cm[i][j] - cm[i][0]) / np.sqrt(MSE * (1 / cn[i][j] + 1 / cn[i][0])) for j in (1, 2)]
    lam = [np.sqrt(cn[i][j] / (cn[i][j] + cn[i][0])) for j in (1, 2)]
    dn += dunnett_p(ts, lam, DFE)
# Main column effect: unweighted marginal means.
mc_diff, mc_se = [], []
for a, b in pairs3:
    mc_diff.append(np.mean([cm[i][a] for i in range(R_)]) - np.mean([cm[i][b] for i in range(R_)]))
    mc_se.append(np.sqrt(MSE * sum(1 / cn[i][a] + 1 / cn[i][b] for i in range(R_)) / R_ ** 2))
out["twoway"] = {"cells": TW, "mse": MSE, "dfe": DFE, "withinRows": wr, "dunnettRows": dn,
                 "mainCols": adjust(mc_diff, mc_se, DFE, 3)}

# Mixed (split-plot) design: MIX[group][subject][level]. Sequential OLS sums of squares
# with subjects nested in groups; the group effect is tested against subjects.
MIX = [[[10.2, 12.8, 15.1], [9.6, 11.9, 13.8], [11.4, 13.2, 16.9], [10.9, 12.1, 14.4]],
       [[12.3, 13.1, 13.9], [11.8, 12.2, 13.5], [13.4, 14.6, 15.2], [12.9, 13.0, 14.8], [11.1, 12.6, 13.0]],
       [[9.8, 14.9, 19.6], [10.5, 15.8, 20.3], [8.9, 13.7, 18.2]]]
df_mx = pd.DataFrame([{"g": g, "s": f"{g}-{k}", "w": l, "y": v} for g, grp in enumerate(MIX) for k, subj in enumerate(grp) for l, v in enumerate(subj)])
# Nested-model residual sums of squares (anova_lm's sequential table is unreliable here
# because subjects are nested in groups, which makes the design matrix rank-deficient).
fits = [smf.ols(f, df_mx).fit() for f in ("y ~ 1", "y ~ C(g)", "y ~ C(s)", "y ~ C(s) + C(w)", "y ~ C(s) + C(w) + C(g):C(w)")]
names = ["C(g)", "C(s)", "C(w)", "C(g):C(w)"]
SSd = {n: fits[i].ssr - fits[i + 1].ssr for i, n in enumerate(names)}
SSd["Residual"] = fits[-1].ssr
DFd = {n: fits[i].df_resid - fits[i + 1].df_resid for i, n in enumerate(names)}
DFd["Residual"] = fits[-1].df_resid
ss_ = lambda k: float(SSd[k]); dfv = lambda k: float(DFd[k])
msS, dfS = ss_("C(s)") / dfv("C(s)"), dfv("C(s)")
msE, dfE2 = ss_("Residual") / dfv("Residual"), dfv("Residual")
FB = ss_("C(g)") / dfv("C(g)") / msS
FW = ss_("C(w)") / dfv("C(w)") / msE
FBW = ss_("C(g):C(w)") / dfv("C(g):C(w)") / msE
# Pooled within-cell variance at each level, averaged over levels (for between-group comparisons).
L = 3
wcell = np.mean([sum(((np.array([s[l] for s in grp]) - np.mean([s[l] for s in grp])) ** 2).sum() for grp in MIX) / (sum(len(g) for g in MIX) - len(MIX)) for l in range(L)])
out["mixed"] = {"data": MIX, "ssB": ss_("C(g)"), "ssS": ss_("C(s)"), "ssW": ss_("C(w)"), "ssBW": ss_("C(g):C(w)"), "ssE": ss_("Residual"),
                "FB": FB, "pB": stats.f.sf(FB, dfv("C(g)"), dfS), "FW": FW, "pW": stats.f.sf(FW, dfv("C(w)"), dfE2),
                "FBW": FBW, "pBW": stats.f.sf(FBW, dfv("C(g):C(w)"), dfE2), "msS": msS, "msE": msE, "dfE": dfE2, "withinCellMS": wcell}
# Within-subject comparisons (levels within each group): SE from the residual mean square.
mix_d, mix_se = [], []
for g, grp in enumerate(MIX):
    m = np.mean(grp, axis=0)
    for a, b in pairs3:
        mix_d.append(m[a] - m[b]); mix_se.append(np.sqrt(2 * msE / len(grp)))
out["mixed"]["withinGroups"] = adjust(mix_d, mix_se, dfE2, 3)

# Both factors repeated: BOTH[subject][row][col]; statsmodels AnovaRM with two within factors.
BOTH = [[[5.1, 6.3, 7.9], [4.8, 7.2, 9.4]], [[4.6, 5.9, 7.1], [4.9, 6.8, 8.8]], [[5.8, 6.4, 8.3], [5.2, 7.9, 10.1]],
        [[4.9, 6.1, 7.4], [4.4, 6.6, 9.0]], [[5.5, 7.0, 8.0], [5.6, 7.7, 9.9]]]
df_b = pd.DataFrame([{"s": k, "A": i, "B": j, "y": v} for k, sub in enumerate(BOTH) for i, row in enumerate(sub) for j, v in enumerate(row)])
ab = AnovaRM(df_b, "y", "s", within=["A", "B"]).fit().anova_table
gv = lambda k, c: float(ab.loc[k, c])
b_d, b_p = [], []
for i in range(2):
    for a, b in pairs3:
        d = [sub[i][a] - sub[i][b] for sub in BOTH]
        b_d.append(np.mean(d)); b_p.append(stats.ttest_rel([sub[i][a] for sub in BOTH], [sub[i][b] for sub in BOTH]).pvalue)
out["bothrm"] = {"data": BOTH,
                 "A": {"F": gv("A", "F Value"), "p": gv("A", "Pr > F"), "dfd": gv("A", "Den DF")},
                 "B": {"F": gv("B", "F Value"), "p": gv("B", "Pr > F"), "dfd": gv("B", "Den DF")},
                 "AB": {"F": gv("A:B", "F Value"), "p": gv("A:B", "Pr > F"), "dfd": gv("A:B", "Den DF")},
                 "withinRows": {"diff": b_d, "raw": b_p, "bonferroni": list(multipletests(b_p, method="bonferroni")[1])}}

# One-sample tests, ANOVA without equal variances, Games-Howell, Dunnett T3, histogram counts.
from statsmodels.stats.oneway import anova_oneway
ONE = [98.2, 101.5, 97.1, 103.8, 99.4, 104.2, 100.9, 96.7, 102.3, 105.1, 99.8]
t1 = stats.ttest_1samp(ONE, 100)
ci1 = t1.confidence_interval(0.95)
w1 = stats.wilcoxon(np.array(ONE) - 100, method="exact")
xs_ = np.array(ONE) - 100
out["onesample"] = {"x": ONE, "mu": 100, "t": float(t1.statistic), "df": float(t1.df), "p": float(t1.pvalue),
                    "ciLow": float(ci1.low) - 100, "ciHigh": float(ci1.high) - 100,
                    "wilcoxonP": float(w1.pvalue), "Tplus": float(stats.rankdata(np.abs(xs_))[xs_ > 0].sum())}
HET = [[12.1, 13.4, 11.8, 12.9, 14.2],
       [15.3, 19.1, 11.8, 21.9, 17.2, 9.4, 15.0],
       [13.0, 12.6, 13.9, 12.7],
       [18.4, 27.1, 13.0, 22.2, 10.7, 25.9]]
wa = anova_oneway(HET, use_var="unequal")
bf = anova_oneway(HET, use_var="bf")
k_ = len(HET); pairs_ = [(i, j) for i in range(k_) for j in range(i + 1, k_)]
gh = {"diff": [], "se": [], "df": [], "p": [], "t3p": []}
for i, j in pairs_:
    a, b = np.array(HET[i]), np.array(HET[j])
    va, vb = a.var(ddof=1) / len(a), b.var(ddof=1) / len(b)
    se = np.sqrt(va + vb); df = (va + vb) ** 2 / (va ** 2 / (len(a) - 1) + vb ** 2 / (len(b) - 1))
    t = abs(a.mean() - b.mean()) / se
    gh["diff"].append(a.mean() - b.mean()); gh["se"].append(se); gh["df"].append(df)
    gh["p"].append(float(stats.studentized_range.sf(t * np.sqrt(2), k_, df)))
    # Dunnett T3: studentized maximum modulus for m independent comparisons.
    from scipy import integrate
    m_ = len(pairs_)
    dens = lambda s_: stats.chi.pdf(s_ * np.sqrt(df), df) * np.sqrt(df)
    gh["t3p"].append(integrate.quad(lambda s_: dens(s_) * (1 - (2 * stats.norm.cdf(t * s_) - 1) ** m_), 0, 10, epsabs=1e-14, limit=200)[0])
out["unequalvar"] = {"groups": HET, "welch": {"F": float(wa.statistic), "dfn": float(wa.df[0]), "dfd": float(wa.df[1]), "p": float(wa.pvalue)},
                     # statsmodels' "bf" uses Mehrotra's (1997) numerator df; Brown and Forsythe (1974) used k - 1.
                     "bf": {"F": float(bf.statistic), "dfn": k_ - 1, "dfd": float(bf.df[1]), "p": float(stats.f.sf(bf.statistic, k_ - 1, bf.df[1]))},
                     "gamesHowell": gh}
HIST = [2.3, 4.1, 4.4, 5.0, 5.5, 5.9, 6.0, 6.1, 7.4, 7.5, 8.8, 9.9, 10.0, 12.6]
out["histogram"] = {"x": HIST, "edges": [2, 4, 6, 8, 10, 12, 14], "counts": [int(c) for c in np.histogram(HIST, bins=[2, 4, 6, 8, 10, 12, 14])[0]]}

# Global fits with shared parameters (scipy.optimize.least_squares), extra sum-of-squares
# F test and AICc, for two dose-response curves.
from scipy.optimize import least_squares
GX = [-9, -8.5, -8, -7.5, -7, -6.5, -6, -5.5, -5]
GA = [2.1, 4.8, 11.5, 27.9, 52.3, 75.6, 90.2, 96.1, 99.4]
GB = [1.2, 2.9, 6.1, 14.8, 31.6, 55.9, 77.3, 91.8, 97.5]
def ag4(x, p): return p[0] + (p[1] - p[0]) / (1 + 10 ** ((p[2] - np.asarray(x)) * p[3]))
def gfit(shared):
    # theta layout: shared params once, others per data set.
    idx = [[0] * 4, [0] * 4]; k = 0
    for j in range(4):
        if shared[j]: idx[0][j] = idx[1][j] = k; k += 1
        else: idx[0][j] = k; idx[1][j] = k + 1; k += 2
    th0 = np.zeros(k)
    init = [[0, 100, -7, 1], [0, 100, -6.6, 1]]
    for d in (0, 1):
        for j in range(4): th0[idx[d][j]] = init[d][j]
    def res(th):
        pa = [th[i] for i in idx[0]]; pb = [th[i] for i in idx[1]]
        return np.concatenate([np.array(GA) - ag4(GX, pa), np.array(GB) - ag4(GX, pb)])
    r = least_squares(res, th0, xtol=1e-15, ftol=1e-15, gtol=1e-15, max_nfev=20000)
    return float((r.fun ** 2).sum()), 2 * len(GX) - k, k
def cmp(simple, cx):
    s1, d1, k1 = simple; s2, d2, k2 = cx
    F = ((s1 - s2) / (d1 - d2)) / (s2 / d2)
    n = 2 * len(GX)
    a = lambda ss, k: n * np.log(ss / n) + 2 * (k + 1) + 2 * (k + 1) * (k + 2) / (n - k - 2)
    return {"ssSimple": s1, "ssComplex": s2, "dfn": d1 - d2, "dfd": d2, "F": F, "p": float(stats.f.sf(F, d1 - d2, d2)),
            "aiccSimple": a(s1, k1), "aiccComplex": a(s2, k2)}
sep = gfit([False] * 4)
out["globalfit"] = {"x": GX, "a": GA, "b": GB,
                    "sharedLogEC50": cmp(gfit([False, False, True, False]), sep),
                    "oneCurve": cmp(gfit([True] * 4), sep)}

# Comparing regression lines (ANCOVA) with statsmodels: equal slopes, then equal intercepts.
RX = [1, 2, 3, 4, 5, 6, 7, 8]
RA = [2.1, 3.9, 6.2, 7.8, 10.1, 12.2, 13.8, 16.1]
RB = [3.0, 4.6, 6.9, 8.3, 10.8, 12.5, 14.9, 16.6]
RC = [1.0, 3.4, 4.6, 7.1, 8.4, 10.9, 12.6, 14.2]
dfr = pd.DataFrame([{"x": x, "y": v, "g": g} for g, ys in enumerate([RA, RB, RC]) for x, v in zip(RX, ys)])
m_sep = smf.ols("y ~ x * C(g)", dfr).fit(); m_par = smf.ols("y ~ x + C(g)", dfr).fit(); m_one = smf.ols("y ~ x", dfr).fit()
cs = anova_lm(m_par, m_sep); ci_ = anova_lm(m_one, m_par)
out["regcompare"] = {"x": RX, "sets": [RA, RB, RC],
                     "slopesF": float(cs["F"].iloc[1]), "slopesP": float(cs["Pr(>F)"].iloc[1]),
                     "interceptsF": float(ci_["F"].iloc[1]), "interceptsP": float(ci_["Pr(>F)"].iloc[1]),
                     "pooledSlope": float(m_par.params["x"])}

# Hazard ratio: log-rank observed/expected and the Mantel-Haenszel (O−E)/V estimate,
# computed from scratch at each distinct event time.
SA = [(6, 1), (6, 1), (6, 1), (7, 1), (10, 1), (13, 1), (16, 1), (22, 1), (23, 1), (6, 0), (9, 0), (10, 0), (11, 0), (17, 0), (19, 0), (20, 0), (25, 0), (32, 0), (32, 0), (34, 0), (35, 0)]
SB = [(1, 1), (1, 1), (2, 1), (2, 1), (3, 1), (4, 1), (4, 1), (5, 1), (5, 1), (8, 1), (8, 1), (8, 1), (8, 1), (11, 1), (11, 1), (12, 1), (12, 1), (15, 1), (17, 1), (22, 1), (23, 1)]
times = sorted({t for t, e in SA + SB if e})
O = [0.0, 0.0]; E = [0.0, 0.0]; V = 0.0
for t in times:
    n1 = sum(1 for tt, _ in SA if tt >= t); n2 = sum(1 for tt, _ in SB if tt >= t)
    d1 = sum(1 for tt, e in SA if tt == t and e); d2 = sum(1 for tt, e in SB if tt == t and e)
    N = n1 + n2; D = d1 + d2
    O[0] += d1; O[1] += d2; E[0] += D * n1 / N; E[1] += D * n2 / N
    if N > 1: V += D * (N - D) * n1 * n2 / (N * N * (N - 1))
L = (O[0] - E[0]) / V
z = stats.norm.ppf(0.975)
lr = (O[0] / E[0]) / (O[1] / E[1])
out["hazard"] = {"a": SA, "b": SB, "mh": float(np.exp(L)), "mhLow": float(np.exp(L - z / np.sqrt(V))), "mhHigh": float(np.exp(L + z / np.sqrt(V))),
                 "logrank": lr, "lrLow": float(np.exp(np.log(lr) - z * np.sqrt(1 / E[0] + 1 / E[1]))), "lrHigh": float(np.exp(np.log(lr) + z * np.sqrt(1 / E[0] + 1 / E[1])))}


# ---- v0.17: Grubbs (NIST e-Handbook 1.3.5.17), ROC (Hanley & McNeil 1982), Bland-Altman (1986)
GR = [2.1, 2.6, 2.4, 2.5, 2.3, 2.1, 2.3, 2.6, 8.2, 3.4]
def grubbs_steps(x, alpha=0.05):
    x = list(x); steps = []
    while len(x) >= 3:
        n = len(x); m = np.mean(x); s = np.std(x, ddof=1)
        k = int(np.argmax(np.abs(np.array(x) - m))); G = abs(x[k] - m) / s
        tc = stats.t.ppf(1 - alpha / (2 * n), n - 2)
        crit = (n - 1) / np.sqrt(n) * np.sqrt(tc**2 / (n - 2 + tc**2))
        tG = np.sqrt(n * (n - 2) * G**2 / ((n - 1)**2 - n * G**2))
        p = min(1.0, 2 * n * stats.t.sf(tG, n - 2))
        steps.append({"value": x[k], "G": float(G), "critical": float(crit), "p": float(p)})
        if G <= crit: break
        x.pop(k)
    return steps
RC = [0.8, 1.1, 1.3, 1.4, 1.9, 2.0, 2.2, 2.4, 2.9, 3.1]
RP = [1.9, 2.5, 2.8, 3.3, 3.5, 3.6, 4.0, 4.4, 5.1, 2.2, 1.2]
U = stats.mannwhitneyu(RP, RC).statistic; A = U / (len(RC) * len(RP))
Q1 = A / (2 - A); Q2 = 2 * A * A / (1 + A); n0, n1 = len(RC), len(RP)
SE = np.sqrt((A * (1 - A) + (n1 - 1) * (Q1 - A * A) + (n0 - 1) * (Q2 - A * A)) / (n0 * n1))
cp = stats.binomtest(7, 11).proportion_ci(confidence_level=0.95, method="exact")
BA_A = [102, 98, 110, 95, 120, 87, 105, 99, 113, 91]
BA_B = [100, 101, 104, 96, 115, 90, 103, 95, 110, 94]
d = np.array(BA_A) - np.array(BA_B); bias = d.mean(); sdd = d.std(ddof=1)
h = stats.t.ppf(0.975, len(d) - 1) * sdd / np.sqrt(len(d))
out["extras"] = {"grubbs": {"x": GR, "steps": grubbs_steps(GR)},
                 "roc": {"controls": RC, "patients": RP, "auc": float(A), "se": float(SE), "p": float(2 * stats.norm.sf(abs((A - 0.5) / SE)))},
                 "cp": {"k": 7, "n": 11, "low": float(cp.low), "high": float(cp.high)},
                 "ba": {"a": BA_A, "b": BA_B, "bias": float(bias), "sd": float(sdd),
                        "loa": [float(bias - stats.norm.ppf(0.975) * sdd), float(bias + stats.norm.ppf(0.975) * sdd)],
                        "biasCI": [float(bias - h), float(bias + h)]}}


# ---- contingency extras: McNemar (statsmodels), Cochran-Armitage trend, diagnostic CIs, goodness of fit
from statsmodels.stats.contingency_tables import mcnemar as sm_mcnemar, Table as SmTable
MC = [[59, 6], [16, 80]]
mc_c = sm_mcnemar(MC, exact=False, correction=True); mc_e = sm_mcnemar(MC, exact=True)
TR = [[10, 90], [15, 85], [22, 78], [30, 70]]
tr_tab = SmTable(np.array(TR, float))
oa = tr_tab.test_ordinal_association(row_scores=np.arange(1, 5), col_scores=np.array([0, 1]))
Ntr = float(np.sum(TR))
ca_chi2 = float(oa.zscore**2 * Ntr / (Ntr - 1))  # Cochran-Armitage = linear-by-linear × N/(N−1)
DG = [[45, 15], [5, 135]]
def cp_ci(k, n):
    c = stats.binomtest(k, n).proportion_ci(confidence_level=0.95, method="exact"); return [float(c.low), float(c.high)]
GOF_O = [18, 55, 27]; GOF_E = [25, 50, 25]
g = stats.chisquare(GOF_O, f_exp=np.array(GOF_E) * sum(GOF_O) / sum(GOF_E))
out["contextra"] = {"mc": MC, "mcChi2": float(mc_c.statistic), "mcP": float(mc_c.pvalue), "mcExactP": float(mc_e.pvalue),
                    "tr": TR, "trChi2": ca_chi2, "trP": float(stats.chi2.sf(ca_chi2, 1)),
                    "dg": DG, "sens": cp_ci(45, 50), "spec": cp_ci(135, 150), "ppv": cp_ci(45, 60), "npv": cp_ci(135, 140),
                    "gofO": GOF_O, "gofE": GOF_E, "gofChi2": float(g.statistic), "gofP": float(g.pvalue)}

# Violin plots: Gaussian kernel density with Silverman's bandwidth.
_kd = stats.gaussian_kde(PLANT["trt1"], bw_method="silverman")
_kx = [3.0, 3.59, 4.2, 4.69, 5.5, 6.03, 7.0]
out["kde"] = {"values": PLANT["trt1"], "x": _kx, "bw": float(np.sqrt(_kd.covariance[0, 0])), "density": [float(v) for v in _kd(_kx)]}

# Confidence band of a fitted curve: delta method, t(0.975, df) * sqrt(g' C g), with C the
# curve_fit covariance and g the analytic gradient of the curve at x.
def _band(grad, x, cov, df):
    g = np.array(grad(x))
    return float(stats.t.ppf(0.975, df) * np.sqrt(g @ cov @ g))
def _g4(x, b=p4[0], t=p4[1], l=p4[2], h=p4[3]):
    e = 10 ** ((l - x) * h); d = 1 + e
    return [1 - 1 / d, 1 / d, -(t - b) * e * np.log(10) * h / d ** 2, -(t - b) * e * np.log(10) * (l - x) / d ** 2]
def _gd(x, y0=pd_[0], pl=pd_[1], k=pd_[2]):
    e = np.exp(-k * x)
    return [e, 1 - e, -(y0 - pl) * x * e]
_bx4 = [-10.0, -8.5, -7.3, -6.0, -5.0]
_bxd = [0.0, 2.5, 7.0, 20.0, 25.0]
out["fitBand"] = {
    "fit4": {"x": _bx4, "half": [_band(_g4, x, c4, len(fx) - 4) for x in _bx4]},
    "decay": {"x": _bxd, "half": [_band(_gd, x, cd_, len(EX) - 3) for x in _bxd]},
}


# ---- runs test (exact, by enumeration), log-rank test for trend (Collett 2015, 2.6), row statistics
import itertools
def runs_count(seq):
    return 1 + sum(1 for a, b in zip(seq, seq[1:]) if a != b)
RUN_RES = [0.3, 0.5, -0.2, -0.4, -0.1, 0.2, 0.6, 0.4, -0.3, -0.5, -0.2, 0.1, 0.3]
signs = [r > 0 for r in RUN_RES]
n1 = sum(signs); nn = len(signs); R0 = runs_count(signs)
cnt = tot = 0
for pos in itertools.combinations(range(nn), n1):
    seq = [False] * nn
    for i in pos: seq[i] = True
    tot += 1; cnt += runs_count(seq) <= R0
# log-rank trend: three ordered groups
LT = [[(4, 1), (7, 1), (9, 0), (12, 1), (15, 0), (20, 1), (24, 0), (30, 0)],
      [(3, 1), (5, 1), (6, 1), (10, 0), (11, 1), (16, 1), (19, 0), (22, 1)],
      [(1, 1), (2, 1), (2, 1), (4, 1), (6, 0), (8, 1), (9, 1), (13, 1)]]
times = sorted({t for g in LT for t, e in g if e})
k = len(LT); U = np.zeros(k); V = np.zeros((k, k))
for t in times:
    n = np.array([sum(1 for tt, _ in g if tt >= t) for g in LT], float)
    d = np.array([sum(1 for tt, e in g if tt == t and e) for g in LT], float)
    N = n.sum(); D = d.sum()
    U += d - D * n / N
    if N > 1:
        f = D * (N - D) / (N * N * (N - 1))
        V += f * (np.diag(n * N) - np.outer(n, n))
w = np.arange(1, k + 1, dtype=float)
lt_chi2 = float((w @ U) ** 2 / (w @ V @ w))
RS = [[1.0, 2.0, 4.5], [3.2, None, 2.8], [5.0, 6.5, 7.1, 6.0]]
rs = [{"mean": float(np.mean([v for v in r if v is not None])), "sd": float(np.std([v for v in r if v is not None], ddof=1)),
       "n": len([v for v in r if v is not None])} for r in RS]
out["more2"] = {"runsRes": RUN_RES, "runs": R0, "runsP": cnt / tot,
                "lt": LT, "ltChi2": lt_chi2, "ltP": float(stats.chi2.sf(lt_chi2, 1)), "rows": RS, "rowStats": rs}


# ---- Geisser-Greenhouse epsilon for two-way RM, by the double-centred covariance route (Greenhouse & Geisser 1959)
def gg_dc(S):
    S = np.asarray(S); k = S.shape[0]
    rm = S.mean(axis=1); D = S - rm[:, None] - rm[None, :] + rm.mean()
    return float(np.trace(D) ** 2 / ((k - 1) * np.sum(D * D)))
Bn = np.array(BOTH)  # subject x row x col
gg_col = gg_dc(np.cov(Bn.mean(axis=1), rowvar=False))
gg_int = gg_dc(np.cov(Bn[:, 0, :] - Bn[:, 1, :], rowvar=False))  # two rows: interaction = column pattern of row differences
pooled = sum((len(g) - 1) * np.cov(np.array(g), rowvar=False) for g in MIX) / sum(len(g) - 1 for g in MIX)
gg_mix = gg_dc(pooled)
out["gg2"] = {"bothCol": gg_col, "bothInt": gg_int, "mixed": gg_mix}


# ---- multiple linear regression and logistic regression (statsmodels OLS / Logit)
rng_mr = np.random.default_rng(42)
MR_X = np.round(rng_mr.normal(size=(30, 3)) * [2.0, 1.0, 5.0] + [10, 3, 50], 2)
MR_Y = np.round(1.5 + 0.8 * MR_X[:, 0] - 1.2 * MR_X[:, 1] + 0.05 * MR_X[:, 2] + rng_mr.normal(scale=1.0, size=30), 2)
mr = sm.OLS(MR_Y, sm.add_constant(MR_X)).fit()
from statsmodels.stats.outliers_influence import variance_inflation_factor
Xc = sm.add_constant(MR_X)
LG_X = np.round(rng_mr.normal(size=(60, 2)) * [1.0, 10.0] + [0, 40], 2)
eta = -3 + 1.1 * LG_X[:, 0] + 0.07 * LG_X[:, 1]
LG_Y = (rng_mr.uniform(size=60) < 1 / (1 + np.exp(-eta))).astype(int)
lg = sm.Logit(LG_Y, sm.add_constant(LG_X)).fit(disp=0)
out["multireg"] = {"x": MR_X.tolist(), "y": MR_Y.tolist(), "beta": mr.params.tolist(), "se": mr.bse.tolist(), "p": mr.pvalues.tolist(),
                   "ciLow": mr.conf_int()[:, 0].tolist(), "r2": float(mr.rsquared), "adjR2": float(mr.rsquared_adj), "F": float(mr.fvalue), "Fp": float(mr.f_pvalue),
                   "vif": [float(variance_inflation_factor(Xc, j)) for j in range(1, 4)]}
out["logistic"] = {"x": LG_X.tolist(), "y": LG_Y.tolist(), "beta": lg.params.tolist(), "se": lg.bse.tolist(), "p": lg.pvalues.tolist(),
                   "llf": float(lg.llf), "llnull": float(lg.llnull), "lr": float(lg.llr), "lrp": float(lg.llr_pvalue), "r2": float(lg.prsquared), "aic": float(lg.aic)}


# ---- PCA (numpy eigh of the correlation matrix) and Deming regression (scipy.odr for the fit; jackknife SE)
PC = MR_X.copy()
Rm = np.corrcoef(PC, rowvar=False); ev, evec = np.linalg.eigh(Rm); o = np.argsort(ev)[::-1]; ev = ev[o]; evec = evec[:, o]
DX = [2.1, 3.4, 4.0, 5.6, 6.1, 7.7, 8.2, 9.9, 11.3, 12.0, 13.6, 15.2]
DY = [2.4, 3.1, 4.5, 5.2, 6.8, 7.4, 8.9, 9.5, 11.9, 12.4, 13.1, 16.0]
def dem(x, y):
    # Deming with lambda = 1 is orthogonal regression: minimize perpendicular squared distances.
    # (scipy.odr stops about 1e-5 short of the optimum here, so minimize directly.)
    x = np.asarray(x); y = np.asarray(y)
    def perp(b):
        a = y.mean() - b * x.mean(); return ((y - a - b * x) ** 2 / (1 + b * b)).sum()
    from scipy.optimize import minimize_scalar
    b = minimize_scalar(perp, bracket=(0.5, 2.0), tol=1e-14).x
    return [b, y.mean() - b * x.mean()]
db = dem(DX, DY)
jk = np.array([dem(np.delete(DX, i), np.delete(DY, i)) for i in range(len(DX))])
nD = len(DX)
jse = np.sqrt((nD - 1) / nD * ((jk - jk.mean(axis=0)) ** 2).sum(axis=0))
out["pca"] = {"x": PC.tolist(), "eig": ev.tolist(), "absVec": np.abs(evec).tolist()}
out["deming"] = {"x": DX, "y": DY, "slope": float(db[0]), "intercept": float(db[1]), "slopeSE": float(jse[0]), "interceptSE": float(jse[1])}


# ---- Cox proportional hazards (statsmodels PHReg, Breslow ties)
from statsmodels.duration.hazard_regression import PHReg
rng_c = np.random.default_rng(7)
CX = np.column_stack([rng_c.integers(0, 2, 50), np.round(rng_c.normal(60, 8, 50), 1)])
lam = np.exp(0.7 * CX[:, 0] + 0.03 * (CX[:, 1] - 60)) * 0.05
ct = np.round(rng_c.exponential(1 / lam), 0) + 1
cens = np.round(rng_c.uniform(5, 60, 50), 0)
CT = np.minimum(ct, cens); CE = (ct <= cens).astype(int)
ph = PHReg(CT, CX, status=CE, ties="breslow").fit()
out["cox"] = {"time": CT.tolist(), "event": CE.tolist(), "x": CX.tolist(), "beta": ph.params.tolist(), "se": ph.bse.tolist(),
              "p": ph.pvalues.tolist(), "llf": float(ph.llf)}


# ---- three-way ANOVA, Type III with sum coding (statsmodels), unbalanced
rng3 = np.random.default_rng(11)
rows3 = []
for a in range(2):
    for b in range(3):
        for c in range(2):
            for k in range(3 + (a + b + c) % 2):
                rows3.append({"a": a, "b": b, "c": c, "y": float(np.round(10 + 2 * a + b - 1.5 * c + 0.8 * a * c + rng3.normal(0, 1.2), 2))})
d3 = pd.DataFrame(rows3)
m3 = smf.ols("y ~ C(a, Sum) * C(b, Sum) * C(c, Sum)", d3).fit()
t3 = sm.stats.anova_lm(m3, typ=3)
cells3 = [[[[r["y"] for r in rows3 if r["a"] == a and r["b"] == b and r["c"] == c] for c in range(2)] for b in range(3)] for a in range(2)]
order3 = ["C(a, Sum)", "C(b, Sum)", "C(c, Sum)", "C(a, Sum):C(b, Sum)", "C(a, Sum):C(c, Sum)", "C(b, Sum):C(c, Sum)", "C(a, Sum):C(b, Sum):C(c, Sum)", "Residual"]
out["anova3"] = {"cells": cells3, "ss": [float(t3.loc[k, "sum_sq"]) for k in order3], "F": [float(t3.loc[k, "F"]) for k in order3[:-1]], "p": [float(t3.loc[k, "PR(>F)"]) for k in order3[:-1]]}


# ---- mixed-effects one-way repeated measures with missing values (statsmodels MixedLM, REML)
MXR = [[12.1, 14.3, 15.0, 17.2], [10.4, None, 13.1, 14.9], [11.8, 13.0, 14.4, None], [13.5, 15.9, None, 18.8],
       [9.9, 12.2, 12.6, 14.1], [12.7, None, 15.3, 17.0], [11.2, 12.9, 14.0, 15.5], [10.8, 13.4, 13.9, 16.2]]
recs = [{"s": i, "t": j, "y": v} for i, r in enumerate(MXR) for j, v in enumerate(r) if v is not None]
dm = pd.DataFrame(recs)
Xm = pd.get_dummies(dm["t"]).astype(float).values
mm = sm.MixedLM(dm["y"].values, Xm, groups=dm["s"].values).fit(reml=True, method="lbfgs")
kk = Xm.shape[1]; b = np.asarray(mm.fe_params); C = np.asarray(mm.cov_params())[:kk, :kk]
L = np.zeros((kk - 1, kk)); L[:, 0] = -1
for i in range(kk - 1): L[i, i + 1] = 1
W = float((L @ b) @ np.linalg.inv(L @ C @ L.T) @ (L @ b))
Nm = len(recs); Sm = len(MXR); dfdm = Nm - Sm - (kk - 1)
out["mixedrm"] = {"rows": MXR, "means": b.tolist(), "sigma2": float(mm.scale), "sigma2Subject": float(np.asarray(mm.cov_re)[0, 0]),
                  "F": W / (kk - 1), "dfd": dfdm, "p": float(stats.f.sf(W / (kk - 1), kk - 1, dfdm)), "reml": float(mm.llf)}

# ---------- Effect sizes (noncentral t CIs, Hedges J, omega squared, rank-biserial) ----------
from scipy.special import gammaln
from scipy.optimize import brentq as _brentq
def _ncp_ci(t, df, conf=0.95):
    a = (1 - conf) / 2
    lo = _brentq(lambda n: stats.nct.cdf(t, df, n) - (1 - a), t - 50, t + 50, xtol=1e-14)
    hi = _brentq(lambda n: stats.nct.cdf(t, df, n) - a, t - 50, t + 50, xtol=1e-14)
    return lo, hi
def _J(df): return float(np.exp(gammaln(df / 2) - 0.5 * np.log(df / 2) - gammaln((df - 1) / 2)))
_a, _b = np.array(SLEEP["g1"]), np.array(SLEEP["g2"])
eff = {"nct": [[t, df, n, float(stats.nct.cdf(t, df, n))] for t, df, n in [(2.1, 18, 1.5), (-1.3, 9, 0.4), (0.5, 4, -2.0), (5.0, 30, 4.2), (-3.0, 12, -2.5), (1.0, 3, 6.0)]]}
_t, _ = stats.ttest_ind(_b, _a)
_lo, _hi = _ncp_ci(_t, 18); _k = np.sqrt(1 / 10 + 1 / 10)
eff["unpaired"] = {"d": float(_t * _k), "lo": _lo * _k, "hi": _hi * _k, "g": float(_t * _k * _J(18))}
_d = _b - _a; _tp = _d.mean() / (_d.std(ddof=1) / np.sqrt(10))
_lo, _hi = _ncp_ci(_tp, 9); _k = 1 / np.sqrt(10)
eff["paired"] = {"d": float(_tp * _k), "lo": _lo * _k, "hi": _hi * _k, "g": float(_tp * _k * _J(9))}
_u = [np.array(g) for g in UNEQUAL]
_grand = np.concatenate(_u).mean()
_ssb = sum(len(g) * (g.mean() - _grand) ** 2 for g in _u); _ssw = sum(((g - g.mean()) ** 2).sum() for g in _u)
_N = sum(len(g) for g in _u); _k3 = len(_u); _msw = _ssw / (_N - _k3)
eff["anova"] = {"eta2": _ssb / (_ssb + _ssw), "omega2": (_ssb - (_k3 - 1) * _msw) / (_ssb + _ssw + _msw),
                "f": float(np.sqrt((_ssb / (_ssb + _ssw)) / (1 - _ssb / (_ssb + _ssw))))}
_U = stats.mannwhitneyu(_a, _b).statistic  # U of the first sample
eff["rankBiserial"] = float(1 - 2 * _U / (10 * 10))
# Partial eta/omega squared for the tooth two-way ANOVA, from F (an algebraically independent form).
_tw = more["anova2_tooth"]; _dfe = _tw["res"][1]; _Nt = 60
eff["partial"] = [{"ss": _tw[k][2], "df": _df, "eta2": _tw[k][0] * _df / (_tw[k][0] * _df + _dfe),
                   "omega2": _df * (_tw[k][0] - 1) / (_df * (_tw[k][0] - 1) + _Nt)}
                  for k, _df in (("row", 2), ("col", 1), ("inter", 2))]
eff["partialRes"] = _tw["res"]
out["effect"] = eff

# ---------- Correct a list of P values ----------
_PL = [0.0021, 0.041, 0.38, 0.012, 0.0004, 0.049, 0.72, 0.03, 0.0095, 0.2]
out["padjust"] = {"p": _PL, **{k: multipletests(_PL, alpha=0.05, method=m)[1].tolist() for k, m in
                  (("bonferroni", "bonferroni"), ("holm", "holm"), ("sidak", "sidak"), ("holmSidak", "holm-sidak"), ("bh", "fdr_bh"), ("bky", "fdr_tsbky"))}}

# ---------- Descriptive extras and Kendall's tau ----------
def _dx(x):
    x = np.asarray(x, float); n = len(x)
    r = {"x": x.tolist(), "skew": float(stats.skew(x, bias=False)), "kurt": float(stats.kurtosis(x, bias=False)),
         "medianCI": [float(v) for v in stats.quantile_test(x, p=0.5).confidence_interval(0.95)]}
    if (x > 0).all():
        lg = np.log(x); h = stats.t.ppf(0.975, n - 1) * lg.std(ddof=1) / np.sqrt(n)
        r.update(gmean=float(stats.gmean(x)), hmean=float(stats.hmean(x)), gsd=float(np.exp(lg.std(ddof=1))),
                 gci=[float(np.exp(lg.mean() - h)), float(np.exp(lg.mean() + h))])
    return r
out["descExtra"] = [_dx(PLANT["ctrl"]), _dx(PLANT["trt2"]), _dx(SLEEP["g1"]), _dx(UNEQUAL[1]), _dx([2.1, 3.3, 1.2, 8.8, 4.0, 2.2, 15.1, 3.1, 2.9, 6.5, 1.8, 2.4, 3.7, 5.5, 2.0, 9.9, 1.1, 2.6, 4.4, 3.0, 2.8, 7.2, 1.9, 3.4, 2.5])]
_rng = np.random.default_rng(7)
_kx = _rng.normal(size=40); _ky = _kx * 0.3 + _rng.normal(size=40)
_kcases = [(PLANT["ctrl"], PLANT["trt1"]), (SLEEP["g1"], SLEEP["g2"]), (np.round(_kx, 1).tolist(), np.round(_ky, 1).tolist()), (_kx.tolist(), _ky.tolist()),
           ([1, 2, 3, 4, 5, 6, 7, 8], [2, 1, 4, 3, 6, 5, 8, 7])]
out["kendall"] = [{"x": list(map(float, a)), "y": list(map(float, b)), "tau": float(stats.kendalltau(a, b).statistic), "p": float(stats.kendalltau(a, b).pvalue)} for a, b in _kcases]

# LOWESS smoother for the graph builder (Cleveland 1979), statsmodels with delta=0.
from statsmodels.nonparametric.smoothers_lowess import lowess as _lowess
_lr = np.random.default_rng(3)
_lx1 = np.round(_lr.uniform(0, 10, 40), 2); _ly1 = np.round(np.sin(_lx1) + _lr.normal(0, 0.3, 40), 3)
_lx2 = np.arange(1, 21, dtype=float); _ly2 = np.round(_lx2 * 0.5 + _lr.normal(0, 1, 20), 3); _ly2[7] += 8
_lx3 = np.round(_lr.normal(500, 40, 60)); _ly3 = np.round(0.8 * _lx3 + _lr.normal(0, 25, 60))
out["lowess"] = [{"x": a.tolist(), "y": b.tolist(), "frac": f, "it": it, "fit": _lowess(b, a, frac=f, it=it, delta=0.0)[:, 1].tolist()}
                 for a, b, f, it in [(_lx1, _ly1, 2 / 3, 3), (_lx2, _ly2, 0.5, 3), (_lx3, _ly3, 2 / 3, 3)]]

# ---- Equivalence (TOST), Levene, Cohen's kappa, Cochran-Mantel-Haenszel, distribution fits, tolerance factors.
from statsmodels.stats.weightstats import ttost_ind, ttost_paired
from statsmodels.stats.inter_rater import cohens_kappa
from statsmodels.stats.contingency_tables import StratifiedTable
from scipy import integrate, optimize

def _tost(a, b, low, upp, kind):
    # LDGraph reports B minus A; statsmodels tests x1 - x2, so x1 = B.
    if kind == "paired":
        pm, r1, r2 = ttost_paired(np.array(b), np.array(a), low, upp)
    else:
        pm, r1, r2 = ttost_ind(np.array(b), np.array(a), low, upp, usevar="pooled" if kind == "unpaired" else "unequal")
    return {"a": a, "b": b, "low": low, "high": upp, "kind": kind, "p": pm, "tLow": r1[0], "pLow": r1[1], "tHigh": r2[0], "pHigh": r2[1], "df": r1[2]}
out["tost"] = [_tost(PLANT["ctrl"], PLANT["trt2"], -0.5, 0.5, "unpaired"), _tost(PLANT["ctrl"], PLANT["trt2"], -1, 1, "welch"),
               _tost(SLEEP["g1"], SLEEP["g2"], -2, 2, "paired"), _tost(UNEQUAL[0], UNEQUAL[2], -1.5, 1.5, "welch"), _tost(UNEQUAL[0], UNEQUAL[2], -0.2, 2.0, "unpaired")]
out["levene"] = [{"groups": g, "F": float(stats.levene(*g, center="mean").statistic), "p": float(stats.levene(*g, center="mean").pvalue)}
                 for g in [list(PLANT.values()), UNEQUAL, [SLEEP["g1"], SLEEP["g2"]]]]

_kt = [[[22, 2, 2], [5, 7, 14], [0, 2, 36]],  # Fleiss, Statistical Methods for Rates and Proportions, 3 categories
       [[40, 9], [6, 45]],
       [[11, 3, 1, 0], [2, 13, 3, 4], [1, 2, 8, 2], [0, 1, 3, 9]]]
def _kap(t, wt):
    r = cohens_kappa(np.array(t), wt=wt)
    return {"table": t, "weights": wt or "none", "kappa": r.kappa, "se": r.std_kappa, "se0": r.std_kappa0, "z": r.z_value, "p": r.pvalue_two_sided, "low": r.kappa_low, "high": r.kappa_upp}
out["kappa"] = [_kap(t, w) for t in _kt for w in [None, "linear", "quadratic"] if not (w and len(t) == 2)]

_strata = [
    [[[0, 0], [6, 5]], [[3, 0], [3, 6]], [[6, 2], [0, 4]], [[5, 6], [1, 0]], [[2, 5], [0, 0]]],  # Agresti, Categorical Data Analysis: R's mantelhaen.test example (penicillin)
    [[[20, 80], [10, 90]], [[30, 70], [20, 80]], [[15, 35], [8, 42]]],
    [[[12, 8], [6, 14]], [[9, 11], [7, 13]]],
]
def _cmh(st, corr):
    tbl = np.stack([np.array(x, float) for x in st], axis=2)
    t = StratifiedTable(tbl)
    r = t.test_null_odds(correction=corr); bd = t.test_equal_odds()
    lo, hi = t.oddsratio_pooled_confint()
    return {"strata": st, "correction": corr, "or": t.oddsratio_pooled, "orLow": lo, "orHigh": hi, "logOrSE": t.logodds_pooled_se, "rr": t.riskratio_pooled,
            "chi2": r.statistic, "p": r.pvalue, "bd": bd.statistic, "bdP": bd.pvalue}
out["cmh"] = [_cmh(st, c) for st in _strata for c in [False, True]]

_rngd = np.random.default_rng(11)
_dsets = [PLANT["ctrl"], UNEQUAL[1], np.round(_rngd.gamma(2.5, 3.0, 30), 3).tolist(), np.round(_rngd.weibull(1.7, 25) * 4, 3).tolist(),
          np.round(_rngd.lognormal(1.0, 0.6, 20), 3).tolist(), np.round(_rngd.exponential(5.0, 15), 3).tolist()]
def _dfit(x):
    x = np.asarray(x, float); n = len(x)
    r = {"x": x.tolist(), "normal": {"mean": x.mean(), "sd": x.std(ddof=1), "ll": float(stats.norm.logpdf(x, x.mean(), x.std()).sum())}}
    s, _, sc = stats.lognorm.fit(x, floc=0); r["lognormal"] = {"sigma": s, "gmean": sc, "ll": float(stats.lognorm.logpdf(x, s, 0, sc).sum())}
    a, _, sc = stats.gamma.fit(x, floc=0); r["gamma"] = {"shape": a, "scale": sc, "ll": float(stats.gamma.logpdf(x, a, 0, sc).sum())}
    k, _, sc = stats.weibull_min.fit(x, floc=0); r["weibull"] = {"shape": k, "scale": sc, "ll": float(stats.weibull_min.logpdf(x, k, 0, sc).sum())}
    _, sc = stats.expon.fit(x, floc=0); r["exponential"] = {"scale": sc, "ll": float(stats.expon.logpdf(x, 0, sc).sum())}
    return r
out["distfit"] = [_dfit(x) for x in _dsets]

def _tolk(n, P, g):
    nu = n - 1
    def r_of(z): return optimize.brentq(lambda r: stats.norm.cdf(z + r) - stats.norm.cdf(z - r) - P, 0, 50)
    def conf(k):
        f = lambda z: stats.chi2.sf(nu * r_of(z) ** 2 / k ** 2, nu) * np.exp(-n * z * z / 2)
        return np.sqrt(2 * n / np.pi) * integrate.quad(f, 0, 12 / np.sqrt(n), epsabs=1e-13, epsrel=1e-12, limit=400)[0]
    return optimize.brentq(lambda k: conf(k) - g, 0.1, 200, xtol=1e-12)
out["tolerance"] = [[n, P, g, _tolk(n, P, g)] for n, P, g in [(10, 0.90, 0.95), (10, 0.95, 0.95), (25, 0.99, 0.95), (5, 0.95, 0.99), (100, 0.95, 0.90), (3, 0.9, 0.95)]]


# ---- Sample size and power (two-sided).
from statsmodels.stats.power import TTestIndPower, TTestPower, FTestAnovaPower
from statsmodels.stats.proportion import power_proportions_2indep
_pw = []
for d, sd, n, ratio in [(5, 6, 17, 1), (1, 1, 8, 1), (0.5, 1.2, 40, 2), (2, 3, 5.5, 0.5)]:
    _pw.append({"test": "ttest", "diff": d, "sd": sd, "n": n, "ratio": ratio, "alpha": 0.05, "power": TTestIndPower().power(d / sd, n, 0.05, ratio),
                "nFor80": TTestIndPower().solve_power(d / sd, None, 0.05, 0.8, ratio), "nFor90": TTestIndPower().solve_power(d / sd, None, 0.05, 0.9, ratio)})
for d, sd, n in [(3, 4, 12), (0.4, 1, 30), (1, 1, 6)]:
    _pw.append({"test": "paired", "diff": d, "sd": sd, "n": n, "alpha": 0.05, "power": TTestPower().power(d / sd, n, 0.05),
                "nFor80": TTestPower().solve_power(d / sd, None, 0.05, 0.8), "nFor90": TTestPower().solve_power(d / sd, None, 0.05, 0.9)})
for means, sd, n in [([10, 12, 15], 4, 8), ([1, 1.5, 2, 2.5], 1.5, 10), ([5, 7], 2, 6)]:
    m = np.mean(means); f = np.sqrt(np.mean((np.array(means) - m) ** 2)) / sd; k = len(means)
    _pw.append({"test": "anova", "means": means, "sd": sd, "n": n, "alpha": 0.05, "f": f, "power": FTestAnovaPower().power(f, n * k, 0.05, k),
                "nFor80": FTestAnovaPower().solve_power(f, None, 0.05, 0.8, k) / k, "nFor90": FTestAnovaPower().solve_power(f, None, 0.05, 0.9, k) / k})
for p1, p2, n, ratio in [(0.3, 0.15, 100, 1), (0.6, 0.4, 50, 1), (0.1, 0.05, 300, 2)]:
    pw = lambda nn: power_proportions_2indep(p1 - p2, p2, nn, ratio=ratio, alpha=0.05).power
    _pw.append({"test": "proportions", "p1": p1, "p2": p2, "n": n, "ratio": ratio, "alpha": 0.05, "power": pw(n),
                "nFor80": optimize.brentq(lambda nn: pw(nn) - 0.8, 2, 1e6, xtol=1e-10), "nFor90": optimize.brentq(lambda nn: pw(nn) - 0.9, 2, 1e6, xtol=1e-10)})
def _corr_pow(r, n, a=0.05):
    z = abs(np.arctanh(r)) * np.sqrt(n - 3); c = stats.norm.isf(a / 2)
    return stats.norm.cdf(z - c) + stats.norm.cdf(-z - c)
for r, n in [(0.5, 20), (0.3, 50), (0.2, 100)]:
    _pw.append({"test": "correlation", "r": r, "n": n, "alpha": 0.05, "power": _corr_pow(r, n),
                "nFor80": optimize.brentq(lambda nn: _corr_pow(r, nn) - 0.8, 3.0001, 1e7, xtol=1e-10), "nFor90": optimize.brentq(lambda nn: _corr_pow(r, nn) - 0.9, 3.0001, 1e7, xtol=1e-10)})
def _lr_pow(hr, n, share, pe, a=0.05):
    z = abs(np.log(hr)) * np.sqrt(n * pe * share * (1 - share)); c = stats.norm.isf(a / 2)
    return stats.norm.cdf(z - c) + stats.norm.cdf(-z - c)
for hr, n, share, pe in [(0.5, 100, 0.5, 0.6), (0.7, 400, 0.5, 0.8), (1.5, 200, 0.4, 0.5)]:
    _pw.append({"test": "logrank", "hr": hr, "share": share, "eventProb": pe, "n": n, "alpha": 0.05, "power": _lr_pow(hr, n, share, pe),
                "nFor80": optimize.brentq(lambda nn: _lr_pow(hr, nn, share, pe) - 0.8, 1e-6, 1e8, xtol=1e-10), "nFor90": optimize.brentq(lambda nn: _lr_pow(hr, nn, share, pe) - 0.9, 1e-6, 1e8, xtol=1e-10)})
# Schoenfeld's closed form for events: (z_a/2 + z_b)^2 / (p(1-p) ln(HR)^2)
out["power"] = _pw
out["ncf"] = [[f, d1, d2, lam, float(stats.ncf.cdf(f, d1, d2, lam))] for f, d1, d2, lam in [(3.0, 2, 21, 9.5), (1.2, 3, 40, 2.0), (5.0, 1, 10, 30.0), (2.5, 4, 100, 60.0), (0.5, 2, 12, 0.3)]]

# ---- Count regression: Poisson, quasi-Poisson, negative binomial (statsmodels) ----
import statsmodels.api as _sm
from statsmodels.discrete.discrete_model import NegativeBinomial as _NB
CNT_Y = [20, 2, 4, 3, 0, 0, 3, 1, 2, 0, 1, 1, 0, 2, 5, 18, 5, 2, 1, 4, 2, 3, 0, 2, 0, 6, 1, 0, 3, 0]
CNT_X1 = [6.3, 9.0, 7.8, 2.3, 3.0, 8.7, 0.1, 8.2, 8.0, 4.7, 3.0, 2.8, 2.5, 4.5, 5.0, 5.5, 10.0, 7.9, 6.2, 9.9, 2.2, 1.6, 6.1, 0.4, 0.4, 5.1, 4.7, 9.2, 6.3, 5.1]
CNT_X2 = [0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 0, 1, 0, 0, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1, 1]
CNT_E = [2.35, 0.73, 1.85, 1.77, 2.68, 1.4, 2.0, 0.65, 1.47, 1.31, 0.88, 2.54, 1.45, 2.95, 1.97, 2.01, 2.09, 2.19, 0.88, 1.6, 1.1, 1.51, 0.74, 2.92, 1.04, 2.18, 1.25, 2.69, 2.16, 0.83]
def _count():
    y = np.array(CNT_Y, float)
    X = _sm.add_constant(np.column_stack([CNT_X1, CNT_X2]))
    off = np.log(CNT_E)
    res = {}
    for name, kw in (("plain", {}), ("exposure", {"offset": off})):
        m = _sm.GLM(y, X, family=_sm.families.Poisson(), **kw).fit()
        null = _sm.GLM(y, np.ones((len(y), 1)), family=_sm.families.Poisson(), **kw).fit()
        q = _sm.GLM(y, X, family=_sm.families.Poisson(), **kw).fit(scale="X2")
        nbm = _NB(y, X, loglike_method="nb2", **kw).fit(disp=0, maxiter=500, method="bfgs", gtol=1e-12)
        nbm = _NB(y, X, loglike_method="nb2", **kw).fit(start_params=nbm.params, disp=0, maxiter=200, method="newton")
        nbn = _NB(y, np.ones((len(y), 1)), loglike_method="nb2", **kw).fit(disp=0, maxiter=200, method="newton")
        res[name] = {
            "beta": list(m.params), "se": list(m.bse), "p": list(m.pvalues),
            "llf": m.llf, "llnull": null.llf, "deviance": m.deviance, "pearson": m.pearson_chi2,
            "aic": m.aic, "quasi_se": list(q.bse), "quasi_p": list(q.pvalues), "scale": q.scale,
            "nb_beta": list(nbm.params[:-1]), "nb_se": list(nbm.bse[:-1]), "nb_alpha": nbm.params[-1],
            "nb_alpha_se": nbm.bse[-1], "nb_llf": nbm.llf, "nb_llnull": nbn.llf, "nb_aic": nbm.aic,
        }
    return res
out["count"] = _count()
out["count_data"] = {"y": CNT_Y, "x1": CNT_X1, "x2": CNT_X2, "exposure": CNT_E}

# ---- General linear model / ANCOVA: Type III SS and LS means (statsmodels + SciPy) ----
GLM_SITE = ['North', 'North', 'North', 'North', 'North', 'North', 'North', 'North', 'North', 'North', 'South', 'South', 'South', 'South', 'South', 'South', 'South', 'South', 'South', 'South', 'South', 'South', 'East', 'East', 'East', 'East', 'East', 'East', 'East', 'East', 'East', 'East', 'East']
GLM_COAT = ['Film', 'Film', 'Film', 'Film', 'Film', 'Film', 'Sugar', 'Sugar', 'Sugar', 'Sugar', 'Film', 'Film', 'Film', 'Film', 'Film', 'Film', 'Film', 'Sugar', 'Sugar', 'Sugar', 'Sugar', 'Sugar', 'Film', 'Film', 'Film', 'Film', 'Film', 'Film', 'Film', 'Film', 'Sugar', 'Sugar', 'Sugar']
GLM_H = [6.8, 9.6, 6.9, 6.4, 11.7, 8.2, 10.0, 6.8, 10.0, 10.9, 11.9, 9.3, 8.1, 7.4, 11.2, 8.8, 6.5, 8.6, 10.0, 11.4, 6.2, 8.1, 11.4, 8.0, 7.0, 8.8, 6.3, 11.1, 7.9, 6.5, 6.1, 8.8, 10.4]
GLM_Y = [69.4, 69.8, 64.9, 65.2, 70.2, 68.3, 68.3, 61.4, 68.1, 72.7, 74.4, 71.9, 69.3, 67.1, 77.1, 72.1, 69.5, 67.2, 74.2, 73.2, 62.3, 63.4, 78.2, 74.5, 70.6, 77.7, 72.1, 76.5, 75.5, 72.4, 66.4, 71.4, 78.3]
def _glm():
    import pandas as pd
    import statsmodels.formula.api as smf
    from statsmodels.stats.anova import anova_lm
    from scipy.stats import studentized_range, t as tdist
    df = pd.DataFrame({"y": GLM_Y, "site": pd.Categorical(GLM_SITE, ["North", "South", "East"]), "coat": pd.Categorical(GLM_COAT, ["Film", "Sugar"]), "h": GLM_H})
    forms = {
        "none": "y ~ C(site, Sum) + C(coat, Sum) + h",
        "factors": "y ~ C(site, Sum) * C(coat, Sum) + h",
        "all": "y ~ C(site, Sum) * C(coat, Sum) + h + C(site, Sum):h + C(coat, Sum):h",
        "oneway": "y ~ C(site, Sum) + h",
    }
    out_ = {}
    hbar = float(np.mean(GLM_H))
    for key, f in forms.items():
        import patsy
        m = smf.ols(f, data=df, eval_env=patsy.EvalEnvironment([{"np": np}])).fit()
        a = anova_lm(m, typ=3)
        rows = [(i, float(r["sum_sq"]), float(r["df"]), float(r["F"]), float(r["PR(>F)"])) for i, r in a.iterrows() if i not in ("Intercept", "Residual")]
        di = m.model.data.model_spec
        V = m.cov_params().values
        b = m.params.values
        lsm = {}
        facs = [("site", ["North", "South", "East"]), ("coat", ["Film", "Sugar"])]
        if key == "oneway":
            facs = facs[:1]
        for fname, levels in facs:
            others = [(o, l) for o, l in facs if o != fname]
            Ls = []
            for lev in levels:
                grid = []
                if others:
                    for ol in others[0][1]:
                        grid.append({fname: lev, others[0][0]: ol, "h": hbar})
                else:
                    grid.append({fname: lev, "h": hbar, "coat": "Film"})
                g = pd.DataFrame(grid)
                for c, l in facs + ([("coat", ["Film", "Sugar"])] if key == "oneway" else []):
                    g[c] = pd.Categorical(g[c], l)
                import patsy
                Xg = np.asarray(patsy.build_design_matrices([di], g)[0])
                Ls.append(Xg.mean(axis=0))
            dfe = m.df_resid
            k = len(levels)
            means = [(float(L @ b), float(np.sqrt(L @ V @ L))) for L in Ls]
            diffs = []
            for i in range(k):
                for j in range(i + 1, k):
                    L = Ls[i] - Ls[j]
                    d = float(L @ b); se = float(np.sqrt(L @ V @ L)); tt = d / se
                    pv = 2 * tdist.sf(abs(tt), dfe) if k == 2 else float(studentized_range.sf(abs(tt) * np.sqrt(2), k, dfe))
                    diffs.append([d, se, tt, pv])
            lsm[fname] = {"means": means, "diffs": diffs}
        out_[key] = {"terms": rows, "params": list(m.params.values), "bse": list(m.bse.values), "r2": m.rsquared, "adjr2": m.rsquared_adj, "sse": m.ssr, "dfe": m.df_resid, "F": m.fvalue, "Fp": m.f_pvalue, "lsmeans": lsm}
    return out_
out["glm"] = _glm()
out["glm_data"] = {"site": GLM_SITE, "coat": GLM_COAT, "h": GLM_H, "y": GLM_Y}

# ---- Cluster analysis: hierarchical (SciPy), k-means and silhouette (scikit-learn) ----
CLU_X = [[3.74, 0.72, 3.06], [-1.05, 1.76, 0.22], [1.8, 0.3, -1.36], [3.67, -0.15, 1.56], [3.64, 0.08, 3.59], [0.45, 0.91, -1.81], [1.21, 4.98, -1.33], [0.61, -0.07, -0.65], [2.58, 1.02, 1.96], [4.04, 1.05, -0.19], [-0.4, 5.68, -3.32], [-0.88, -1.46, -0.27], [2.8, -0.49, 2.25], [0.6, 4.83, -1.73], [-0.28, -1.08, -0.19], [1.93, 5.92, -2.67], [1.11, 4.05, -1.01], [2.78, 2.29, 2.79], [1.8, 1.3, 0.79], [-0.61, -0.86, 0.82], [0.92, 6.49, -2.44], [-1.91, -0.09, -1.28], [-0.69, -0.54, -0.78], [-0.43, 3.68, -3.41], [-0.25, 5.46, -3.16], [0.46, 1.25, 0.12], [0.65, 4.99, -2.49], [4.63, 3.67, 2.71], [2.7, 1.81, 0.79], [2.06, 4.6, -3.07]]
def _cluster():
    from scipy.cluster.hierarchy import linkage, leaves_list, fcluster
    from sklearn.cluster import KMeans
    from sklearn.metrics import silhouette_score
    X = np.array(CLU_X)
    Z = (X - X.mean(0)) / X.std(0, ddof=1)
    def relab(l):
        m = {}
        return [m.setdefault(v, len(m) + 1) for v in l]
    res = {}
    for name, data in (("raw", X), ("std", Z)):
        r = {}
        for meth in ("ward", "average", "complete", "single"):
            L = linkage(data, meth)
            r[meth] = {"merges": L.tolist(), "leaves": leaves_list(L).tolist(), "cut3": relab(fcluster(L, 3, "maxclust").tolist()), "cut4": relab(fcluster(L, 4, "maxclust").tolist())}
        km = {}
        for k in (2, 3, 4, 5):
            m = KMeans(n_clusters=k, n_init=300, random_state=0).fit(data)
            km[str(k)] = {"inertia": float(m.inertia_), "labels": relab(m.labels_.tolist()), "silhouette": float(silhouette_score(data, m.labels_))}
        r["kmeans"] = km
        res[name] = r
    return res
out["cluster"] = _cluster()
out["cluster_data"] = CLU_X

# ---- Design of experiments: designs (pyDOE3), response surface fit (statsmodels) ----
DOE_Y = [76.23, 74.36, 69.93, 70.95, 76.24, 78.23, 74.38, 77.61, 68.7, 79.12, 77.44, 72.27, 76.56, 79.28, 79.16, 79.69, 80.39, 79.81, 80.77, 79.84]
def _doe():
    import pyDOE3 as pd3
    import statsmodels.api as sm
    srt = lambda M: sorted([[round(float(v), 9) for v in r] for r in np.asarray(M)])
    res = {"full": {}, "frac": {}, "ccd": {}, "bbd": {}}
    for k in (2, 3, 4, 5):
        res["full"][str(k)] = srt(pd3.ff2n(k))
    L = "abcdefgh"
    gens = {(3, 1): ["AB"], (4, 1): ["ABC"], (5, 1): ["ABCD"], (5, 2): ["AB", "AC"], (6, 1): ["ABCDE"], (6, 2): ["ABC", "BCD"], (6, 3): ["AB", "AC", "BC"],
            (7, 1): ["ABCDEF"], (7, 2): ["ABCD", "ABDE"], (7, 3): ["ABC", "BCD", "ACD"], (7, 4): ["AB", "AC", "BC", "ABC"],
            (8, 2): ["ABCD", "ABEF"], (8, 3): ["ABC", "ABD", "BCDE"], (8, 4): ["BCD", "ACD", "ABC", "ABD"]}
    for (k, p), g in gens.items():
        spec = " ".join(list(L[: k - p]) + [w.lower() for w in g])
        M = pd3.fracfact(spec)
        # Resolution: shortest word among products of the defining words.
        words = [set(w.lower()) | {L[k - p + i]} for i, w in enumerate(g)]
        best = 99
        for mask in range(1, 1 << len(words)):
            w = set()
            for i, ww in enumerate(words):
                if mask >> i & 1:
                    w ^= ww
            best = min(best, len(w))
        res["frac"][f"{k},{p}"] = {"rows": srt(M), "resolution": best}
    for k in (2, 3, 4):
        res["ccd"][str(k) + "r"] = srt(pd3.ccdesign(k, center=(0, 0), alpha="r", face="ccc"))
        res["ccd"][str(k) + "f"] = srt(pd3.ccdesign(k, center=(0, 0), alpha="r", face="ccf"))
    for k in (3, 4, 5):
        res["bbd"][str(k)] = srt(pd3.bbdesign(k, center=0))
    # Response surface fit on a rotatable CCD with six center points.
    D = pd3.ccdesign(3, center=(0, 6), alpha="r", face="ccc")
    y = np.array(DOE_Y)
    cols = [D[:, 0], D[:, 1], D[:, 2], D[:, 0] * D[:, 1], D[:, 0] * D[:, 2], D[:, 1] * D[:, 2], D[:, 0] ** 2, D[:, 1] ** 2, D[:, 2] ** 2]
    X = sm.add_constant(np.column_stack(cols))
    m = sm.OLS(y, X).fit()
    infl = m.get_influence()
    press = float(np.sum((m.resid / (1 - infl.hat_matrix_diag)) ** 2))
    # Pure error from the replicated center points.
    keys = {}
    for i, r in enumerate(D):
        keys.setdefault(tuple(np.round(r, 9)), []).append(y[i])
    pure = sum(float(np.sum((np.array(v) - np.mean(v)) ** 2)) for v in keys.values())
    pdf = sum(len(v) - 1 for v in keys.values())
    b = m.params[1:4]
    B = np.array([[m.params[7], m.params[4] / 2, m.params[5] / 2], [m.params[4] / 2, m.params[8], m.params[6] / 2], [m.params[5] / 2, m.params[6] / 2, m.params[9]]])
    xs = -0.5 * np.linalg.solve(B, b)
    row = np.concatenate([[1], xs, [xs[0] * xs[1], xs[0] * xs[2], xs[1] * xs[2], xs[0] ** 2, xs[1] ** 2, xs[2] ** 2]])
    pr = m.get_prediction(row.reshape(1, -1)).summary_frame(alpha=0.05)
    lin = sm.OLS(y, sm.add_constant(D)).fit()
    res["fit"] = {
        "x": D.tolist(), "params": list(m.params), "bse": list(m.bse), "pvalues": list(m.pvalues), "r2": m.rsquared, "adjr2": m.rsquared_adj,
        "press": press, "predr2": 1 - press / m.centered_tss, "sse": m.ssr, "dfe": m.df_resid, "F": m.fvalue, "Fp": m.f_pvalue,
        "pure": pure, "pure_df": pdf, "lof_F": ((m.ssr - pure) / (m.df_resid - pdf)) / (pure / pdf),
        "stationary": xs.tolist(), "stationary_y": float(row @ m.params), "stationary_ci": [float(pr["mean_ci_lower"].iloc[0]), float(pr["mean_ci_upper"].iloc[0])],
        "eigen": sorted(np.linalg.eigvalsh(B).tolist(), reverse=True),
        "linear_params": list(lin.params), "linear_p": list(lin.pvalues),
    }
    return res
out["doe"] = _doe()

# ---- Statistical process control: chart constants (numerical integration), limits, capability,
# gauge R&R (statsmodels ANOVA, AIAG variance components) ----
SPC_W = [247.7, 250.7, 251.9, 249.0, 247.5, 249.9, 250.9, 252.1, 247.7, 247.5, 251.3, 250.9, 252.9, 251.9, 249.8, 249.5, 254.9, 249.5, 248.5, 247.8, 250.2, 250.3, 249.3, 249.9, 250.5, 251.3, 252.1, 250.4, 246.6, 251.3, 247.3, 249.7, 247.2, 250.0, 248.5, 250.4, 256.3, 249.9, 251.6, 247.5, 249.5, 251.3, 249.8, 250.7, 250.2, 248.1, 251.1, 248.5, 253.6, 249.0, 251.3, 250.0, 251.8, 248.9, 251.9, 249.8, 252.4, 251.2, 250.3, 248.5, 251.5, 250.9, 253.1, 249.3, 251.1, 251.0, 250.5, 250.4, 250.3, 248.9, 248.1, 249.2, 251.1, 252.9, 251.9, 252.0, 251.5, 251.3, 250.3, 251.5, 253.4, 249.4, 248.7, 253.7, 250.5, 251.8, 251.7, 247.8, 254.6, 253.4, 250.3, 251.4, 250.2, 248.3, 249.8, 252.3, 253.7, 252.9, 251.7, 254.2, 250.2, 253.1, 253.7, 251.0, 248.2, 249.9, 252.1, 252.6, 254.5, 249.7, 251.6, 252.8, 251.3, 247.1, 253.1, 256.0, 253.5, 249.9, 250.8, 252.0, 256.3, 252.8, 251.8, 254.6, 251.4]
SPC_G = [[1, "A", 6.77], [2, "A", 6.69], [3, "A", 8.61], [4, "A", 5.51], [5, "A", 7.61], [6, "A", 5.46], [7, "A", 9.34], [8, "A", 8.23], [9, "A", 9.42], [10, "A", 7.84], [1, "A", 6.71], [2, "A", 6.63], [3, "A", 8.77], [4, "A", 5.39], [5, "A", 7.77], [6, "A", 5.46], [7, "A", 9.57], [8, "A", 8.22], [9, "A", 9.52], [10, "A", 7.57], [1, "A", 7.06], [2, "A", 6.7], [3, "A", 8.63], [4, "A", 5.93], [5, "A", 7.58], [6, "A", 5.45], [7, "A", 9.33], [8, "A", 8.63], [9, "A", 9.32], [10, "A", 7.01], [1, "B", 7.07], [2, "B", 6.9], [3, "B", 9.02], [4, "B", 5.81], [5, "B", 8.13], [6, "B", 5.82], [7, "B", 9.38], [8, "B", 8.8], [9, "B", 10.01], [10, "B", 7.71], [1, "B", 6.87], [2, "B", 7.12], [3, "B", 9.18], [4, "B", 5.54], [5, "B", 8.01], [6, "B", 5.96], [7, "B", 9.44], [8, "B", 8.51], [9, "B", 9.78], [10, "B", 7.69], [1, "B", 6.95], [2, "B", 6.64], [3, "B", 9.4], [4, "B", 5.77], [5, "B", 7.93], [6, "B", 5.95], [7, "B", 9.52], [8, "B", 8.57], [9, "B", 9.93], [10, "B", 8.11], [1, "C", 6.68], [2, "C", 6.91], [3, "C", 9.01], [4, "C", 5.18], [5, "C", 7.63], [6, "C", 5.54], [7, "C", 8.78], [8, "C", 8.05], [9, "C", 9.6], [10, "C", 7.52], [1, "C", 6.68], [2, "C", 6.28], [3, "C", 9.04], [4, "C", 5.46], [5, "C", 7.86], [6, "C", 5.49], [7, "C", 8.78], [8, "C", 7.84], [9, "C", 9.15], [10, "C", 7.68], [1, "C", 6.43], [2, "C", 6.58], [3, "C", 8.57], [4, "C", 5.46], [5, "C", 7.81], [6, "C", 5.45], [7, "C", 8.86], [8, "C", 7.54], [9, "C", 9.4], [10, "C", 7.38]]
def _spc():
    from scipy import integrate
    from math import gamma, sqrt
    res = {}
    def d2(n):
        return integrate.quad(lambda x: 1 - (1 - stats.norm.cdf(x)) ** n - stats.norm.cdf(x) ** n, -12, 12, limit=200)[0]
    def d3(n):
        # E[R^2] = 2 * double integral over x < y of 1 - F(y)^n - (1-F(x))^n + (F(y)-F(x))^n
        F = stats.norm.cdf
        f = lambda y, x: 1 - F(y) ** n - (1 - F(x)) ** n + (F(y) - F(x)) ** n
        er2 = 2 * integrate.dblquad(f, -10, 10, lambda x: x, lambda x: 10, epsabs=1e-9)[0]
        return sqrt(er2 - d2(n) ** 2)
    res["d2"] = {str(n): d2(n) for n in range(2, 26)}
    res["d3"] = {str(n): d3(n) for n in (2, 3, 4, 5, 8, 10, 15, 25)}
    res["c4"] = {str(n): sqrt(2 / (n - 1)) * gamma(n / 2) / gamma((n - 1) / 2) for n in (2, 5, 10, 25)}
    w = np.array(SPC_W)
    # I-MR
    mr = np.abs(np.diff(w)); sig = mr.mean() / d2(2)
    res["imr"] = {"mean": w.mean(), "sigma": sig, "ucl": w.mean() + 3 * sig, "lcl": w.mean() - 3 * sig, "mr_ucl": (1 + 3 * d3(2) / d2(2)) * mr.mean(), "mrbar": mr.mean()}
    g = w.reshape(25, 5)
    r = g.max(1) - g.min(1); s = g.std(1, ddof=1)
    sigR = r.mean() / d2(5)
    res["xbarr"] = {"grand": g.mean(), "rbar": r.mean(), "sigma": sigR, "ucl": g.mean() + 3 * sigR / sqrt(5), "lcl": g.mean() - 3 * sigR / sqrt(5),
                    "r_ucl": (1 + 3 * d3(5) / d2(5)) * r.mean(), "means": g.mean(1).tolist()}
    c = sqrt(2 / 4) * gamma(2.5) / gamma(2)
    sigS = s.mean() / c
    res["xbars"] = {"sbar": s.mean(), "sigma": sigS, "ucl": g.mean() + 3 * sigS / sqrt(5), "s_ucl": s.mean() * (1 + 3 / c * sqrt(1 - c * c))}
    # capability with the Xbar-R within sigma, specs 244 to 256, target 250
    L, U, T = 244.0, 256.0, 250.0
    n = len(w); m = w.mean(); so = w.std(ddof=1); z = stats.norm.ppf(0.975)
    cpk = min(m - L, U - m) / (3 * sigR); ppk = min(m - L, U - m) / (3 * so)
    cp = (U - L) / (6 * sigR)
    h = lambda k: z * sqrt(1 / (9 * n) + k * k / (2 * (n - 1)))
    res["capability"] = {"cp": cp, "cp_ci": [cp * sqrt(stats.chi2.ppf(0.025, n - 1) / (n - 1)), cp * sqrt(stats.chi2.ppf(0.975, n - 1) / (n - 1))],
                         "cpk": cpk, "cpk_ci": [cpk - h(cpk), cpk + h(cpk)], "pp": (U - L) / (6 * so), "ppk": ppk,
                         "cpm": (U - L) / (6 * sqrt(((w - T) ** 2).sum() / (n - 1))),
                         "ppm_within": 1e6 * (stats.norm.cdf((L - m) / sigR) + stats.norm.sf((U - m) / sigR)),
                         "ppm_overall": 1e6 * (stats.norm.cdf((L - m) / so) + stats.norm.sf((U - m) / so))}
    # gauge R&R
    df = pd.DataFrame(SPC_G, columns=["part", "op", "y"])
    df["part"] = df["part"].astype(str)
    fit = smf.ols("y ~ C(part) * C(op)", data=df, eval_env=patsy.EvalEnvironment([{"np": np}])).fit()
    a = anova_lm(fit, typ=2)
    msP = a.loc["C(part)", "sum_sq"] / a.loc["C(part)", "df"]; msO = a.loc["C(op)", "sum_sq"] / a.loc["C(op)", "df"]
    msPO = a.loc["C(part):C(op)", "sum_sq"] / a.loc["C(part):C(op)", "df"]; msE = a.loc["Residual", "sum_sq"] / a.loc["Residual", "df"]
    p, o, rr = 10, 3, 3
    pint = stats.f.sf(msPO / msE, a.loc["C(part):C(op)", "df"], a.loc["Residual", "df"])
    full = {"ms": [msP, msO, msPO, msE], "p_int": pint}
    if pint > 0.25:
        fit2 = smf.ols("y ~ C(part) + C(op)", data=df, eval_env=patsy.EvalEnvironment([{"np": np}])).fit()
        a2 = anova_lm(fit2, typ=2); msE2 = a2.loc["Residual", "sum_sq"] / a2.loc["Residual", "df"]
        vr = msE2; vo = max(0, (msO - msE2) / (p * rr)); vi = 0; vp = max(0, (msP - msE2) / (o * rr))
    else:
        vr = msE; vi = max(0, (msPO - msE) / rr); vo = max(0, (msO - msPO) / (p * rr)); vp = max(0, (msP - msPO) / (o * rr))
    grr = vr + vo + vi; tot = grr + vp
    full.update({"pooled": bool(pint > 0.25), "v_rep": vr, "v_op": vo, "v_int": vi, "v_part": vp, "v_grr": grr, "pct_contrib_grr": grr / tot,
                 "pct_sv_grr": sqrt(grr / tot), "pct_tol_grr": 6 * sqrt(grr) / 6.0, "ndc": int(np.floor(1.41 * sqrt(vp / grr)))})
    res["gauge"] = full
    return res
import patsy
out["spc"] = _spc()
out["spc_gauge_data"] = SPC_G

# ---- Stability and shelf life (ICH Q1E): ANCOVA poolability (statsmodels, Type I), confidence-bound crossing ----
STAB_T = [0, 3, 6, 9, 12, 18, 24]
STAB_B = {"Batch 1": [100.6, 100.6, 99.3, 99.6, 98.6, 97.7, 97.5], "Batch 2": [101.3, 100.7, 100.4, 100.1, 99.1, 98.3, 96.8], "Batch 3": [100.1, 99.6, 98.9, 98.4, 98.0, 97.6, 96.8]}
def _stability():
    from scipy.optimize import brentq
    rows = [(b, t, y) for b, ys in STAB_B.items() for t, y in zip(STAB_T, ys)]
    df = pd.DataFrame(rows, columns=["batch", "t", "y"])
    env = patsy.EvalEnvironment([{"np": np}])
    full = smf.ols("y ~ t + C(batch) + t:C(batch)", data=df, eval_env=env).fit()
    a = anova_lm(full, typ=1)
    res = {"p_intercepts": float(a.loc["C(batch)", "PR(>F)"]), "p_slopes": float(a.loc["t:C(batch)", "PR(>F)"]),
           "ss": [float(v) for v in a["sum_sq"]]}
    if res["p_slopes"] < 0.25: m = full; model = "separate"
    elif res["p_intercepts"] < 0.25: m = smf.ols("y ~ t + C(batch)", data=df, eval_env=env).fit(); model = "commonSlope"
    else: m = smf.ols("y ~ t", data=df, eval_env=env).fit(); model = "pooled"
    res["model"] = model
    def lower(batch, t):
        p = m.get_prediction(pd.DataFrame({"t": [t], "batch": [batch]})).conf_int(alpha=0.10)
        return float(p[0][0])
    names = list(STAB_B) if model != "pooled" else [list(STAB_B)[0]]
    res["shelf"] = [brentq(lambda t: lower(b, t) - 95.0, 0, 200) for b in names]
    res["lower_at_24"] = [lower(b, 24.0) for b in names]
    # one batch alone, both limits 95 and 105 (97.5% each side)
    one = df[df.batch == "Batch 1"]
    m1 = smf.ols("y ~ t", data=one, eval_env=env).fit()
    lo = lambda t: float(m1.get_prediction(pd.DataFrame({"t": [t]})).conf_int(alpha=0.05)[0][0])
    res["one_two_sided"] = brentq(lambda t: lo(t) - 95.0, 0, 300)
    return res
out["stability"] = _stability()

def _multivariate():
    from sklearn.datasets import load_iris, load_linnerud
    from sklearn.discriminant_analysis import LinearDiscriminantAnalysis
    from sklearn.decomposition import FactorAnalysis
    from sklearn.cross_decomposition import PLSRegression
    from sklearn.model_selection import LeaveOneOut, cross_val_predict
    from statsmodels.multivariate.manova import MANOVA
    import scipy.linalg as sla
    res = {}
    # --- Discriminant: Fisher's iris data
    ir = load_iris()
    X = ir.data; g = ir.target
    lda = LinearDiscriminantAnalysis(solver="svd").fit(X, g)
    pred = lda.predict(X)
    # Posteriors with the unbiased pooled covariance (divisor N - k), as MASS::lda in R and most
    # statistics packages; scikit-learn's predict_proba divides by N instead.
    mk = np.array([X[g == c].mean(0) for c in range(3)])
    Si = np.linalg.inv(sum((X[g == c] - mk[c]).T @ (X[g == c] - mk[c]) for c in range(3)) / (len(g) - 3))
    pri = np.bincount(g) / len(g)
    sc = X @ Si @ mk.T - 0.5 * np.einsum("ij,jk,ik->i", mk, Si, mk) + np.log(pri)
    post = np.exp(sc - sc.max(1, keepdims=True)); post /= post.sum(1, keepdims=True)
    loo = cross_val_predict(LinearDiscriminantAnalysis(solver="svd"), X, g, cv=LeaveOneOut())
    df = pd.DataFrame(X, columns=["a", "b", "c", "d"]); df["g"] = g.astype(str)
    mv = MANOVA.from_formula("a + b + c + d ~ g", data=df).mv_test().results["g"]["stat"]
    k = 3; N = len(g)
    means = np.array([X[g == c].mean(0) for c in range(k)]); grand = X.mean(0)
    W = sum(((X[g == c] - means[c]).T @ (X[g == c] - means[c])) for c in range(k))
    B = sum((g == c).sum() * np.outer(means[c] - grand, means[c] - grand) for c in range(k))
    ev = sla.eigh(B, W, eigvals_only=True)[::-1][:2]
    res["lda"] = {"X": X.tolist(), "g": g.tolist(), "pred": pred.tolist(), "post_first": post[:5].tolist(), "post_70": post[70].tolist(),
                  "loo": loo.tolist(), "eigen": ev.tolist(),
                  "wilks": [float(mv.loc["Wilks' lambda", c]) for c in ["Value", "F Value", "Num DF", "Den DF", "Pr > F"]]}
    # --- Factor analysis: two-factor structure, six variables
    rng = np.random.default_rng(20261217)
    f = rng.normal(size=(120, 2))
    Lt = np.array([[0.8, 0.1], [0.7, 0.2], [0.75, 0.0], [0.1, 0.8], [0.2, 0.7], [0.0, 0.65]])
    Xf = f @ Lt.T + rng.normal(scale=0.5, size=(120, 6))
    Xf = np.round(Xf * 10 + 50, 1)
    Z = (Xf - Xf.mean(0)) / Xf.std(0)
    def norm(L):
        ss = (L ** 2).sum(0); o = np.argsort(-ss); L = L[:, o]
        for j in range(L.shape[1]):
            if L[np.argmax(np.abs(L[:, j])), j] < 0: L[:, j] *= -1
        return L
    fa = FactorAnalysis(n_components=2, rotation="varimax", tol=1e-10, max_iter=100000, svd_method="lapack").fit(Z)
    fa0 = FactorAnalysis(n_components=2, tol=1e-10, max_iter=100000, svd_method="lapack").fit(Z)
    R = np.corrcoef(Xf.T)
    p = 6; n = 120
    chi = -(n - 1 - (2 * p + 5) / 6) * np.log(np.linalg.det(R))
    Ri = np.linalg.inv(R); P = -Ri / np.sqrt(np.outer(np.diag(Ri), np.diag(Ri)))
    np.fill_diagonal(P, 0); R0 = R.copy(); np.fill_diagonal(R0, 0)
    kmo = (R0 ** 2).sum() / ((R0 ** 2).sum() + (P ** 2).sum())
    res["factor"] = {"X": Xf.tolist(), "loadings": norm(fa.components_.T).tolist(), "loadings_none": norm(fa0.components_.T).tolist(),
                     "uniq": fa.noise_variance_.tolist(), "eigen": np.sort(np.linalg.eigvalsh(R))[::-1].tolist(),
                     "bartlett": [float(chi), float(stats.chi2.sf(chi, p * (p - 1) / 2))], "kmo": float(kmo)}
    # --- PLS: Linnerud (exercise -> physiology)
    ln = load_linnerud()
    Xp = ln.data.astype(float); Yp = ln.target.astype(float)
    out_p = {"X": Xp.tolist(), "Y": Yp.tolist(), "coef": {}, "q2": []}
    for A in (1, 2):
        m = PLSRegression(n_components=A, scale=True, tol=1e-12, max_iter=5000).fit(Xp, Yp)
        out_p["coef"][str(A)] = {"coef": m.coef_.T.tolist(), "intercept": (Yp.mean(0) - m.coef_ @ Xp.mean(0)).tolist(), "x_weights": m.x_weights_.tolist()}
    ssk = ((Yp - Yp.mean(0)) ** 2).sum(0)
    for A in (1, 2, 3):
        pr = cross_val_predict(PLSRegression(n_components=A, scale=True, tol=1e-12, max_iter=5000), Xp, Yp, cv=LeaveOneOut())
        out_p["q2"].append(float(1 - (((Yp - pr) ** 2).sum(0) / ssk).sum() / Yp.shape[1]))
    res["pls"] = out_p
    return res
out["multivariate"] = _multivariate()

def _timeseries():
    import statsmodels.api as sm
    from statsmodels.tsa.stattools import acf as sm_acf, pacf as sm_pacf
    from statsmodels.stats.diagnostic import acorr_ljungbox
    from statsmodels.tsa.seasonal import seasonal_decompose
    from statsmodels.tsa.ar_model import AutoReg, ar_select_order
    res = {}
    ss = sm.datasets.sunspots.load_pandas().data["SUNACTIVITY"].values.astype(float)
    res["sunspots"] = ss.tolist()
    a, ci = sm_acf(ss, nlags=20, alpha=0.05, fft=False, result_object=False)
    res["acf"] = a.tolist(); res["acf_half"] = (ci[:, 1] - a).tolist()
    res["pacf"] = sm_pacf(ss, nlags=20, method="ywadjusted").tolist()
    lb = acorr_ljungbox(ss, lags=[10, 20])
    res["ljung"] = [[float(q), float(p)] for q, p in zip(lb["lb_stat"], lb["lb_pvalue"])]
    sel = ar_select_order(ss, maxlag=12, ic="aic", trend="c")
    p = int(max(sel.ar_lags)) if sel.ar_lags else 0
    fit = AutoReg(ss, lags=p, trend="c").fit()
    fc = fit.get_prediction(start=len(ss), end=len(ss) + 4)
    res["ar"] = {"p": p, "params": fit.params.tolist(), "bse": fit.bse.tolist(), "sigma2": float(fit.sigma2),
                 "fc": fc.predicted_mean.tolist(), "fc_ci": fc.conf_int(alpha=0.05).tolist()}
    fit3 = AutoReg(ss, lags=3, trend="c").fit()
    f3 = fit3.get_prediction(start=len(ss), end=len(ss) + 5)
    res["ar3"] = {"params": fit3.params.tolist(), "fc": f3.predicted_mean.tolist(), "fc_ci": f3.conf_int(alpha=0.05).tolist()}
    rng = np.random.default_rng(1217)
    t = np.arange(60)
    seas = np.array([3, 5, 2, -1, -4, -6, -5, -2, 0, 2, 4, 2], float)
    y = np.round(100 + 0.4 * t + seas[t % 12] + rng.normal(scale=1.0, size=60), 2)
    d = seasonal_decompose(y, model="additive", period=12)
    d5 = seasonal_decompose(y[:40], model="additive", period=5)
    res["decomp"] = {"y": y.tolist(), "trend": [None if np.isnan(v) else float(v) for v in d.trend], "seasonal12": d.seasonal[:12].tolist(),
                     "seasonal5": d5.seasonal[:5].tolist(), "trend5_2": float(d5.trend[2])}
    return res
out["timeseries"] = _timeseries()

def _growth():
    # Crow-AMSAA (MIL-HDBK-189C): MLEs in closed form, chi-square bounds from SciPy.
    tt = [2.6, 16.5, 16.5, 17.0, 20.9, 29.1, 53.2, 82.5, 111.8, 145.5, 156.6, 180.8, 188.2, 203.6, 228.4, 268.0, 330.8, 372.4, 436.9, 498.6]
    out_g = {"times": tt}
    for name, T in (("time", 600.0), ("failure", None)):
        n = len(tt); end = T if T is not None else tt[-1]
        s = sum(np.log(end / v) for v in tt)
        b = n / s; lam = n / end ** b
        df = 2 * n if T is not None else 2 * (n - 1)
        lo = b * stats.chi2.ppf(0.025, df) / (2 * n); hi = b * stats.chi2.ppf(0.975, df) / (2 * n)
        up = stats.chi2.sf(2 * s, df)
        out_g[name] = {"beta": b, "lambda": lam, "ci": [lo, hi], "p": float(min(1, 2 * min(up, 1 - up))),
                       "mtbf": 1 / (lam * b * end ** (b - 1))}
    return out_g
out["growth"] = _growth()

def _trees_conjoint():
    from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor
    from statsmodels.discrete.conditional_models import ConditionalLogit
    res = {}
    rng = np.random.default_rng(1712)
    X = np.round(rng.normal(size=(200, 4)) * [10, 5, 2, 1] + [50, 20, 7, 3], 3)
    score = 0.08 * (X[:, 0] - 50) - 0.3 * (X[:, 1] - 20) + rng.normal(scale=0.6, size=200)
    yc = np.where(score < -0.8, 0, np.where(score < 0.8, 1, 2))
    clf = DecisionTreeClassifier(max_depth=3, min_samples_leaf=5, random_state=0).fit(X, yc)
    yr = np.round(3 + 0.05 * X[:, 0] ** 1.2 - 0.4 * X[:, 2] ** 2 + rng.normal(scale=1.0, size=200), 3)
    reg = DecisionTreeRegressor(max_depth=3, min_samples_leaf=8, random_state=0).fit(X, yr)
    res["tree"] = {"X": X.tolist(), "yc": yc.tolist(), "yr": yr.tolist(),
                   "clf_pred": clf.predict(X).tolist(), "clf_imp": clf.feature_importances_.tolist(), "clf_leaves": int(clf.get_n_leaves()),
                   "clf_root": [int(clf.tree_.feature[0]), float(clf.tree_.threshold[0])],
                   "reg_pred": reg.predict(X).tolist(), "reg_imp": reg.feature_importances_.tolist(), "reg_leaves": int(reg.get_n_leaves())}
    # Ratings conjoint: 3 x 3 x 2 full factorial, each profile rated twice
    lv = {"Brand": ["A", "B", "C"], "Dose form": ["Tablet", "Capsule", "Liquid"], "Pack": ["Bottle", "Blister"]}
    pw = {"Brand": [0.8, -0.2, -0.6], "Dose form": [0.5, 0.3, -0.8], "Pack": [-0.4, 0.4]}
    rows = [(b, d, p) for b in range(3) for d in range(3) for p in range(2)] * 2
    rating = [round(5 + pw["Brand"][b] + pw["Dose form"][d] + pw["Pack"][p] + rng.normal(scale=0.5), 2) for b, d, p in rows]
    R_ = np.array(rows)
    eff = lambda v, k: [(v == l) * 1.0 - (v == k - 1) for l in range(k - 1)]
    Xr = np.column_stack([np.ones(len(rows))] + eff(R_[:, 0], 3) + eff(R_[:, 1], 3) + eff(R_[:, 2], 2))
    import statsmodels.api as sm
    m = sm.OLS(np.array(rating), Xr).fit()
    res["ratings"] = {"rows": [list(r) for r in rows], "y": rating, "params": m.params.tolist(), "bse": m.bse.tolist(), "r2": float(m.rsquared), "F": float(m.fvalue)}
    # Choice-based conjoint: 120 sets of 3 alternatives, a 3-level and a 2-level attribute and price
    beta = np.array([0.7, -0.1, 0.5, -0.04])
    sets, A, B, P, ch = [], [], [], [], []
    for s in range(120):
        a = rng.integers(0, 3, 3); b = rng.integers(0, 2, 3); pr = rng.choice([10, 15, 20, 25], 3)
        Xs = np.column_stack([(a == 0) * 1.0 - (a == 2), (a == 1) * 1.0 - (a == 2), (b == 0) * 1.0 - (b == 1), pr])
        u = Xs @ beta + rng.gumbel(size=3)
        c = int(np.argmax(u))
        for j in range(3):
            sets.append(s); A.append(int(a[j])); B.append(int(b[j])); P.append(int(pr[j])); ch.append(int(j == c))
    A_ = np.array(A); B_ = np.array(B)
    exog = np.column_stack([(A_ == 0) * 1.0 - (A_ == 2), (A_ == 1) * 1.0 - (A_ == 2), (B_ == 0) * 1.0 - (B_ == 1), np.array(P, float)])
    cl = ConditionalLogit(np.array(ch), exog, groups=np.array(sets)).fit(disp=0, method="bfgs", maxiter=1000, gtol=1e-10)
    res["choice"] = {"set": sets, "a": A, "b": B, "price": P, "chosen": ch, "params": cl.params.tolist(), "bse": cl.bse.tolist(), "llf": float(cl.llf)}
    return res
out["trees_conjoint"] = _trees_conjoint()

out["data"] = {"plant": PLANT, "sleep": SLEEP, "unequal": UNEQUAL}

def fix(o):
    if isinstance(o, dict):
        return {k: fix(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [fix(v) for v in o]
    if isinstance(o, (np.floating, np.integer)):
        o = float(o)
    if isinstance(o, float) and o != o:
        return None
    return o

print(json.dumps(fix(out), indent=1))
