import { describe, expect, it } from 'vitest';
import ref from './fixtures/reference.json';
import { applyGG, bothRMAnova, mixedAnova } from '../src/stats/anova2rm';

const close = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-9);

describe('Geisser-Greenhouse for two-way repeated measures', () => {
  it('both factors repeated: column and interaction epsilons', () => {
    const r = applyGG(bothRMAnova(ref.bothrm.data), false);
    const e = (n: string) => r.terms.find((x) => x.name === n)!.epsilon!;
    close(e('Column Factor'), ref.gg2.bothCol);
    close(e('Interaction'), ref.gg2.bothInt);
    close(e('Row Factor'), 1);
  });
  it('mixed design: pooled within-group epsilon', () => {
    const r = applyGG(mixedAnova(ref.mixed.data), false);
    close(r.terms.find((x) => x.name === 'Within-subjects factor')!.epsilon!, ref.gg2.mixed);
  });
});
