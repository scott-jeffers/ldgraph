import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SAMPLES } from '../src/model/samples';
import { newGraph, newTable } from '../src/model/factory';
import { KIND_ORDER, conversion, convertTable, defaultOptions, viewTable } from '../src/model/convert';
import { ALL_TYPES, currentType, typeStates } from '../src/graph/graphTypes';
import { GraphSVG } from '../src/graph/GraphSVG';
import type { Analysis, DataTable, Project } from '../src/model/types';
import { emptyProject } from '../src/model/factory';
import { analysisFits, changeTableKind, linkedChanges } from '../src/model/changeKind';
import { runAnalysis } from '../src/analysis/run';

function decay(): DataTable {
  const t = newTable('xy', 'Decay', { datasets: 2, replicates: 2, rows: 3 });
  t.xTitle = 'Minutes';
  t.x = [0, 5, 10];
  t.datasets[0].title = 'Control';
  t.datasets[1].title = 'Treated';
  t.datasets[0].values = [[100, 90], [60, 64], [30, null]];
  t.datasets[1].values = [[95, 99], [40, 36], [12, 10]];
  t.datasets[0].excluded = [[false, true]];
  return t;
}

describe('table conversions', () => {
  it('XY to Grouped: X values become row titles and every value keeps its place', () => {
    const src = decay();
    const { table, notes } = convertTable(src, 'grouped');
    expect(table.kind).toBe('grouped');
    expect(table.rowTitles).toEqual(['0', '5', '10']);
    expect(table.replicates).toBe(2);
    expect(table.datasets.map((d) => d.title)).toEqual(['Control', 'Treated']);
    expect(table.datasets[1].values).toEqual([[95, 99], [40, 36], [12, 10]]);
    // Excluded values stay excluded, and data sets keep their ids so graph styles follow.
    expect(table.datasets[0].excluded?.[0]).toEqual([false, true]);
    expect(table.datasets.map((d) => d.id)).toEqual(src.datasets.map((d) => d.id));
    expect(notes).toEqual([]);
  });

  it('XY to Column pools each data set, or makes a column per X', () => {
    const pooled = convertTable(decay(), 'column', { columns: 'perSet' }).table;
    expect(pooled.datasets.map((d) => d.values.map((r) => r[0]).filter((v) => v !== null))).toEqual([
      [100, 90, 60, 64, 30],
      [95, 99, 40, 36, 12, 10],
    ]);
    const perX = convertTable(decay(), 'column', { columns: 'perX' }).table;
    expect(perX.datasets.map((d) => d.title)).toEqual(['Control: 0', 'Control: 5', 'Control: 10', 'Treated: 0', 'Treated: 5', 'Treated: 10']);
    expect(perX.datasets[2].values.map((r) => r[0])).toEqual([30, null]);
  });

  it('Grouped to XY reads numeric row titles as X', () => {
    const g = convertTable(decay(), 'grouped').table;
    const back = convertTable(g, 'xy').table;
    expect(back.x).toEqual([0, 5, 10]);
    expect(back.datasets[0].values).toEqual(decay().datasets[0].values);
    g.rowTitles = ['low', 'mid', 'high'];
    const r = convertTable(g, 'xy');
    expect(r.table.x).toEqual([1, 2, 3]);
    expect(r.notes.length).toBe(1);
  });

  it('Column to Grouped makes one row with each column as replicates', () => {
    const c = SAMPLES.find((s) => s.kind === 'column')!.build();
    const g = convertTable(c, 'grouped').table;
    expect(g.rowTitles).toHaveLength(1);
    expect(g.datasets[0].values[0].filter((v) => v !== null)).toEqual(c.datasets[0].values.map((r) => r[0]).filter((v) => v !== null));
  });

  it('Survival to Contingency counts events and censored subjects per group', () => {
    const s = newTable('survival', 'S', { datasets: 2, rows: 4 });
    s.x = [1, 2, 3, 4];
    s.datasets[0].values = [[1], [0], [null], [null]];
    s.datasets[1].values = [[null], [null], [1], [1]];
    const c = convertTable(s, 'contingency').table;
    expect(c.rowTitles).toEqual(s.datasets.map((d) => d.title));
    expect(c.datasets.map((d) => d.values.map((r) => r[0]))).toEqual([
      [1, 2],
      [1, 0],
    ]);
    const m = convertTable(s, 'multi').table;
    expect(m.datasets.map((d) => d.values.map((r) => r[0]))).toEqual([
      [1, 2, 3, 4],
      [1, 0, 1, 1],
      [1, 1, 2, 2],
    ]);
    // And back: time first; the event codes come back, the group code (not 1 or 0) is left out.
    const back = convertTable(m, 'survival', { xVar: 0 });
    expect(back.table.x).toEqual([1, 2, 3, 4]);
    expect(back.table.datasets.map((d) => d.title)).toEqual(['Event']);
    expect(back.notes).toHaveLength(1);
  });

  it('Nested and Grouped turn subcolumns into rows and back', () => {
    const n = SAMPLES.find((s) => s.kind === 'nested')!.build();
    const g = convertTable(n, 'grouped').table;
    expect(g.rowTitles).toHaveLength(n.replicates);
    const back = convertTable(g, 'nested').table;
    expect(back.datasets.map((d) => d.values.flat().filter((v) => v !== null))).toEqual(n.datasets.map((d) => d.values.flat().filter((v) => v !== null)));
  });

  it('refuses counts that are not whole numbers, and survival without event codes', () => {
    expect(conversion(decay(), 'contingency').state).toBe('ask');
    const t = decay();
    t.datasets[0].values[0][0] = 1.5;
    expect(conversion(t, 'contingency').state).toBe('no');
    expect(conversion(decay(), 'survival').state).toBe('no');
  });

  it('every pair of every sample either converts or says why not', () => {
    for (const s of SAMPLES) {
      const t = s.build();
      for (const to of KIND_ORDER) {
        if (to === t.kind) continue;
        const c = conversion(t, to);
        if (c.state === 'no') {
          expect(c.reason, `${s.key} to ${to}`).toBeTruthy();
          continue;
        }
        const out = convertTable(t, to, defaultOptions(c)).table;
        expect(out.kind, `${s.key} to ${to}`).toBe(to);
        expect(out.id).toBe(t.id);
        for (const d of out.datasets) expect(d.values.every((r) => r.length === out.replicates), `${s.key} to ${to}`).toBe(true);
      }
    }
  });
});

