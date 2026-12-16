/** Export a rendered graph as SVG, PDF, a high-resolution PNG or TIFF, or copy it as a picture. */
import { APP_NAME } from '../brand';
import { msg } from '../i18n';

/** The picture formats a graph or layout can be exported as. */
export type PictureFormat = 'svg' | 'pdf' | 'png' | 'tiff';

export const PICTURE_FORMATS: { v: PictureFormat; label: string }[] = [
  { v: 'pdf', label: msg('PDF, vector with text') },
  { v: 'svg', label: msg('SVG, for journals and Illustrator') },
  { v: 'png', label: msg('PNG, 600 dpi') },
  { v: 'tiff', label: msg('TIFF, 600 dpi') },
];

export async function exportPicture(svg: SVGSVGElement, name: string, kind: PictureFormat) {
  if (kind === 'svg') return exportSVG(svg, name);
  if (kind === 'pdf') return exportPDF(svg, name);
  if (kind === 'tiff') return exportTIFF(svg, name);
  return exportPNG(svg, name);
}

export function svgString(svg: SVGSVGElement): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.removeAttribute('style');
  // Selection outlines and empty-panel prompts are for the screen only.
  clone.querySelectorAll('[data-screen-only]').forEach((n) => n.remove());
  // Element tags for right-click menus and keyboard focus are for the screen only too.
  clone.querySelectorAll('[data-el], [tabindex]').forEach((n) => {
    for (const a of ['data-el', 'data-i', 'data-a', 'data-b', 'data-v', 'data-x', 'tabindex']) n.removeAttribute(a);
  });
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
}

export function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function safeName(s: string) {
  return (s || 'graph').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'graph';
}

export function exportSVG(svg: SVGSVGElement, name: string) {
  download(`${safeName(name)}.svg`, new Blob([svgString(svg)], { type: 'image/svg+xml' }));
}

/** Render the SVG to a PNG at the given resolution. */
export async function pngBlob(svg: SVGSVGElement, dpi = 600): Promise<Blob> {
  const vb = svg.viewBox.baseVal;
  const scale = dpi / 96;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vb.width * scale);
  canvas.height = Math.round(vb.height * scale);
  const ctx = canvas.getContext('2d')!;
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svgString(svg)], { type: 'image/svg+xml' }));
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not render the graph image.'));
    img.src = url;
  });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  return new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not render the graph image.'))), 'image/png'));
}

export async function exportPNG(svg: SVGSVGElement, name: string, dpi = 600) {
  download(`${safeName(name)}-${dpi}dpi.png`, await pngBlob(svg, dpi));
}

/**
 * Put the graph on the clipboard as a 300 dpi PNG, which pastes as a picture into
 * slides and documents. The blob is passed as a promise so Safari keeps the click's
 * permission while it renders.
 */
export async function copyGraphImage(svg: SVGSVGElement): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write)
    throw new Error("This browser can't copy pictures. Use Export PNG instead.");
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob(svg, 300) })]);
}

/** Render the SVG to raw pixels at the given resolution, on white. */
async function pixels(svg: SVGSVGElement, dpi: number) {
  const vb = svg.viewBox.baseVal;
  const scale = dpi / 96;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vb.width * scale);
  canvas.height = Math.round(vb.height * scale);
  const ctx = canvas.getContext('2d')!;
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svgString(svg)], { type: 'image/svg+xml' }));
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Could not render the graph image.'));
    img.src = url;
  });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  return { data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
}

/** An uncompressed RGB TIFF at the given resolution, as many journals ask for. */
export async function tiffBlob(svg: SVGSVGElement, dpi = 600): Promise<Blob> {
  const { encodeTiff } = await import('./tiff');
  const px = await pixels(svg, dpi);
  return new Blob([encodeTiff(px.data, px.width, px.height, dpi) as BlobPart], { type: 'image/tiff' });
}

export async function exportTIFF(svg: SVGSVGElement, name: string, dpi = 600) {
  download(`${safeName(name)}-${dpi}dpi.tif`, await tiffBlob(svg, dpi));
}

/** A picture of the graph in any export format, with the file extension to use. */
export async function pictureBlob(svg: SVGSVGElement, kind: PictureFormat): Promise<{ blob: Blob; ext: string }> {
  if (kind === 'svg') return { blob: new Blob([svgString(svg)], { type: 'image/svg+xml' }), ext: 'svg' };
  if (kind === 'pdf') return { blob: await pdfBlob(svg), ext: 'pdf' };
  if (kind === 'tiff') return { blob: await tiffBlob(svg), ext: 'tif' };
  return { blob: await pngBlob(svg), ext: 'png' };
}

async function fontBase64(file: string): Promise<string> {
  const res = await fetch(`${import.meta.env.BASE_URL}fonts/arimo/${file}`);
  if (!res.ok) throw new Error('The PDF font could not be loaded.');
  const buf = new Uint8Array(await res.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * A vector PDF the size of the graph, with its text kept as text. The graph font is
 * embedded (Arimo, which has the same widths as Arial), so minus signs, superscripts
 * and Greek letters come out right.
 */
export async function pdfBlob(svg: SVGSVGElement): Promise<Blob> {
  return pdfPages([svg], svg.getAttribute('aria-label') ?? 'Graph');
}

/** Several pictures as one PDF, one page each, every page the size of its picture. */
export async function pdfPages(svgs: SVGSVGElement[], title: string): Promise<Blob> {
  const [{ jsPDF }, { svg2pdf }] = await Promise.all([import('jspdf'), import('svg2pdf.js')]);
  const pt = 72 / 96;
  const size = (svg: SVGSVGElement) => {
    const vb = svg.viewBox.baseVal;
    return { w: vb.width * pt, h: vb.height * pt };
  };
  const first = size(svgs[0]);
  const doc = new jsPDF({ unit: 'pt', format: [first.w, first.h], orientation: first.w > first.h ? 'landscape' : 'portrait', compress: true });
  // All four faces, so bold and italic words inside labels stay in the same typeface.
  const faces: [string, string][] = [
    ['Arimo-Regular.ttf', 'normal'],
    ['Arimo-Bold.ttf', 'bold'],
    ['Arimo-Italic.ttf', 'italic'],
    ['Arimo-BoldItalic.ttf', 'bolditalic'],
  ];
  const data = await Promise.all(faces.map(([file]) => fontBase64(file)));
  faces.forEach(([file, style], k) => {
    doc.addFileToVFS(file, data[k]);
    doc.addFont(file, 'Arimo', style);
  });
  for (const [k, svg] of svgs.entries()) {
    const { w, h } = size(svg);
    if (k > 0) doc.addPage([w, h], w > h ? 'landscape' : 'portrait');
    // Parse a clean copy of the exported SVG so screen-only parts stay out, and point its text at the embedded font.
    const clean = new DOMParser().parseFromString(svgString(svg), 'image/svg+xml').documentElement as unknown as SVGSVGElement;
    clean.querySelectorAll('[font-family]').forEach((n) => n.setAttribute('font-family', 'Arimo'));
    clean.setAttribute('font-family', 'Arimo');
    // svg2pdf needs the element in the document to resolve styles.
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden';
    host.appendChild(document.importNode(clean, true));
    document.body.appendChild(host);
    try {
      await svg2pdf(host.firstElementChild as Element, doc, { x: 0, y: 0, width: w, height: h });
    } finally {
      host.remove();
    }
  }
  doc.setProperties({ title, creator: APP_NAME });
  return doc.output('blob');
}

export async function exportPDF(svg: SVGSVGElement, name: string) {
  download(`${safeName(name)}.pdf`, await pdfBlob(svg));
}
