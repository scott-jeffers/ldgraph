/** Export every graph in the project at once, as one zip of pictures in the chosen format. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { zipSync } from 'fflate';
import { GraphSVG } from '../graph/GraphSVG';
import { preloadMaps } from '../graph/mapDraw';
import { graphOutputs, graphSource } from '../graph/outputs';
import { download, pictureBlob, safeName, type PictureFormat } from '../graph/exportGraph';
import type { Project } from '../model/types';
import { useUI } from '../model/ui';

export async function exportAllGraphs(project: Project, kind: PictureFormat, onProgress?: (done: number, total: number) => void, only?: string[]): Promise<number> {
  await preloadMaps(project);
  const files: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  const graphs = project.graphs.filter((g) => project.tables.some((t) => t.id === g.tableId) && (!only || only.includes(g.id)));
  // Graphs render into a hidden holder so fonts and sizes resolve as on screen.
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden';
  document.body.appendChild(host);
  try {
    for (const [k, g] of graphs.entries()) {
      const t = graphSource(project, g, project.tables.find((x) => x.id === g.tableId)!);
      host.innerHTML = renderToStaticMarkup(createElement(GraphSVG, { table: t, graph: g, ...graphOutputs(project, g, t) }));
      const svg = host.querySelector('svg');
      if (!svg) continue;
      const { blob, ext } = await pictureBlob(svg, kind);
      let name = safeName(g.name);
      for (let n = 2; used.has(name); n++) name = `${safeName(g.name)}-${n}`;
      used.add(name);
      files[`${name}.${ext}`] = new Uint8Array(await blob.arrayBuffer());
      onProgress?.(k + 1, graphs.length);
    }
  } finally {
    host.remove();
  }
  const n = Object.keys(files).length;
  if (n) download(`${safeName(project.info.title)}-graphs-${kind}.zip`, new Blob([zipSync(files, { level: kind === 'svg' ? 6 : 0 }) as BlobPart], { type: 'application/zip' }));
  return n;
}

/**
 * Every figure layout as one PDF, a page each in navigator order, so a paper's figures
 * travel as a single file. Returns the number of pages.
 */
export async function exportLayoutsPdf(project: Project): Promise<number> {
  const layouts = project.layouts ?? [];
  if (!layouts.length) return 0;
  const [{ LayoutSVG }, { pdfPages }] = await Promise.all([import('../components/LayoutView'), import('../graph/exportGraph')]);
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden';
  document.body.appendChild(host);
  try {
    const svgs: SVGSVGElement[] = [];
    for (const l of layouts) {
      const box = document.createElement('div');
      box.innerHTML = renderToStaticMarkup(createElement(LayoutSVG, { layout: l, project }));
      host.appendChild(box);
      const svg = box.querySelector('svg');
      if (svg) svgs.push(svg);
    }
    if (!svgs.length) return 0;
    download(`${safeName(project.info.title)}-figures.pdf`, await pdfPages(svgs, `${project.info.title} figures`));
    return svgs.length;
  } finally {
    host.remove();
  }
}

/** exportLayoutsPdf with progress and the outcome shown as notices. */
export function exportLayoutsWithNotice(project: Project): void {
  const { toast } = useUI.getState();
  toast('Making the PDF…');
  exportLayoutsPdf(project)
    .then((n) => toast(`Downloaded ${n} layout page${n === 1 ? '' : 's'} in one PDF.`))
    .catch((err) => toast(err instanceof Error ? err.message : String(err)));
}
