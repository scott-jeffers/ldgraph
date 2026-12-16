/**
 * Typefaces for graphs, layouts and tables. Each is named the way people know it and drawn
 * with that font where the computer has it. PDFs embed a free font with the same letter widths
 * (Arimo, Tinos, Gelasio, Carlito, Caladea, Cousine, under the SIL Open Font License), so text
 * keeps its place in the PDF, and on computers without the named font the free one is used.
 */
import { msg } from '../i18n';

export type FontId = 'arial' | 'helvetica' | 'times' | 'georgia' | 'calibri' | 'cambria' | 'courier';

export interface FontInfo {
  id: FontId;
  /** The name people pick it by. */
  name: string;
  /** CSS font-family list: the named font, its free twin, then a generic family. */
  css: string;
  /** Folder under public/fonts and the family name used in the PDF. */
  pdf: 'arimo' | 'tinos' | 'gelasio' | 'carlito' | 'caladea' | 'cousine';
  kind: string;
  /** Average glyph width in em, for sizing labels before they are drawn. */
  em: number;
}

export const FONTS: FontInfo[] = [
  { id: 'arial', em: 0.55, name: 'Arial', css: 'Arial, Arimo, Helvetica, sans-serif', pdf: 'arimo', kind: msg('sans serif, the default') },
  { id: 'helvetica', em: 0.55, name: 'Helvetica', css: 'Helvetica, Arial, Arimo, sans-serif', pdf: 'arimo', kind: msg('sans serif') },
  { id: 'calibri', em: 0.5, name: 'Calibri', css: 'Calibri, Carlito, sans-serif', pdf: 'carlito', kind: msg('sans serif') },
  { id: 'times', em: 0.5, name: 'Times New Roman', css: '"Times New Roman", Times, Tinos, serif', pdf: 'tinos', kind: msg('serif') },
  { id: 'georgia', em: 0.56, name: 'Georgia', css: 'Georgia, Gelasio, serif', pdf: 'gelasio', kind: msg('serif') },
  { id: 'cambria', em: 0.53, name: 'Cambria', css: 'Cambria, Caladea, serif', pdf: 'caladea', kind: msg('serif') },
  { id: 'courier', em: 0.6, name: 'Courier New', css: '"Courier New", Courier, Cousine, monospace', pdf: 'cousine', kind: msg('monospaced') },
];

export const DEFAULT_FONT: FontId = 'arial';

export function fontInfo(id: string | undefined | null): FontInfo {
  return FONTS.find((f) => f.id === id) ?? FONTS[0];
}

/** The CSS family list for a font id (Arial when unset). */
export const fontCss = (id: string | undefined | null) => fontInfo(id).css;

/** Which embedded PDF font a CSS family list asks for. */
export function pdfFontFor(css: string | null | undefined): FontInfo['pdf'] {
  const s = (css ?? '').toLowerCase();
  return FONTS.find((f) => s.startsWith(f.css.toLowerCase().split(',')[0]))?.pdf ?? 'arimo';
}

/** File name of one face of an embedded PDF font. */
export function pdfFontFile(pdf: FontInfo['pdf'], style: 'normal' | 'bold' | 'italic' | 'bolditalic'): string {
  const fam = pdf[0].toUpperCase() + pdf.slice(1);
  const face = { normal: 'Regular', bold: 'Bold', italic: 'Italic', bolditalic: 'BoldItalic' }[style];
  return `${pdf}/${fam}-${face}.ttf`;
}

/** Text sizes offered in menus, in points. Any size from 4 to 72 can be typed. */
export const TEXT_SIZES = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 24];
export const MIN_PT = 4;
export const MAX_PT = 72;
export const clampPt = (pt: number) => Math.max(MIN_PT, Math.min(MAX_PT, Math.round(pt * 2) / 2));

/** The next size up or down the list, for Larger and Smaller. */
export function stepSize(pt: number, dir: 1 | -1): number {
  if (dir > 0) return TEXT_SIZES.find((s) => s > pt + 1e-9) ?? clampPt(pt + 6);
  return [...TEXT_SIZES].reverse().find((s) => s < pt - 1e-9) ?? clampPt(pt - 1);
}

/**
 * @font-face rules for the free twins, so screens and picture exports draw the right shape
 * even where the named font is missing. Served from the app's own files.
 */
export function fontFaceCss(base: string): string {
  const fams: [string, FontInfo['pdf']][] = [
    ['Arimo', 'arimo'],
    ['Tinos', 'tinos'],
    ['Gelasio', 'gelasio'],
    ['Carlito', 'carlito'],
    ['Caladea', 'caladea'],
    ['Cousine', 'cousine'],
  ];
  const faces = [
    ['normal', 400, 'normal'],
    ['bold', 700, 'normal'],
    ['italic', 400, 'italic'],
    ['bolditalic', 700, 'italic'],
  ] as const;
  return fams
    .flatMap(([fam, dir]) => faces.map(([style, w, st]) => `@font-face{font-family:${fam};font-weight:${w};font-style:${st};font-display:swap;src:url(${base}fonts/${pdfFontFile(dir, style)}) format("truetype")}`))
    .join('\n');
}
