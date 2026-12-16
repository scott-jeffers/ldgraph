/**
 * Millimetre rulers along the top and left of a free-form page, drawn outside the page so they
 * never reach an export. The chosen items' extent is shaded on both rulers.
 */
import { useEffect, useState, type RefObject } from "react";
import { uiScale } from "../ui/zoom";

const BAND = 16;

interface Props {
  /** The element that holds the page's svg and is the rulers' positioning box. */
  pageRef: RefObject<HTMLElement | null>;
  widthMm: number;
  heightMm: number;
  /** The chosen items' extent, in mm. */
  span: { x: number; y: number; w: number; h: number } | null;
  /** Anything that changes the page's drawn size (zoom, page size). */
  deps: unknown[];
}

/** Tick spacing in mm: labels at least ~28 px apart, small ticks at least 5 px apart. */
export function rulerSteps(pxPerMm: number): { minor: number; major: number } {
  const steps: [number, number][] = [[1, 5], [1, 10], [2, 10], [5, 20], [5, 50], [10, 100]];
  for (const [minor, major] of steps) if (major * pxPerMm >= 28 && minor * pxPerMm >= 5) return { minor, major };
  return { minor: 50, major: 200 };
}

export function Rulers({ pageRef, widthMm, heightMm, span, deps }: Props) {
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  // A passive effect: the page's own ref is attached after this child's layout effects run.
  useEffect(() => {
    const root = pageRef.current;
    const svg = root?.querySelector<SVGSVGElement>("svg:not(.ruler)");
    if (!root || !svg) return;
    const measure = () => {
      const r = root.getBoundingClientRect();
      const q = svg.getBoundingClientRect();
      const s = uiScale();
      setBox({ x: (q.left - r.left) / s, y: (q.top - r.top) / s, w: q.width / s, h: q.height / s });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(svg);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageRef, ...deps]);
  if (!box || !box.w) return null;
  const k = box.w / widthMm;
  const { minor, major } = rulerSteps(k);
  const ticks = (len: number) => {
    const out: { at: number; big: boolean }[] = [];
    for (let v = 0; v <= len + 1e-6; v += minor) out.push({ at: v, big: Math.abs(v / major - Math.round(v / major)) < 1e-6 });
    return out;
  };
  return (
    <>
      <svg className="ruler" aria-hidden width={box.w} height={BAND} style={{ left: box.x, top: box.y - BAND - 2 }}>
        {span && <rect className="ruler-span" x={span.x * k} y={0} width={span.w * k} height={BAND} />}
        {ticks(widthMm).map((t) => (
          <g key={t.at}>
            <line x1={t.at * k} x2={t.at * k} y1={t.big ? 4 : 11} y2={BAND} />
            {t.big && t.at > 0 && t.at < widthMm && (
              <text x={t.at * k + 2} y={9}>
                {t.at}
              </text>
            )}
          </g>
        ))}
      </svg>
      <svg className="ruler" aria-hidden width={BAND} height={box.h} style={{ left: box.x - BAND - 2, top: box.y }}>
        {span && <rect className="ruler-span" x={0} y={span.y * k} width={BAND} height={span.h * k} />}
        {ticks(heightMm).map((t) => (
          <g key={t.at}>
            <line y1={t.at * k} y2={t.at * k} x1={t.big ? 4 : 11} x2={BAND} />
            {t.big && t.at > 0 && t.at < heightMm && (
              <text transform={`translate(9,${t.at * k + 2}) rotate(-90)`} textAnchor="end">
                {t.at}
              </text>
            )}
          </g>
        ))}
      </svg>
    </>
  );
}
