/**
 * Graph pictures: the app's SVG drawn to PNG with resvg (WebAssembly, MPL-2.0,
 * https://github.com/thx/resvg-js). Workers have no system fonts, so the graphs' Arial
 * falls back to Arimo, an open font with the same letter widths (SIL OFL 1.1, fonts/).
 */
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import wasm from '@resvg/resvg-wasm/index_bg.wasm';
import regular from '../fonts/Arimo-Regular.ttf';
import bold from '../fonts/Arimo-Bold.ttf';

let ready: Promise<void> | null = null;
const fonts = [new Uint8Array(regular), new Uint8Array(bold)];

/** PNG at twice the graph's on-screen size: sharp in a chat, and cheap to draw (about 8 ms). The SVG is for print. */
export async function svgToPng(svg: string): Promise<Uint8Array<ArrayBuffer>> {
  ready ??= initWasm(wasm);
  await ready;
  const r = new Resvg(svg, {
    fitTo: { mode: 'zoom', value: 2 },
    background: '#ffffff',
    font: { fontBuffers: fonts, loadSystemFonts: false, defaultFontFamily: 'Arimo', sansSerifFamily: 'Arimo' },
  });
  const png = r.render().asPng();
  r.free();
  return png as Uint8Array<ArrayBuffer>;
}
