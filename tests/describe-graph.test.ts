import { describe, expect, it } from 'vitest';
import { describeGraph } from '../src/graph/describe';
import { SAMPLES } from '../src/model/samples';
import { newGraph } from '../src/model/factory';

describe('graph descriptions', () => {
  it('summarizes a column graph by group', () => {
    const t = SAMPLES.find((s) => s.key === 'plant')!.build();
    const d = describeGraph(t, newGraph(t));
    expect(d).toMatch(/^Scatter dot plot/);
    expect(d).toContain('Column table Plant growth');
    expect(d).toContain('Control: n = 10, mean 5.03');
  });
  it('gives X and Y ranges for XY graphs', () => {
    const t = SAMPLES.find((s) => s.kind === 'xy')!.build();
    expect(describeGraph(t, newGraph(t))).toMatch(/X values from .* to .*, Y from/);
  });
  it('describes every sample without throwing', () => {
    for (const s of SAMPLES) {
      const t = s.build();
      expect(describeGraph(t, newGraph(t)).length).toBeGreaterThan(20);
    }
  });
});
