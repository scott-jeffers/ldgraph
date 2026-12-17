/**
 * Maps load their outlines on demand (about 60 kB zipped), so a map graph draws a short note until
 * they arrive. Exports that render off screen call preloadMaps first.
 */
import { useEffect, useState } from 'react';
import type { DataTable, Graph, Project } from '../model/types';
import { EmptyNote } from './GraphSVG';
import { mapGraph } from './multiGraphsDraw';

type Geo = typeof import('./mapGeo');
let geo: Geo | null = null;
let loading: Promise<Geo> | null = null;

export function loadMapGeo(): Promise<Geo> {
  if (geo) return Promise.resolve(geo);
  loading ??= import('./mapGeo').then((m) => (geo = m));
  return loading;
}

/** Hands over outlines that were imported up front (the API server does, since it renders in one pass). */
export function setMapGeo(m: Geo) {
  geo = m;
}

/** Loads map outlines when any graph in the project is a map, so off-screen renders can draw them. */
export async function preloadMaps(project: Pick<Project, 'graphs'>): Promise<void> {
  if (project.graphs.some((g) => g.options.style === 'map')) await loadMapGeo();
}

export function MapGraph({ table, graph, W, H }: { table: DataTable; graph: Graph; W: number; H: number }) {
  const [, setReady] = useState(!!geo);
  useEffect(() => {
    if (!geo) void loadMapGeo().then(() => setReady(true));
  }, []);
  if (!geo) return <EmptyNote W={W} H={H} text="Loading the map…" />;
  return mapGraph(table, graph, W, H, geo);
}
