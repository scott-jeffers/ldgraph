/**
 * "Make this a graph": the builder's view as ordinary LDGraph sheets. Each panel becomes a
 * table and a graph of the usual kind (XY for two number columns, Column or Grouped for
 * categories), so every Format tool, analysis and layout works on it. Several panels also
 * get a layout that holds them side by side.
 */
import type { Analysis, DataTable, Graph, GraphOptions, Layout, Project } from '../model/types';
import { defaultGraphOptions, newTable } from '../model/factory';
import { uid } from '../model/ids';
import type { Field, Spec, View } from './model';
import { msg } from '../i18n';

export interface Made {
  project: Project;
  graphIds: string[];
  layoutId: string | null;
  /** Things the made graphs can't show, for the person. */
  notes: string[];
}

function graphOf(t: DataTable, patch: Partial<GraphOptions>): Graph {
  return { id: uid('gr'), name: t.name, tableId: t.id, options: { ...defaultGraphOptions(t), ...patch } };
}

const nice = (s: string) => s.replace(/\s+/g, ' ').trim();

export function makeGraphs(p: Project, source: DataTable, fields: Field[], spec: Spec, view: View): Made {
  const tables: DataTable[] = [];
  const graphs: Graph[] = [];
  const analyses: Analysis[] = [];
  const notes: string[] = [];
  const credit = source.credit ? { credit: source.credit } : {};
  const sizeField = spec.size ? fields.find((f) => f.key === spec.size) : undefined;
  const base = view.kind === 'hist' ? view.xName : view.xName ? `${view.yName} by ${view.xName}` : view.yName;
  const many = view.panels.length > 1;

  for (const panel of view.panels) {
    const suffix = panel.title !== null ? `, ${panel.title}` : '';
    const common: Partial<GraphOptions> = { palette: spec.palette, title: many ? (panel.title ?? '') : '' };
    if (view.kind === 'scatter' && sizeField && !view.colorLevels.length) {
      // A bubble plot: X, Y and size as three variables of one table.
      const pts = panel.points;
      const t = newTable('multi', nice(`${base}${suffix}`), { datasets: 3, rows: pts.length });
      [view.xName, view.yName, sizeField.name].forEach((n, i) => (t.datasets[i].title = n));
      pts.forEach((pt, r) => {
        t.datasets[0].values[r][0] = pt.x as number;
        t.datasets[1].values[r][0] = pt.y;
        t.datasets[2].values[r][0] = pt.size ?? null;
      });
      Object.assign(t, credit);
      tables.push(t);
      graphs.push(graphOf(t, { ...common, style: 'bubble', showPoints: false, bubble: { x: 0, y: 1, size: 2 }, xTitle: view.xName, yTitle: view.yName }));
      continue;
    }
    if (view.kind === 'scatter') {
      const sets = view.colorLevels.length ? view.colorLevels : [view.yName];
      const pts = spec.mark === 'line' ? [...panel.points].sort((a, b) => (a.x as number) - (b.x as number)) : panel.points;
      const t = newTable('xy', nice(`${base}${suffix}`), { datasets: sets.length, rows: pts.length });
      t.xTitle = view.xName;
      sets.forEach((s, i) => (t.datasets[i].title = s));
      pts.forEach((pt, r) => {
        t.x[r] = pt.x as number;
        t.datasets[pt.c].values[r][0] = pt.y;
      });
      Object.assign(t, credit);
      tables.push(t);
      const g = graphOf(t, { ...common, style: spec.mark === 'line' ? 'points-line' : 'points', xTitle: view.xName, yTitle: view.yName });
      if (spec.smoother === 'linear') {
        const a: Analysis = { id: uid('an'), name: `Linear regression of ${t.name}`, type: 'linreg', tableId: t.id, datasetIds: t.datasets.map((d) => d.id), options: {} };
        analyses.push(a);
        g.options.fitFrom = a.id;
      }
      graphs.push(g);
      continue;
    }
    if (view.kind === 'hist') {
      const sets = view.colorLevels.length ? view.colorLevels : [view.xName];
      const cols = sets.map((_, c) => panel.points.filter((pt) => pt.c === c).map((pt) => pt.y));
      const t = newTable('column', nice(`${view.xName}${suffix}`), { datasets: sets.length, rows: Math.max(1, ...cols.map((c) => c.length)) });
      sets.forEach((s, i) => {
        t.datasets[i].title = s;
        cols[i].forEach((v, r) => (t.datasets[i].values[r][0] = v));
      });
      Object.assign(t, credit);
      tables.push(t);
      graphs.push(graphOf(t, { ...common, style: 'histogram', showPoints: false, yFromZero: true, xTitle: view.xName, yTitle: 'Count' }));
      continue;
    }
    // Categories on X.
    const xs = view.xLevels;
    if (!view.colorLevels.length) {
      const cols = xs.map((x) => panel.points.filter((pt) => pt.x === x).map((pt) => pt.y));
      const t = newTable('column', nice(`${base}${suffix}`), { datasets: xs.length, rows: Math.max(1, ...cols.map((c) => c.length)) });
      xs.forEach((x, i) => {
        t.datasets[i].title = x || view.yName;
        cols[i].forEach((v, r) => (t.datasets[i].values[r][0] = v));
      });
      Object.assign(t, credit);
      tables.push(t);
      const style = spec.mark === 'box' ? 'box' : spec.mark === 'bars' ? 'bar' : 'scatter';
      graphs.push(graphOf(t, { ...common, style, showPoints: style === 'scatter', xTitle: view.xName, yTitle: view.yName }));
      continue;
    }
    // Categories and colors: a grouped table, one row per X category and one column per color.
    const cells = xs.map((x) => view.colorLevels.map((_, c) => panel.points.filter((pt) => pt.x === x && pt.c === c).map((pt) => pt.y)));
    const reps = Math.max(1, ...cells.flat().map((c) => c.length));
    const t = newTable('grouped', nice(`${base}${suffix}`), { datasets: view.colorLevels.length, replicates: reps, rows: xs.length });
    t.rowTitles = xs.map((x) => x || view.yName);
    view.colorLevels.forEach((c, i) => (t.datasets[i].title = c));
    cells.forEach((row, r) => row.forEach((vals, c) => vals.forEach((v, k) => (t.datasets[c].values[r][k] = v))));
    Object.assign(t, credit);
    tables.push(t);
    if (spec.mark === 'box') notes.push(msg('Boxes split by color are drawn as dot plots with mean and SD.'));
    graphs.push(graphOf(t, { ...common, style: spec.mark === 'bars' ? 'bar' : 'scatter', showPoints: spec.mark !== 'bars', xTitle: view.xName, yTitle: view.yName }));
  }
  if (sizeField && view.colorLevels.length) notes.push(msg('Size is left out when Color is used: bubble plots take one set of points.'));

  // Panels with shared axes get the same ranges.
  if (many && spec.shared && view.kind !== 'hist') {
    const ys = view.panels.flatMap((pn) => pn.points.map((pt) => pt.y));
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    const pad = (hi - lo) * 0.05 || 1;
    for (const g of graphs) {
      g.options.yMin = +(lo - pad).toPrecision(4);
      g.options.yMax = +(hi + pad).toPrecision(4);
      g.options.yFromZero = false;
    }
    if (view.kind === 'scatter') {
      const xs = view.panels.flatMap((pn) => pn.points.map((pt) => pt.x as number));
      const xl = Math.min(...xs);
      const xh = Math.max(...xs);
      const xp = (xh - xl) * 0.05 || 1;
      for (const g of graphs) {
        g.options.xMin = +(xl - xp).toPrecision(4);
        g.options.xMax = +(xh + xp).toPrecision(4);
      }
    }
  }

  let layout: Layout | null = null;
  if (many) {
    const shown = graphs.slice(0, 12);
    const cols = shown.length <= 2 ? shown.length : shown.length <= 4 ? 2 : 3;
    const rows = Math.ceil(shown.length / cols);
    layout = {
      id: uid('lay'),
      name: nice(`${base} by ${fields.find((f) => f.key === spec.panels)?.name ?? 'panel'}`),
      widthMm: 175,
      heightMm: Math.min(240, rows * 62 + 5),
      rows,
      cols,
      panels: Array.from({ length: rows * cols }, (_, i) => shown[i]?.id ?? null),
      letters: 'none',
      gapMm: 3,
    };
    if (graphs.length > 12) notes.push(msg('The layout holds the first 12 panels; every panel has its own graph.'));
  }

  // Many panels: their tables go in a folder of their own, so the navigator stays tidy.
  const folders = many ? [...(p.folders ?? []), { id: uid('fld'), name: layout?.name ?? base, tableIds: tables.map((x) => x.id) }] : p.folders;
  return {
    project: {
      ...p,
      folders,
      tables: [...p.tables, ...tables],
      graphs: [...p.graphs, ...graphs],
      analyses: [...p.analyses, ...analyses],
      layouts: layout ? [...(p.layouts ?? []), layout] : p.layouts,
    },
    graphIds: graphs.map((g) => g.id),
    layoutId: layout?.id ?? null,
    notes,
  };
}
