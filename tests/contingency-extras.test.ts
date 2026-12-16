import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { diagnostic, goodnessOfFit, mcnemar, trendChi } from '../src/stats/contingency';
import { clopperPearson } from '../src/stats/columnExtras';

const close = (a: number, b: number, tol = 1e-8) => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol * Math.max(1, Math.abs(b)));
const R = ref.contextra;

describe('contingency extras', () => {
  it("McNemar's test matches statsmodels", () => {
    const m = mcnemar(R.mc);
    close(m.chi2, R.mcChi2);
    close(m.p, R.mcP);
    close(m.exactP, R.mcExactP, 1e-10);
  });
  it('Chi-square test for trend matches Cochran-Armitage', () => {
    const t = trendChi(R.tr);
    close(t.chi2, R.trChi2);
    close(t.p, R.trP, 1e-7);
  });
  it('Diagnostic CIs match SciPy Clopper-Pearson', () => {
    const d = diagnostic(R.dg, (k, n) => clopperPearson(k, n));
    for (const [key, want] of [['sensitivity', R.sens], ['specificity', R.spec], ['ppv', R.ppv], ['npv', R.npv]] as const) {
      close(d[key].ci[0], want[0], 1e-9);
      close(d[key].ci[1], want[1], 1e-9);
    }
  });
  it('Goodness of fit matches SciPy chisquare', () => {
    const g = goodnessOfFit(R.gofO, R.gofE);
    close(g.chi2, R.gofChi2);
    close(g.p, R.gofP);
  });
});
