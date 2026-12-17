import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { decodeProject, encodeProject } from '../src/io/shareLink';
import { recalcProject } from '../src/model/formula';
import { runAnalysis } from '../src/analysis/run';
import { GraphSVG } from '../src/graph/GraphSVG';
import { graphOutputs, graphSource } from '../src/graph/outputs';
import { LayoutSVG } from '../src/components/LayoutView';
import { reportHtml } from '../src/io/report';

// Share links made by past versions (see tests/fixtures/share-links/README.md). Every one must
// keep opening, drawing and computing the same, forever.
const DIR = 'tests/fixtures/share-links';
const links = readdirSync(DIR).filter((f) => f.endsWith('.txt') && !f.endsWith('.test.ts.txt'));

/** A short, stable digest of an analysis result: its labels and values, first tab. */
function digest(out: ReturnType<typeof runAnalysis>): string[] {
  if (out.error) return [`error: ${out.error}`];
  const tab = out.tabs[0];
  return (tab?.rows ?? []).slice(0, 12).map((r) => `${r.label}: ${r.values ? r.values.join(' | ') : r.value}`);
}

describe('golden share links', () => {
  it('has links from past versions', () => {
    expect(links.length).toBeGreaterThanOrEqual(2);
  });
  for (const f of links) {
    describe(f, () => {
      const hash = readFileSync(`${DIR}/${f}`, 'utf8').trim();
      const p = decodeProject(hash);
      it('opens with every table, graph, analysis and layout', () => {
        expect(p.tables.length).toBeGreaterThan(0);
        expect(p.graphs.length).toBeGreaterThan(0);
        expect(p.analyses.length).toBeGreaterThan(0);
        expect(p.layouts?.length).toBeGreaterThan(0);
      });
      it('draws every graph and layout', () => {
        for (const g of p.graphs) {
          const raw = p.tables.find((t) => t.id === g.tableId)!;
          const t = graphSource(p, g, raw);
          const svg = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g, ...graphOutputs(p, g, t) }));
          expect(svg).toMatch(/^<svg/);
        }
        for (const l of p.layouts ?? []) expect(renderToStaticMarkup(createElement(LayoutSVG, { layout: l, project: p }))).toMatch(/^<svg/);
      });
      it('computes the same results', () => {
        const got = Object.fromEntries(p.analyses.map((a) => [a.name + ' / ' + (p.tables.find((t) => t.id === a.tableId)?.name ?? ''), digest(runAnalysis(a, p.tables.find((t) => t.id === a.tableId)))]));
        const file = `${DIR}/${f.replace(/\.txt$/, '.expect.json')}`;
        if (!existsSync(file) || process.env.UPDATE_GOLDEN) writeFileSync(file, JSON.stringify(got, null, 1) + '\n');
        expect(got).toEqual(JSON.parse(readFileSync(file, 'utf8')));
      });
      it('prints every report it holds', () => {
        const draw = (q: typeof p, id: string) => renderToStaticMarkup(createElement(LayoutSVG, { layout: q.layouts!.find((l) => l.id === id)!, project: q }));
        for (const r of p.reports ?? []) {
          const html = reportHtml(p, r, draw);
          expect(html).toContain('<svg');
          expect(html).not.toContain('could not be drawn');
        }
      });
      it('keeps the values its formulas gave', () => {
        expect(recalcProject(p)).toBe(p);
      });
      it('survives being shared again by this version', () => {
        expect(decodeProject(encodeProject(p))).toEqual(p);
      });
    });
  }
});