describe('every graph type for every table', () => {
  it('an XY table fits three types and reaches bars after a step', () => {
    const st = typeStates(decay());
    expect(st).toHaveLength(ALL_TYPES.length);
    expect(st.filter((s) => s.state === 'fit').map((s) => s.id)).toEqual(['connected', 'points', 'area']);
    const bars = st.find((s) => s.id === 'bars')!;
    expect(bars.state).toBe('step');
    expect(bars.patch?.view).toEqual({ kind: 'grouped' });
    expect(bars.patch?.style).toBe('bar');
    expect(st.find((s) => s.id === 'km')!.state).toBe('no');
    expect(st.find((s) => s.id === 'km')!.note).toMatch(/time/);
  });

  it('a step is recognised as the current type, and going back clears it', () => {
    const t = decay();
    const g = newGraph(t);
    const bars = typeStates(t).find((s) => s.id === 'bars')!;
    expect(currentType(t, { ...g.options, ...bars.patch })).toBe('bars');
    const line = typeStates(t).find((s) => s.id === 'connected')!;
    expect(line.patch?.view).toBeNull();
    expect(viewTable(t, null)).toBe(t);
  });

  it('every type a sample offers draws without errors', () => {
    for (const s of SAMPLES) {
      const t = s.build();
      for (const st of typeStates(t)) {
        if (st.state === 'no') {
          expect(st.note).toBeTruthy();
          continue;
        }
        const g = newGraph(t);
        g.options = { ...g.options, ...st.patch };
        const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g }));
        expect(svg, `${s.key} as ${st.id}`).toContain('<svg');
        expect(currentType(t, g.options), `${s.key} as ${st.id}`).toBe(st.id === 'km-risk' && st.state === 'fit' ? 'km-risk' : st.id);
      }
    }
  });
});

describe('change table type', () => {
  function project() {
    const t = decay();
    const g = newGraph(t);
    const lin = { id: 'an1', tableId: t.id, type: 'linreg', name: 'Linear regression of Decay', datasetIds: t.datasets.map((d) => d.id), options: {} } as unknown as Analysis;
    const p: Project = { ...emptyProject(), tables: [t], graphs: [g], analyses: [lin] };
    return { p, t, g };
  }

  it('converts the table, redraws its graph and pauses analyses that no longer fit, keeping a copy', () => {
    const { p, t, g } = project();
    const linked = linkedChanges(p, t.id, 'grouped');
    expect(linked.find((l) => l.kind === 'analysis')?.status).toBe('paused');
    // The line graph keeps its type: it now reads the Grouped table through a step back to XY.
    expect(linked.find((l) => l.kind === 'graph')?.status).toBe('kept');
    const q = changeTableKind(p, t.id, 'grouped', {}, true);
    expect(q.tables).toHaveLength(2);
    expect(q.tables[0].kind).toBe('grouped');
    expect(q.tables[0].id).toBe(t.id);
    expect(q.tables[1].kind).toBe('xy');
    expect(q.tables[1].name).toBe('Decay (as XY)');
    expect(q.analyses).toEqual(p.analyses);
    const g2 = q.graphs.find((x) => x.id === g.id)!;
    expect(g2.options.view?.kind).toBe('xy');
    expect(currentType(q.tables[0], g2.options)).toBe('connected');
    // Parts of whole has no line graph, so a change there redraws it.
    expect(linkedChanges(p, t.id, 'parts').find((l) => l.kind === 'graph')?.status).toBe('redrawn');
    expect(analysisFits(p.analyses[0], 'xy')).toBe(true);
    expect(analysisFits(p.analyses[0], 'grouped')).toBe(false);
  });

  it('a graph drawn through a step to the new type becomes a plain graph of it', () => {
    const { p, t, g } = project();
    const bars = typeStates(t).find((s) => s.id === 'bars')!;
    const p2 = { ...p, graphs: [{ ...g, options: { ...g.options, ...bars.patch } }] };
    const q = changeTableKind(p2, t.id, 'grouped');
    const o = q.graphs[0].options;
    expect(o.view ?? null).toBeNull();
    expect(o.style).toBe('bar');
    expect(linkedChanges(p2, t.id, 'grouped').find((l) => l.kind === 'graph')?.status).toBe('kept');
  });

  it('paused analyses say what they need instead of running on the wrong table', () => {
    const { p, t } = project();
    const q = changeTableKind(p, t.id, 'grouped');
    const out = runAnalysis(q.analyses[0], q.tables[0]);
    expect(out.error).toMatch(/^Paused/);
  });
});
