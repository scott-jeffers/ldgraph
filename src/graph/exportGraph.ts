/** Export a rendered graph as SVG, PDF, a high-resolution PNG or TIFF, or copy it as a picture. */
import { pdfFontFile, pdfFontFor } from './fonts';
import { APP_NAME } from '../brand';
import { msg } from '../i18n';
import { PNG_LINK_KEY, addPngText, svgWithLink } from '../io/pngLink';

/** The picture formats a graph or layout can be exported as. */
export type PictureFormat = 'svg' | 'pdf' | 'png' | 'tiff';

export const PICTURE_FORMATS: { v: PictureFormat; label: string }[] = [
  { v: 'pdf', label: msg('PDF, vector with text') },
  { v: 'svg', label: msg('SVG, for journals and Illustrator') },
  { v: 'png', label: msg('PNG, 600 dpi') },
  { v: 'tiff', label: msg('TIFF, 600 dpi') },
];

/** `link`, when given, goes inside PNG and SVG files so dropping the file back reopens the graph. */
export async function exportPicture(svg: SVGSVGElement, name: string, kind: PictureFormat, link?: string | null) {
  if (kind === 'svg') return exportSVG(svg, name, link);
  if (kind === 'pdf') return exportPDF(svg, name);
  if (kind === 'tiff') return exportTIFF(svg, name);
  return exportPNG(svg, name, 600, link);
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

export function exportSVG(svg: SVGSVGElement, name: string, link?: string | null) {
  const text = svgString(svg);
  download(`${safeName(name)}.svg`, new Blob([link ? svgWithLink(text, link) : text], { type: 'image/svg+xml' }));
}

/**
 * The SVG as a picture source for PNG and TIFF. A picture can't use the page's fonts, so the
 * free twins of the fonts it uses (other than Arial, which every system has) go inside it.
 */
async function rasterSource(svg: SVGSVGElement): Promise<string> {
  const text = svgString(svg);
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  const fams = new Set<ReturnType<typeof pdfFontFor>>();
  [doc, ...doc.querySelectorAll('[font-family]')].forEach((n) => fams.add(pdfFontFor(n.getAttribute('font-family'))));
  fams.delete('arimo');
  if (!fams.size) return text;
  const twin = { tinos: 'Tinos', gelasio: 'Gelasio', carlito: 'Carlito', caladea: 'Caladea', cousine: 'Cousine', arimo: 'Arimo' } as const;
  const rules: string[] = [];
  for (const fam of fams)
    for (const [style, w, st] of [['normal', 400, 'normal'], ['bold', 700, 'normal'], ['italic', 400, 'italic']] as const) {
      try {
        rules.push(`@font-face{font-family:${twin[fam]};font-weight:${w};font-style:${st};src:url(data:font/ttf;base64,${await fontBase64(pdfFontFile(fam, style))})}`);
      } catch {
        // Offline without the file: the system's own font, or a generic one, draws the text.
      }
    }
  if (!rules.length) return text;
  const style = doc.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = rules.join('\n');
  doc.insertBefore(style, doc.firstChild);
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(doc);
}

/** Render the SVG to a PNG at the given resolution. */
export async function pngBlob(svg: SVGSVGElement, dpi = 600, link?: string | null): Promise<Blob> {
  const plain = await plainPng(svg, dpi);
  if (!link) return plain;
  return new Blob([addPngText(new Uint8Array(await plain.arrayBuffer()), PNG_LINK_KEY, link) as BlobPart], { type: 'image/png' });
}

async function plainPng(svg: SVGSVGElement, dpi: number): Promise<Blob> {
  const vb = svg.viewBox.baseVal;
  const scale = dpi / 96;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vb.width * scale);
  canvas.height = Math.round(vb.height * scale);
  const ctx = canvas.getContext('2d')!;
  const img = new Image();
  const url = URL.createObjectURL(new Blob([await rasterSource(svg)], { type: 'image/svg+xml' }));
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

export async function exportPNG(svg: SVGSVGElement, name: string, dpi = 600, link?: string | null) {
  download(`${safeName(name)}-${dpi}dpi.png`, await pngBlob(svg, dpi, link));
}

/**
 * Put the graph on the clipboard as a 300 dpi PNG, which pastes as a picture into
 * slides and documents. The blob is passed as a promise so Safari keeps the click's
 * permission while it renders.
 */
export async function copyGraphImage(svg: SVGSVGElement, link?: string | null, withLinkText = false): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write)
    throw new Error("This browser can't copy pictures. Use Export PNG instead.");
  const png = pngBlob(svg, 300, link);
  if (!link || !withLinkText) {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return;
  }
  // Picture, a web-page version (the picture with the link under it) and the bare link, so
  // mail and documents get a clickable link and chat boxes get the address.
  const html = png.then(async (b) => {
    const data = await blobDataUrl(b);
    const label = msg('Open this graph in {app}').replace('{app}', APP_NAME);
    return new Blob([`<div><img src="${data}" alt="" style="max-width:100%"><br><a href="${escapeAttr(link)}">${label}</a></div>`], { type: 'text/html' });
  });
  const items: Record<string, Promise<Blob>> = { 'image/png': png, 'text/plain': Promise.resolve(new Blob([link], { type: 'text/plain' })), 'text/html': html };
  try {
    await navigator.clipboard.write([new ClipboardItem(items)]);
  } catch {
    // Some browsers take only one kind at a time: the link matters most here.
    await navigator.clipboard.writeText(link);
  }
}

const escapeAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function blobDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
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
  const url = URL.createObjectURL(new Blob([await rasterSource(svg)], { type: 'image/svg+xml' }));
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
  const res = await fetch(`${import.meta.env.BASE_URL}fonts/${file}`);
  if (!res.ok) throw new Error('The PDF font could not be loaded.');
  const buf = new Uint8Array(await res.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * A vector PDF the size of the graph, with its text kept as text. The graph's fonts are
 * embedded (free fonts with the same widths as Arial, Times New Roman and the others; see
 * graph/fonts.ts), so minus signs, superscripts and Greek letters come out right.
 */
export async function pdfBlob(svg: SVGSVGElement): Promise<Blob> {
  return pdfPages([svg], svg.getAttribute('aria-label') ?? 'Graph');
}

const FACES = ['normal', 'bold', 'italic', 'bolditalic'] as const;

/** The PDF family each element's text is drawn in, from the nearest font-family attribute. */
function pdfFamilies(root: Element): Set<ReturnType<typeof pdfFontFor>> {
  const used = new Set<ReturnType<typeof pdfFontFor>>();
  const walk = (el: Element, inherited: string) => {
    const own = el.getAttribute('font-family');
    const fam = own ? pdfFontFor(own) : inherited;
    if (own) el.setAttribute('font-family', fam);
    if (el.tagName.toLowerCase() === 'text' || el.tagName.toLowerCase() === 'tspan') used.add(fam as ReturnType<typeof pdfFontFor>);
    for (const c of el.children) walk(c, fam);
  };
  const top = pdfFontFor(root.getAttribute('font-family'));
  root.setAttribute('font-family', top);
  for (const c of root.children) walk(c, top);
  return used;
}

/** A length attribute in px, or undefined when it is missing or relative (%, mm, em…). */
function pxLen(v: string | null): number | undefined {
  if (v == null || v === '') return undefined;
  const n = Number(v.replace(/px$/, ''));
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Replace every <svg> nested inside the root with a <g> that carries the same placement
 * and viewBox scaling. The PDF step draws nested <svg> elements at their own size, ignoring
 * the box they sit in, so a layout's panels came out tiny in the page corners.
 */
export function flattenNestedSvgs(root: Element): void {
  const vbOf = (el: Element) => {
    const v = el.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
    return v && v.length === 4 && v.every(Number.isFinite) && v[2] > 0 && v[3] > 0 ? v : null;
  };
  const walk = (parent: Element, vpW: number, vpH: number) => {
    for (const el of Array.from(parent.childNodes).filter((n): n is Element => n.nodeType === 1)) {
      if (el.tagName.toLowerCase() !== 'svg') {
        walk(el, vpW, vpH);
        continue;
      }
      const x = pxLen(el.getAttribute('x')) ?? 0;
      const y = pxLen(el.getAttribute('y')) ?? 0;
      const w = pxLen(el.getAttribute('width')) ?? vpW;
      const h = pxLen(el.getAttribute('height')) ?? vpH;
      const vb = vbOf(el);
      let t = `translate(${x} ${y})`;
      let innerW = w;
      let innerH = h;
      if (vb) {
        const [vx, vy, vw, vh] = vb;
        const par = (el.getAttribute('preserveAspectRatio') ?? 'xMidYMid meet').trim();
        let sx = w / vw;
        let sy = h / vh;
        let dx = 0;
        let dy = 0;
        if (!par.startsWith('none')) {
          const slice = /slice/.test(par);
          const k = slice ? Math.max(sx, sy) : Math.min(sx, sy);
          sx = sy = k;
          const ax = /xMax/.test(par) ? 1 : /xMin/.test(par) ? 0 : 0.5;
          const ay = /YMax/.test(par) ? 1 : /YMin/.test(par) ? 0 : 0.5;
          dx = (w - vw * k) * ax;
          dy = (h - vh * k) * ay;
        }
        t += ` translate(${dx} ${dy}) scale(${sx} ${sy}) translate(${-vx} ${-vy})`;
        innerW = vw;
        innerH = vh;
      }
      const g = el.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('transform', t);
      // Keep inherited text and paint settings that were set on the nested picture.
      for (const a of Array.from(el.attributes)) {
        if (!['x', 'y', 'width', 'height', 'viewBox', 'preserveAspectRatio', 'xmlns', 'style', 'role', 'aria-label', 'overflow'].includes(a.name)) g.setAttribute(a.name, a.value);
      }
      while (el.firstChild) g.appendChild(el.firstChild);
      el.parentNode!.replaceChild(g, el);
      walk(g, innerW, innerH);
    }
  };
  const vb = vbOf(root);
  walk(root, vb ? vb[2] : pxLen(root.getAttribute('width')) ?? 0, vb ? vb[3] : pxLen(root.getAttribute('height')) ?? 0);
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
  // Parse a clean copy of each exported SVG so screen-only parts stay out, and point its text at the embedded fonts.
  const cleans = svgs.map((svg) => new DOMParser().parseFromString(svgString(svg), 'image/svg+xml').documentElement as unknown as SVGSVGElement);
  cleans.forEach(flattenNestedSvgs);
  const used = new Set<ReturnType<typeof pdfFontFor>>(['arimo']);
  for (const c of cleans) for (const f of pdfFamilies(c)) used.add(f);
  // All four faces of each font used, so bold and italic words inside labels stay in the same typeface.
  for (const fam of used) {
    const files = FACES.map((st) => pdfFontFile(fam, st));
    let data: string[];
    try {
      data = await Promise.all(files.map((f) => fontBase64(f)));
    } catch (e) {
      // Offline without this font: its text falls back to Arimo rather than failing the export.
      if (fam === 'arimo') throw e;
      for (const c of cleans) c.querySelectorAll(`[font-family="${fam}"]`).forEach((n) => n.setAttribute('font-family', 'arimo'));
      if (cleans.some((c) => c.getAttribute('font-family') === fam)) cleans.forEach((c) => c.getAttribute('font-family') === fam && c.setAttribute('font-family', 'arimo'));
      continue;
    }
    FACES.forEach((style, k) => {
      const file = files[k].replace('/', '-');
      doc.addFileToVFS(file, data[k]);
      doc.addFont(file, fam, style);
    });
  }
  for (const [k, svg] of svgs.entries()) {
    const { w, h } = size(svg);
    if (k > 0) doc.addPage([w, h], w > h ? 'landscape' : 'portrait');
    // svg2pdf needs the element in the document to resolve styles.
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden';
    host.appendChild(document.importNode(cleans[k], true));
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
