/** Export a rendered graph as a standalone SVG file or a high-resolution PNG. */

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
