/** Export every graph in the project at once, as one zip of pictures in the chosen format. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { zipSync } from 'fflate';
import { GraphSVG } from '../graph/GraphSVG';
import { graphOutputs } from '../graph/outputs';
import { download, pictureBlob, safeName, type PictureFormat } from '../graph/exportGraph';
import type { Project } from '../model/types';

export async function exportAllGraphs(project: Project, kind: PictureFormat, onProgress?: (done: number, total: number) => void): Promise<number> {
  const files: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  const graphs = project.graphs.filter((g) => project.tables.some((t) => t.id === g.tableId));
  // Graphs render into a hidden holder so fonts and sizes resolve as on screen.
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden';
  document.body.appendChild(host);
  try {
    for (const [k, g] of graphs.entries()) {
      const t = project.tables.find((x) => x.id === g.tableId)!;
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
