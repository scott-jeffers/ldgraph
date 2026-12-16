import { describe as suite, it } from 'vitest';
import ref from './fixtures/reference.json';
import { compareModels, fitGlobal } from '../src/stats/globalFit';
import { fitModel } from '../src/stats/nonlinear';

function close(actual: number, expected: number, rel = 1e-6, abs = 1e-12) {
  const ok = Math.abs(actual - expected) <= Math.max(abs, rel * Math.abs(expected));
  if (!ok) throw new Error(`expected ${expected}, got ${actual} (diff ${actual - expected})`);
}

suite('global fits and model comparison vs SciPy', () => {
  const G = ref.globalfit;
  const sets = [
    { x: G.x, y: G.a },
    { x: G.x, y: G.b },
  ];
  const init = sets.map((s) => fitModel('agonist4', s.x, s.y).params);
  const separate = fitGlobal('agonist4', sets, [false, false, false, false], init);
  for (const [key, shared] of [
    ['sharedLogEC50', [false, false, true, false]],
    ['oneCurve', [true, true, true, true]],
  ] as const) {
    it(key, () => {
      const R = G[key];
      const c = compareModels(fitGlobal('agonist4', sets, [...shared], init), separate);
      close(c.simpler.ss, R.ssSimple);
      close(c.complex.ss, R.ssComplex);
      close(c.dfn, R.dfn);
      close(c.dfd, R.dfd);
      close(c.F, R.F, 1e-5);
      close(c.p, R.p, 1e-4, 1e-20);
      close(c.aiccSimple, R.aiccSimple, 1e-6);
      close(c.aiccComplex, R.aiccComplex, 1e-5);
    });
  }
});
