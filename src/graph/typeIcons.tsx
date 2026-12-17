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
  hbar: svg(
    <>
      <path d="M3 2v17" stroke="currentColor" strokeWidth="1.2" />
      <path d="M3 4h14v4H3M3 12h20v4H3" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.2" />
    </>,
  ),
  heatmap: svg(
    <g stroke="var(--paper, #fff)" strokeWidth="0.8">
      <rect x="4" y="2" width="7" height="5" fill="currentColor" fillOpacity="0.2" />
      <rect x="11" y="2" width="7" height="5" fill="currentColor" fillOpacity="0.6" />
      <rect x="18" y="2" width="7" height="5" fill="currentColor" fillOpacity="0.9" />
      <rect x="4" y="7" width="7" height="5" fill="currentColor" fillOpacity="0.5" />
      <rect x="11" y="7" width="7" height="5" fill="currentColor" fillOpacity="1" />
      <rect x="18" y="7" width="7" height="5" fill="currentColor" fillOpacity="0.35" />
      <rect x="4" y="12" width="7" height="5" fill="currentColor" fillOpacity="0.8" />
      <rect x="11" y="12" width="7" height="5" fill="currentColor" fillOpacity="0.15" />
      <rect x="18" y="12" width="7" height="5" fill="currentColor" fillOpacity="0.55" />
    </g>,
  ),
  splom: svg(
    <g stroke="currentColor" strokeWidth="0.9" fill="none">
      <rect x="5" y="1.5" width="8" height="8" />
      <rect x="15" y="1.5" width="8" height="8" />
      <rect x="5" y="10.5" width="8" height="8" />
      <rect x="15" y="10.5" width="8" height="8" />
      <g fill="currentColor" stroke="none">
        <circle cx="17" cy="7" r="0.9" />
        <circle cx="19" cy="5" r="0.9" />
        <circle cx="21" cy="3.6" r="0.9" />
        <circle cx="7" cy="16.5" r="0.9" />
        <circle cx="9" cy="14.5" r="0.9" />
        <circle cx="11" cy="12.6" r="0.9" />
      </g>
    </g>,
  ),
  parallel: svg(
    <>
      <path d="M5 2v16M14 2v16M23 2v16" stroke="currentColor" strokeWidth="1" />
      <path d="M5 5L14 12L23 4M5 14L14 6L23 15M5 9L14 16L23 10" fill="none" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.1" />
    </>,
  ),
  cellplot: svg(
    <g fill="currentColor">
      <rect x="4" y="2" width="6" height="4" fillOpacity="0.8" />
      <rect x="11" y="2" width="6" height="4" fillOpacity="0.3" />
      <rect x="18" y="2" width="6" height="4" fillOpacity="0.55" />
      <rect x="4" y="7" width="6" height="4" fillOpacity="0.2" />
      <rect x="11" y="7" width="6" height="4" fillOpacity="0.9" />
      <rect x="18" y="7" width="6" height="4" fillOpacity="0.4" />
      <rect x="4" y="12" width="6" height="4" fillOpacity="0.6" />
      <rect x="11" y="12" width="6" height="4" fillOpacity="0.45" />
      <rect x="18" y="12" width="6" height="4" fillOpacity="0.15" />
    </g>,
  ),
  scatter3d: svg(
    <>
      <path d="M6 16L14 19L22 15L22 6L14 3L6 6Z M14 19V10 M6 6L14 10L22 6" fill="none" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.7" />
      <g fill="currentColor">
        <circle cx="10" cy="11" r="1.3" />
        <circle cx="17" cy="9" r="1" />
        <circle cx="15" cy="14" r="1.6" />
      </g>
    </>,
  ),
  contour: svg(
    <g fill="none" stroke="currentColor" strokeWidth="1">
      <ellipse cx="14" cy="10" rx="10" ry="7.5" strokeOpacity="0.45" />
      <ellipse cx="15" cy="10" rx="6.5" ry="4.8" strokeOpacity="0.7" />
      <ellipse cx="16" cy="10" rx="3" ry="2.2" fill="currentColor" fillOpacity="0.5" />
    </g>,
  ),
  ternary: svg(
    <>
      <path d="M14 2L24 18H4Z" fill="none" stroke="currentColor" strokeWidth="1.1" />
      <path d="M9 10H19M11.5 14L16.5 6M16.5 14L11.5 6" stroke="currentColor" strokeWidth="0.6" strokeOpacity="0.5" />
      <g fill="currentColor">
        <circle cx="13" cy="12" r="1.1" />
        <circle cx="16" cy="13.5" r="1.1" />
        <circle cx="14.5" cy="9" r="1.1" />
      </g>
    </>,
  ),
  map: svg(
    <g stroke="currentColor" strokeWidth="0.8" strokeLinejoin="round">
      <path d="M3 6L9 4L10 9L5 11Z" fill="currentColor" fillOpacity="0.25" />
      <path d="M9 4L16 3L17 8L10 9Z" fill="currentColor" fillOpacity="0.7" />
      <path d="M16 3L24 5L23 10L17 8Z" fill="currentColor" fillOpacity="0.4" />
      <path d="M5 11L10 9L12 15L7 17Z" fill="currentColor" fillOpacity="0.55" />
      <path d="M10 9L17 8L18 14L12 15Z" fill="currentColor" fillOpacity="0.15" />
      <path d="M17 8L23 10L22 16L18 14Z" fill="currentColor" fillOpacity="0.85" />
    </g>,
  ),
  bubble: svg(
    <g fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1">
      <circle cx="8" cy="13" r="3" />
      <circle cx="17" cy="8" r="5" />
      <circle cx="23" cy="15" r="2" />
    </g>,
  ),
  volcano: svg(
    <>
      <g fill="currentColor" fillOpacity="0.4">
        <circle cx="12" cy="16" r="1" />
        <circle cx="14" cy="17" r="1" />
        <circle cx="16" cy="15" r="1" />
        <circle cx="13" cy="13" r="1" />
        <circle cx="15" cy="12" r="1" />
      </g>
      <g fill="currentColor">
        <path d="M5 5l2 -3 2 3z" />
        <path d="M7 10l2 -3 2 3z" />
        <path d="M19 3l2 3 2 -3z" />
        <path d="M21 9l2 3 2 -3z" />
      </g>
    </>,
  ),
  area: svg(
    <>
      <path d="M3 17L9 10l6 3 8-9v15H3z" fill="currentColor" fillOpacity="0.25" />
      <path d="M3 17L9 10l6 3 8-9" fill="none" stroke="currentColor" strokeWidth="1.4" />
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
