import { describe, expect, it } from 'vitest';
import { goalsFor } from '../src/analysis/guide';
import { ANALYSES } from '../src/analysis/registry';
import { newTable } from '../src/model/factory';
import type { TableKind } from '../src/model/types';

const kinds: TableKind[] = ['column', 'xy', 'grouped', 'contingency', 'survival', 'parts', 'multi', 'nested'];

describe('Help me choose', () => {
  it('points every table kind at analyses that exist for it', () => {
    for (const k of kinds) {
      const t = newTable(k, 'T', { datasets: 3 });
      const avail = ANALYSES.filter((a) => a.tables.includes(k)).map((a) => a.type);
      const goals = goalsFor(t, avail);
      expect(goals.length, k).toBeGreaterThan(0);
      for (const g of goals) expect(avail, `${k}: ${g.type}`).toContain(g.type);
    }
  });
  it('suggests a t test for two groups and ANOVA for more', () => {
    const avail = ANALYSES.map((a) => a.type);
    expect(goalsFor(newTable('column', 'T', { datasets: 2 }), avail)[0].type).toBe('ttest');
    expect(goalsFor(newTable('column', 'T', { datasets: 4 }), avail)[0].type).toBe('anova1');
  });
  it('leaves out analyses the table cannot run', () => {
    expect(goalsFor(newTable('column', 'T', { datasets: 2 }), ['descriptive']).map((g) => g.type)).toEqual(['descriptive']);
  });
});
