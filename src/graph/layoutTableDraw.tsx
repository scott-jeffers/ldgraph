/**
 * Draws a results tab or data table on a layout page as a journal-style table: a rule above
 * and below the header and one under the last row, no vertical lines. Text shrinks (down to
 * 5 pt) to fit the box's width; rows that don't fit the height are counted in a last line.
 */
import type { LayoutTableData } from '../model/layoutTable';

const PX = 96 / 72;
/** Arial averages about 0.55 em per glyph; enough to size columns. */
const width = (s: string, pt: number) => s.length * pt * PX * 0.55;
const isNumberLike = (s: string) => /^[\s−\-+<>=≤≥~]*[\d.]/.test(s) && !/[a-df-z]{3,}/i.test(s);

export function layoutTableSvg(id: string, d: LayoutTableData, x: number, y: number, w: number, h: number, pt0: number) {
  const nCols = Math.max(d.columns.length, ...d.rows.map((r) => (r.section ? 1 : r.cells.length)), 1);
  const colText = (c: number) => [d.columns[c] ?? '', ...d.rows.filter((r) => !r.section).map((r) => r.cells[c] ?? '')];
  const pad = 6;
  const natural = (pt: number) => Array.from({ length: nCols }, (_, c) => Math.max(...colText(c).map((s) => width(s, pt))) + pad * 2);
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
  const cell = (s: string, c: number, yy: number, bold = false) => {
    const right = c > 0 && isNumberLike(s);
    return (
      <text key={c} x={right ? x + lefts[c] + cols[c] - pad : x + lefts[c] + (c === 0 ? 0 : pad)} y={yy} dy="0.32em" textAnchor={right ? 'end' : 'start'} fontSize={fs} fontWeight={bold ? 700 : 400}>
        {s}
      </text>
    );
  };
  const endY = bodyTop + (shown.length + (overflow ? 1 : 0)) * lineH + 2;
  return (
    <g>
      <clipPath id={`tclip-${id}`}>
        <rect x={x} y={y} width={w} height={h} />
      </clipPath>
      <g clipPath={`url(#tclip-${id})`} fill="#000">
        {d.title && (
          <text x={x} y={y + lineH * 0.55} dy="0.32em" fontSize={fs} fontWeight={700}>
            {d.title}
          </text>
        )}
        <line x1={x} x2={x + w} y1={top} y2={top} stroke="#000" strokeWidth={0.9} />
        {headH > 0 && (
          <>
            {d.columns.map((c, k) => cell(c, k, top + lineH / 2, true))}
            <line x1={x} x2={x + w} y1={bodyTop} y2={bodyTop} stroke="#000" strokeWidth={0.5} />
          </>
        )}
        {shown.map((r, k) => {
          const yy = bodyTop + (k + 0.5) * lineH + 1;
          return <g key={k}>{r.section ? cell(r.cells[0] ?? '', 0, yy, true) : r.cells.map((s, c) => cell(s, c, yy))}</g>;
        })}
        {overflow && (
          <text x={x} y={bodyTop + (shown.length + 0.5) * lineH + 1} dy="0.32em" fontSize={fs} fontStyle="italic" fill="#555">
            {`… and ${d.rows.length - shown.length} more row${d.rows.length - shown.length === 1 ? '' : 's'}`}
          </text>
        )}
        <line x1={x} x2={x + w} y1={Math.min(endY, y + h - 0.5)} y2={Math.min(endY, y + h - 0.5)} stroke="#000" strokeWidth={0.9} />
      </g>
    </g>
  );
}
