/**
 * A graph picture that carries its own project: the PNG gets a text chunk holding a share
 * link to the graph, its table and the analyses it draws. Drop the picture back on the app
 * and the graph opens again, ready to edit. Nothing is uploaded; the link is the data.
 */
import type { Project } from '../model/types';
import { shareUrl } from './shareLink';

/** The PNG text chunk keyword for the link. */
export const PNG_LINK_KEY = 'ldgraph-link';

let CRC: Uint32Array | null = null;
function crc32(bytes: Uint8Array): number {
  if (!CRC) {
    CRC = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const isPng = (b: Uint8Array) => b.length > 8 && SIG.every((v, i) => b[i] === v);
const u32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;

/** The PNG with a tEXt chunk `key` = `value` added before its end, or the bytes unchanged if they aren't a PNG. */
export function addPngText(png: Uint8Array, key: string, value: string): Uint8Array {
  if (!isPng(png)) return png;
  const enc = new TextEncoder();
  const data = new Uint8Array([...enc.encode(key), 0, ...enc.encode(value)]);
  const type = enc.encode('tEXt');
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length);
  chunk.set(type, 4);
  chunk.set(data, 8);
  const forCrc = new Uint8Array(4 + data.length);
  forCrc.set(type, 0);
  forCrc.set(data, 4);
  view.setUint32(8 + data.length, crc32(forCrc));
  // Insert before IEND (the last 12 bytes).
  const at = png.length - 12;
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, at), 0);
  out.set(chunk, at);
  out.set(png.subarray(at), at + chunk.length);
  return out;
}

/** The text of chunk `key` in a PNG, or null. */
export function readPngText(png: Uint8Array, key: string): string | null {
  if (!isPng(png)) return null;
  const dec = new TextDecoder();
  let at = 8;
  while (at + 12 <= png.length) {
    const len = u32(png, at);
    const type = dec.decode(png.subarray(at + 4, at + 8));
    if (type === 'tEXt' || type === 'iTXt') {
      const data = png.subarray(at + 8, at + 8 + len);
      const z = data.indexOf(0);
      if (z > 0 && dec.decode(data.subarray(0, z)) === key) {
        // iTXt has compression flag, method, language and translated keyword before the text.
        let rest = data.subarray(z + 1);
        if (type === 'iTXt') {
          rest = rest.subarray(2);
          for (let k = 0; k < 2; k++) rest = rest.subarray(rest.indexOf(0) + 1);
        }
        return dec.decode(rest);
      }
    }
    if (type === 'IEND') break;
    at += 12 + len;
  }
  return null;
}

/** Just what one graph needs: its table, the analyses it draws from, and the project's info. */
export function graphProject(p: Project, graphId: string): Project | null {
  const g = p.graphs.find((x) => x.id === graphId);
  if (!g) return null;
  const want = new Set([g.options.fitFrom, g.options.comparisonsFrom, g.options.fromResults?.analysisId].filter(Boolean) as string[]);
  const analyses = p.analyses.filter((a) => want.has(a.id));
  const tableIds = new Set([g.tableId, ...analyses.map((a) => a.tableId)]);
  return {
    ...p,
    tables: p.tables.filter((t) => tableIds.has(t.id)),
    analyses,
    graphs: [g],
    layouts: [],
    folders: undefined,
    reports: undefined,
  } as Project;
}

/** The link that reopens one graph. */
export function graphLink(p: Project, graphId: string): string | null {
  const sub = graphProject(p, graphId);
  return sub ? shareUrl(sub) : null;
}

const SVG_META = /<metadata id="ldgraph-link">([^<]*)<\/metadata>/;

/** An SVG file with the link in a <metadata> element, which drawing programs keep and ignore. */
export function svgWithLink(svg: string, link: string): string {
  const esc = link.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return svg.replace(/<svg\b[^>]*>/, (open) => `${open}<metadata id="ldgraph-link">${esc}</metadata>`);
}

/** The link inside a dropped or pasted picture (PNG or SVG), if it holds one. */
export async function linkInPicture(f: Blob): Promise<string | null> {
  const bytes = new Uint8Array(await f.arrayBuffer());
  if (isPng(bytes)) return readPngText(bytes, PNG_LINK_KEY);
  if (f.type === 'image/svg+xml' || (f instanceof File && f.name.toLowerCase().endsWith('.svg'))) {
    const m = SVG_META.exec(new TextDecoder().decode(bytes));
    return m ? m[1].replace(/&lt;/g, '<').replace(/&amp;/g, '&') : null;
  }
  return null;
}
