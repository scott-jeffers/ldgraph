/**
 * A table for a paper or slides: a new free-form layout page holding one table item, sized
 * to the table, styled in the journal look. It follows its results or data like a graph does,
 * and exports from the layout as PNG, SVG, PDF or TIFF.
 */
import { useStore } from './store';
import { uid } from './ids';
import { layoutTableData, tableSources } from './layoutTable';
import { tableNaturalMm } from '../graph/layoutTableDraw';
import type { Layout, LayoutItem } from './types';

const MARGIN = 8;
const PT = 10;

/** Make the page and open it, with the table chosen. Returns the new layout's id, or null when the source is gone. */
export function makePresentationTable(src: { analysisId: string; tab?: number } | { tableId: string }): string | null {
  const s = useStore.getState();
  const p = s.project;
  const key = 'analysisId' in src ? `a:${src.analysisId}:${src.tab ?? 0}` : `t:${src.tableId}`;
  const found = tableSources(p).find((x) => x.key === key);
  if (!found) return null;
  const draft: LayoutItem = { id: uid('it'), kind: 'table', ...found.patch, fontSize: PT, tableStyle: 'journal', x: MARGIN, y: MARGIN, w: 100, h: 60 };
  const data = layoutTableData(p, draft);
  if (!data) return null;
  const nat = tableNaturalMm(data, PT);
  // Wide tables get a slide-wide page, and text shrinks to fit (down to 5 pt), so nothing runs off.
  const w = Math.min(254, Math.max(60, nat.w));
  const h = Math.min(400, Math.max(20, nat.h));
  const item: LayoutItem = { ...draft, w, h };
  const n = (p.layouts?.length ?? 0) + 1;
  const l: Layout = {
    id: uid('lay'),
    name: `Table ${n}: ${data.title}`.slice(0, 80),
    widthMm: Math.round(w + 2 * MARGIN),
    heightMm: Math.round(h + 2 * MARGIN),
    rows: 1,
    cols: 1,
    panels: [null],
    letters: 'none',
    gapMm: 4,
    mode: 'free',
    items: [item],
  };
  s.update((q) => ({ ...q, layouts: [...(q.layouts ?? []), l] }));
  s.select({ kind: 'layout', id: l.id });
  return l.id;
}
