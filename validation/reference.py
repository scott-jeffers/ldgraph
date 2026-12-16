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
out["data"] = {"plant": PLANT, "sleep": SLEEP, "unequal": UNEQUAL}

def fix(o):
    if isinstance(o, dict):
        return {k: fix(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [fix(v) for v in o]
    if isinstance(o, (np.floating, np.integer)):
        return float(o)
    return o

print(json.dumps(fix(out), indent=1))
