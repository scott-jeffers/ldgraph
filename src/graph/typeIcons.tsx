/**
 * Small pictures of each graph type, for the Format panel, the right-click menu and
 * the new-graph dialog. Drawn in currentColor so they follow the surrounding text.
 */
import type { ReactNode } from "react";

const svg = (children: ReactNode) => (
  <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
    {children}
  </svg>
);

const base: Record<string, ReactNode> = {
  scatter: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <g fill="currentColor">
        <circle cx="8" cy="9" r="1.4" />
        <circle cx="6" cy="12" r="1.4" />
        <circle cx="10" cy="13" r="1.4" />
        <circle cx="20" cy="6" r="1.4" />
        <circle cx="18" cy="9" r="1.4" />
        <circle cx="22" cy="10" r="1.4" />
      </g>
      <path d="M4 11h8M16 8h8" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  ),
  bar: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <path
        d="M4 19V10h7v9M16 19V6h7v13"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d="M7.5 10V7M19.5 6V3" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  ),
  histogram: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <path d="M3 19V13h5V7h5V3h5v8h5v8" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 19v-6M13 19V7M18 19v-8" stroke="currentColor" strokeWidth="1" />
    </svg>
  ),
  box: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="1.4">
        <path d="M7.5 3v4M7.5 13v5M19.5 2v3M19.5 11v5" />
        <rect x="4.5" y="7" width="6" height="6" />
        <rect x="16.5" y="5" width="6" height="6" />
      </g>
    </svg>
  ),
  points: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <g fill="currentColor">
        <circle cx="5" cy="16" r="1.6" />
        <circle cx="11" cy="12" r="1.6" />
        <circle cx="17" cy="8" r="1.6" />
        <circle cx="23" cy="5" r="1.6" />
      </g>
    </svg>
  ),
  violin: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="1.3">
        <path d="M8 2C9 6 11.5 8 11 11.5S8.5 17 8 18.5C7.5 17 5.5 15 5 11.5S7 6 8 2Z" />
        <path d="M20 3C21 5 23.5 9 23 12S20.5 16 20 18C19.5 16 17.5 15 17 12S19 5 20 3Z" />
        <path d="M5.6 11h4.8M17.4 11.5h5.2" />
      </g>
    </svg>
  ),
  "before-after": (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <path d="M7 14L21 7M7 10L21 9M7 16L21 12" stroke="currentColor" strokeWidth="1" opacity="0.7" />
      <g fill="currentColor">
        <circle cx="7" cy="14" r="1.6" />
        <circle cx="7" cy="10" r="1.6" />
        <circle cx="7" cy="16" r="1.6" />
        <circle cx="21" cy="7" r="1.6" />
        <circle cx="21" cy="9" r="1.6" />
        <circle cx="21" cy="12" r="1.6" />
      </g>
    </svg>
  ),
  forest: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <path d="M12 1v18" stroke="currentColor" strokeWidth="1" strokeDasharray="2 1.5" />
      <path d="M5 5h12M9 10h14M3 15h11" stroke="currentColor" strokeWidth="1.3" />
      <g fill="currentColor">
        <rect x="9.5" y="3.5" width="3" height="3" />
        <rect x="14.5" y="8.5" width="3" height="3" />
        <rect x="7" y="13.5" width="3" height="3" />
      </g>
    </svg>
  ),
  stacked: (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <g stroke="currentColor" strokeWidth="1.3">
        <path d="M5 19V12h7v7M16 19V9h7v10" fill="none" />
        <path d="M5 12V6h7v6M16 9V3h7v6" fill="currentColor" fillOpacity="0.35" />
      </g>
    </svg>
  ),
  "points-line": (
    <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden>
      <path
        d="M5 16L11 12 17 8 23 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <g fill="currentColor">
        <circle cx="5" cy="16" r="1.6" />
        <circle cx="11" cy="12" r="1.6" />
        <circle cx="17" cy="8" r="1.6" />
        <circle cx="23" cy="5" r="1.6" />
      </g>
    </svg>
  ),
};

/** Types without a picture of their own above. */
const extra: Record<string, ReactNode> = {
  "bars-points": svg(
    <>
      <path d="M5 19V9h7v10M16 19V5h7v14" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.2" />
      <g fill="currentColor">
        <circle cx="7" cy="8" r="1.3" />
        <circle cx="10" cy="11" r="1.3" />
        <circle cx="18" cy="4" r="1.3" />
        <circle cx="21" cy="7" r="1.3" />
      </g>
    </>,
  ),
  donut: svg(
    <>
      <circle cx="14" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="3.2" strokeOpacity="0.35" />
      <path d="M14 3a7 7 0 0 1 6.7 9" fill="none" stroke="currentColor" strokeWidth="3.2" />
    </>,
  ),
  pie: svg(
    <>
      <circle cx="14" cy="10" r="8" fill="currentColor" fillOpacity="0.3" />
      <path d="M14 10V2a8 8 0 0 1 7.6 10.5z" fill="currentColor" />
    </>,
  ),
  km: svg(<path d="M3 3h6v4h5v4h6v5h5" fill="none" stroke="currentColor" strokeWidth="1.4" />),
  "km-risk": svg(
    <>
      <path d="M3 2h6v3h5v3h6v4h5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3 17h22" stroke="currentColor" strokeWidth="1" strokeDasharray="2 2" />
    </>,
  ),
};

/** The picture for a type's icon name, or nothing for an unknown name. */
export function typeIcon(name: string | undefined): ReactNode {
  return name ? (base[name] ?? extra[name] ?? null) : null;
}
