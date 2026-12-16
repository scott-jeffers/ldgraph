/**
 * Draws a results tab or data table on a layout page, ready for a paper or a slide. Four looks:
 * journal (a rule above and below the header and one under the last row, no vertical lines),
 * grid (every cell ruled), banded (a colored header and alternate rows shaded) and plain (one
 * rule under the header). Text shrinks (down to 5 pt) to fit the box's width; rows that don't
 * fit the height are counted in a last line.
 */
import type { LayoutTableData } from '../model/layoutTable';
import type { LayoutItem } from '../model/types';
import { fontInfo } from './fonts';

const PX = 96 / 72;
const PX_PER_MM = 96 / 25.4;
const isNumberLike = (s: string) => /^[\s−\-+<>=≤≥~]*[\d.]/.test(s) && !/[a-df-z]{3,}/i.test(s);

export type TableLook = Pick<LayoutItem, 'tableStyle' | 'fontFamily' | 'headerColor'>;

/** Readable text on a header color: white on dark colors, ink on light ones. */
export function inkOn(hex: string | undefined): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return '#000';
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.4 ? '#fff' : '#000';
}

/** Header fills offered for tables: none, a light tint, then dark fills with white text. */
export const HEADER_COLORS = ['', '#ECEEF8', '#E8F4F2', '#3B4BA8', '#00796B', '#1E1C3B', '#6B6B6B'];

function measure(d: LayoutTableData, em: number) {
  const nCols = Math.max(d.columns.length, ...d.rows.map((r) => (r.section ? 1 : r.cells.length)), 1);
  const colText = (c: number) => [d.columns[c] ?? '', ...d.rows.filter((r) => !r.section).map((r) => r.cells[c] ?? '')];
  const width = (s: string, pt: number) => s.length * pt * PX * em;
  const pad = 6;
  const natural = (pt: number) => Array.from({ length: nCols }, (_, c) => Math.max(...colText(c).map((s) => width(s, pt))) + pad * 2);
  return { nCols, natural, pad };
}

/** The size a table item needs to show every row at its text size, in mm, with a little room. */
export function tableNaturalMm(d: LayoutTableData, pt: number, look?: TableLook): { w: number; h: number } {
  const { natural } = measure(d, fontInfo(look?.fontFamily).em);
  const w = natural(pt).reduce((a, b) => a + b, 0);
  const lineH = pt * PX * 1.45;
  const h = (d.title ? lineH * 1.1 : 0) + (d.columns.some((c) => c) ? lineH : 0) + d.rows.length * lineH + 8;
  return { w: Math.ceil(w / PX_PER_MM) + 2, h: Math.ceil(h / PX_PER_MM) + 2 };
}

