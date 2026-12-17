import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import type { Project } from '../src/model/types';
import { analysisResults } from '../src/api/outputs';
import { EXAMPLES } from '../src/examples';

const p = JSON.parse(readFileSync('public/examples/state_scores.ldgraph', 'utf8')) as Project;

describe('state test scores example project', () => {
  it('is the first example', () => {
    expect(EXAMPLES[0].id).toBe('state_scores');
  });
  it('comes with tables, analyses, graphs and a layout that all fit together', () => {
    expect(p.tables.length).toBeGreaterThanOrEqual(5);
    expect(p.tables[0].datasets[0].values.length).toBe(408);
    expect(p.analyses.length).toBeGreaterThanOrEqual(6);
    expect(p.graphs.length).toBeGreaterThanOrEqual(5);
    const ids = new Set(p.tables.map((t) => t.id));
    for (const a of p.analyses) expect(ids.has(a.tableId)).toBe(true);
    for (const g of p.graphs) expect(ids.has(g.tableId)).toBe(true);
    const graphIds = new Set(p.graphs.map((g) => g.id));
    expect(p.layouts?.[0].panels.every((id) => id && graphIds.has(id))).toBe(true);
  });
  it('runs every analysis without an error', () => {
    const results = analysisResults(p);
    expect(results.length).toBe(p.analyses.length);
    for (const r of results) expect(r.error, r.name).toBeUndefined();
  });
});
