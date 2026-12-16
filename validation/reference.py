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
out["more"] = more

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
