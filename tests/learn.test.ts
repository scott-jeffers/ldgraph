import { describe, expect, it } from 'vitest';
import { WALKTHROUGHS, type Ctx } from '../src/learn/walkthroughs';
import { useStore } from '../src/model/store';
import { emptyProject } from '../src/model/factory';
import { SAMPLES } from '../src/model/samples';

const ctx = (has: string[] = []): Ctx => {
  const s = useStore.getState();
  return { s, base: s.project, has: (sel) => has.includes(sel) };
};

describe('walkthroughs', () => {
  it('each has steps with a title, text and a check', () => {
    expect(WALKTHROUGHS.length).toBeGreaterThanOrEqual(5);
    for (const w of WALKTHROUGHS) {
      expect(w.steps.length).toBeGreaterThan(1);
      for (const s of w.steps) {
        expect(s.title && s.text).toBeTruthy();
        expect(typeof s.done).toBe('function');
      }
    }
  });

  it('waits for the step, then sees it done', () => {
    useStore.setState({ projectId: 'p', viewOnly: false, project: emptyProject(), current: { kind: 'info' } } as never);
    const fit = WALKTHROUGHS.find((w) => w.id === 'fit-curve')!;
    expect(fit.steps[0].done(ctx())).toBe(false);
    useStore.getState().importTables([SAMPLES.find((x) => x.key === 'growth')!.build()]);
    expect(fit.steps[0].done(ctx())).toBe(true);
    expect(fit.steps[1].done(ctx())).toBe(false);
    expect(fit.steps[1].done(ctx(['[data-learn="run-analysis"]']))).toBe(true);
  });

  it('offers a way back when the Analyze window was closed', () => {
    const fit = WALKTHROUGHS.find((w) => w.id === 'fit-curve')!;
    const lost = fit.steps[2].lost!(ctx());
    expect(lost?.text).toMatch(/closed the Analyze window/);
    expect(fit.steps[2].lost!(ctx(['[data-learn="run-analysis"]']))).toBeNull();
  });

  it('counts only a newly excluded value', () => {
    const ex = WALKTHROUGHS.find((w) => w.id === 'exclude')!;
    const before = ctx();
    expect(ex.steps[1].done(before)).toBe(false);
    const t = useStore.getState().project.tables[0];
    useStore.getState().editTable(t.id, (x) => ({ ...x, datasets: x.datasets.map((d, i) => (i === 0 ? { ...d, excluded: [[true]] } : d)) }));
    expect(ex.steps[1].done({ ...ctx(), base: before.base })).toBe(true);
  });
});
