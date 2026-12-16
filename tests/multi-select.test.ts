import { describe, expect, it } from 'vitest';
import { emptyProject, newGraph, newTable } from '../src/model/factory';
import { placeSheets } from '../src/model/sheetOps';
import { keyRef, nextPick, sheetKey } from '../src/model/multiSel';
import { duplicateAll, pickSummary } from '../src/menu/bulk';
import type { Analysis, Project } from '../src/model/types';

const order = ['table:a', 'analysis:b', 'graph:c', 'table:d', 'graph:e'];

describe('picking several sheets', () => {
  it('opens on a plain click instead of picking', () => {
    expect(nextPick({ keys: [], anchor: null }, order, 'graph:c', 'table:a', { ctrl: false, shift: false })).toBeNull();
  });
  it('Ctrl+click adds to the open sheet, and again removes', () => {
    const one = nextPick({ keys: [], anchor: null }, order, 'graph:c', 'table:a', { ctrl: true, shift: false })!;
    expect(one.keys).toEqual(['table:a', 'graph:c']);
    const two = nextPick(one, order, 'table:a', 'table:a', { ctrl: true, shift: false })!;
    expect(two.keys).toEqual(['graph:c']);
  });
  it('Shift+click takes everything between, in screen order', () => {
    const r = nextPick({ keys: [], anchor: 'graph:e' }, order, 'analysis:b', 'graph:e', { ctrl: false, shift: true })!;
    expect(r.keys).toEqual(['analysis:b', 'graph:c', 'table:d', 'graph:e']);
    expect(r.anchor).toBe('graph:e');
  });
  it('Ctrl+Shift+click adds a range to what is picked', () => {
    const r = nextPick({ keys: ['table:a', 'analysis:b'], anchor: 'table:d' }, order, 'graph:e', 'table:a', { ctrl: true, shift: true })!;
    expect(r.keys).toEqual(['table:a', 'analysis:b', 'table:d', 'graph:e']);
  });
  it('round-trips sheet keys', () => {
    expect(keyRef(sheetKey({ kind: 'graph', id: 'g1' }))).toEqual({ kind: 'graph', id: 'g1' });
    expect(keyRef('info:')).toEqual({ kind: 'info' });
  });
});

function project(): Project {
  const p = emptyProject();
  const t = newTable('column', 'Day 1', { datasets: 2, rows: 2 });
  const u = newTable('column', 'Day 2', { datasets: 2, rows: 2 });
  const an = (id: string, tableId: string): Analysis => ({ id, name: id, type: 'ttest', tableId, datasetIds: [], options: {} });
  p.tables = [t, u];
  p.analyses = [an('a1', t.id), an('b1', u.id), an('a2', t.id), an('a3', t.id)];
  const g = (id: string, table = t) => ({ ...newGraph(table), id, name: id });
  p.graphs = [g('g1'), g('g2'), g('h1', u), g('g3')];
  return p;
}

describe('dragging sheet tabs', () => {
  it('moves a result before another of the same table', () => {
    const r = placeSheets(project(), 'analysis', ['a3'], 'a1');
    expect(r.project.analyses.map((a) => a.id)).toEqual(['a3', 'a1', 'b1', 'a2']);
  });
  it('moves graphs to the end of their own table, not past other tables', () => {
    const r = placeSheets(project(), 'graph', ['g1', 'g2'], null);
    expect(r.project.graphs.map((g) => g.id)).toEqual(['h1', 'g3', 'g1', 'g2']);
  });
  it('leaves the project alone when nothing moves', () => {
    const p = project();
    expect(placeSheets(p, 'graph', ['g1'], 'g2').project).toBe(p);
  });
  it('Ctrl+drag places copies and keeps the originals', () => {
    const r = placeSheets(project(), 'graph', ['g3'], 'g1', true);
    expect(r.project.graphs.map((g) => g.name)).toEqual(['g3 (copy)', 'g1', 'g2', 'h1', 'g3']);
    expect(r.placed).toHaveLength(1);
    expect(r.placed[0]).toMatchObject({ kind: 'graph' });
  });
});

describe('menu for several sheets', () => {
  it('says what is picked', () => {
    expect(pickSummary([{ kind: 'table', id: 'x' }, { kind: 'graph', id: 'y' }, { kind: 'graph', id: 'z' }])).toBe('1 table, 2 graphs');
  });
  it('duplicates every picked sheet in one project', () => {
    const p = project();
    const r = duplicateAll(p, [{ kind: 'graph', id: 'g1' }, { kind: 'analysis', id: 'a2' }, { kind: 'table', id: p.tables[1].id }]);
    expect(r.copies).toHaveLength(3);
    expect(r.project.graphs.map((g) => g.name)).toContain('g1 (copy)');
    expect(r.project.tables.map((t) => t.name)).toEqual(['Day 1', 'Day 2', 'Day 2 (copy)']);
  });
});