export function layoutTableSvg(id: string, d: LayoutTableData, x: number, y: number, w: number, h: number, pt0: number, look: TableLook = {}) {
  const style = look.tableStyle ?? 'journal';
  const font = fontInfo(look.fontFamily);
  const { nCols, natural, pad } = measure(d, font.em);
  // Shrink the text until every column fits, but no smaller than 5 pt.
  const want = natural(pt0).reduce((a, b) => a + b, 0);
  const pt = want > w ? Math.max(5, (pt0 * w) / want) : pt0;
  const nat = natural(pt);
  const total = nat.reduce((a, b) => a + b, 0);
  // Spare room goes to the first column; a tight box squeezes every column alike.
  const cols = total <= w ? nat.map((v, c) => (c === 0 ? v + (w - total) : v)) : nat.map((v) => (v * w) / total);
  const lefts = cols.map((_, c) => cols.slice(0, c).reduce((a, b) => a + b, 0));
  const fs = pt * PX;
  const lineH = fs * 1.45;
  const titleH = d.title ? lineH * 1.1 : 0;
  const headH = d.columns.some((c) => c) ? lineH : 0;
  const fit = Math.max(0, Math.floor((h - titleH - headH - 4) / lineH));
  const overflow = d.rows.length > fit;
  const shown = overflow ? d.rows.slice(0, Math.max(0, fit - 1)) : d.rows;
  const top = y + titleH;
  const bodyTop = top + headH;
  const headFill = look.headerColor || (style === 'banded' ? '#3B4BA8' : style === 'grid' ? '#ECEEF8' : '');
  const headInk = headFill ? inkOn(headFill) : '#000';
  // A list of label and value (no column headings) reads best with every value left-aligned.
  const list = !d.columns.some((c) => c);
  const cell = (s: string, c: number, yy: number, bold = false, fill = '#000') => {
    const right = c > 0 && !list && isNumberLike(s);
    return (
      <text key={c} x={right ? x + lefts[c] + cols[c] - pad : x + lefts[c] + (c === 0 && style === 'journal' && !headFill ? 0 : pad)} y={yy} dy="0.32em" textAnchor={right ? 'end' : 'start'} fontSize={fs} fontWeight={bold ? 700 : 400} fill={fill}>
        {s}
      </text>
    );
  };
  const rowsH = (shown.length + (overflow ? 1 : 0)) * lineH;
  const endY = Math.min(bodyTop + rowsH + 2, y + h - 0.5);
  const rowTop = (k: number) => bodyTop + k * lineH + 1;
  return (
    <g fontFamily={font.css}>
      <clipPath id={`tclip-${id}`}>
        <rect x={x} y={y} width={w} height={h} />
      </clipPath>
      <g clipPath={`url(#tclip-${id})`} fill="#000">
        {d.title && (
          <text x={x} y={y + lineH * 0.55} dy="0.32em" fontSize={fs} fontWeight={700}>
            {d.title}
          </text>
        )}
        {headFill && headH > 0 && <rect x={x} y={top} width={w} height={headH} fill={headFill} />}
        {style === 'banded' &&
          shown.map((r, k) =>
            r.section ? (
              <rect key={`b${k}`} x={x} y={rowTop(k) - 1} width={w} height={lineH} fill={headFill} />
            ) : k % 2 === 1 ? (
              <rect key={`b${k}`} x={x} y={rowTop(k) - 1} width={w} height={lineH} fill="#ECEEF8" />
            ) : null,
          )}
        {style === 'journal' && <line x1={x} x2={x + w} y1={top} y2={top} stroke="#000" strokeWidth={0.9} />}
        {headH > 0 && (
          <>
            {d.columns.map((c, k) => cell(c, k, top + lineH / 2, true, headInk))}
            {style !== 'banded' && <line x1={x} x2={x + w} y1={bodyTop} y2={bodyTop} stroke="#000" strokeWidth={style === 'plain' ? 0.7 : 0.5} />}
          </>
        )}
        {shown.map((r, k) => {
          const yy = bodyTop + (k + 0.5) * lineH + 1;
          return <g key={k}>{r.section ? cell(r.cells[0] ?? '', 0, yy, true, style === 'banded' ? headInk : '#000') : r.cells.map((s, c) => cell(s, c, yy))}</g>;
        })}
        {overflow && (
          <text x={x} y={bodyTop + (shown.length + 0.5) * lineH + 1} dy="0.32em" fontSize={fs} fontStyle="italic" fill="#555">
            {`… and ${d.rows.length - shown.length} more row${d.rows.length - shown.length === 1 ? '' : 's'}`}
          </text>
        )}
        {style === 'journal' && <line x1={x} x2={x + w} y1={endY} y2={endY} stroke="#000" strokeWidth={0.9} />}
        {style === 'grid' && (
          <g stroke="#777" strokeWidth={0.5} fill="none">
            <rect x={x + 0.25} y={top} width={w - 0.5} height={endY - top} />
            {Array.from({ length: shown.length + (overflow ? 1 : 0) - 1 }, (_, k) => (
              <line key={`h${k}`} x1={x} x2={x + w} y1={rowTop(k + 1) - 1} y2={rowTop(k + 1) - 1} />
            ))}
            {lefts.slice(1, nCols).map((l, c) => (
              <line key={`v${c}`} x1={x + l} x2={x + l} y1={top} y2={endY} />
            ))}
          </g>
        )}
        {style === 'banded' && <line x1={x} x2={x + w} y1={endY} y2={endY} stroke="#C3C1D6" strokeWidth={0.6} />}
      </g>
    </g>
  );
}
