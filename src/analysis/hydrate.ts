/** Rebuild curve functions from their plain-data specs, after results cross from a worker. */
import type { AnalysisOutput, Curve, CurveSpec } from './output';
import { fitBand, model, type FitResult } from '../stats/nonlinear';
import { compileEquation } from '../stats/expr';
import { regressionBand } from '../stats/regression';

function curveFns(spec: CurveSpec): Pick<Curve, 'f' | 'band'> {
  if (spec.kind === 'line') {
    const { slope, intercept, reg } = spec;
    return { f: (x) => intercept + slope * x, band: reg ? (x) => regressionBand(reg, x) : undefined };
  }
  const fn = spec.model === 'custom' ? compileEquation(spec.customEq ?? '').f : model(spec.model).f;
  const p = spec.params;
  const f = (x: number) => fn(x, p);
  if (!spec.cov) return { f };
  const pseudo = { params: p, cov: spec.cov, df: spec.df, confidence: spec.confidence, f: fn, ambiguous: false } as unknown as FitResult;
  return { f, band: (x) => fitBand(pseudo, x) };
}

/** Strip functions so an output can be posted between threads (structured clone). */
export function dehydrate(out: AnalysisOutput): AnalysisOutput {
  if (!out.curves) return out;
  const curves = out.curves.filter((c) => c.spec).map((c) => ({ datasetIndex: c.datasetIndex, spec: c.spec, logX: c.logX, label: c.label }) as Curve);
  return { ...out, curves };
}

export function hydrate(out: AnalysisOutput): AnalysisOutput {
  if (!out.curves) return out;
  return { ...out, curves: out.curves.map((c) => (c.spec ? { ...c, ...curveFns(c.spec) } : c)) };
}
