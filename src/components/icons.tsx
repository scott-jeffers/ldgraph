import type { SVGProps } from 'react';

/** Small line icons drawn for this app (16px grid, 1.5px stroke). */
type P = SVGProps<SVGSVGElement>;
const base = (p: P) => ({
  width: 16,
  height: 16,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...p,
});

export const IconTable = (p: P) => (
  <svg {...base(p)}>
    <rect x="2" y="2.5" width="12" height="11" rx="1" />
    <path d="M2 6h12M6.5 2.5v11" />
  </svg>
);
export const IconInfo = (p: P) => (
  <svg {...base(p)}>
    <circle cx="8" cy="8" r="6" />
    <path d="M8 7.2v4M8 4.8v.1" />
  </svg>
);
export const IconResults = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 2.5h7l3 3v8H3z" />
    <path d="M5.5 8h5M5.5 10.5h3.5" />
  </svg>
);
export const IconGraph = (p: P) => (
  <svg {...base(p)}>
    <path d="M2.5 2.5v11h11" />
    <circle cx="6" cy="9.5" r=".9" fill="currentColor" />
    <circle cx="9" cy="6.5" r=".9" fill="currentColor" />
    <circle cx="12" cy="4.5" r=".9" fill="currentColor" />
  </svg>
);
export const IconLayout = (p: P) => (
  <svg {...base(p)}>
    <rect x="2.5" y="2.5" width="11" height="11" rx="1" />
    <path d="M8 2.5v11M2.5 8H8" />
  </svg>
);
export const IconFolder = (p: P) => (
  <svg {...base(p)}>
    <path d="M2 4V12.5h12V5.5H7.5L6 4z" />
  </svg>
);
export const IconFolderPlus = (p: P) => (
  <svg {...base(p)}>
    <path d="M2 4V12.5h12V5.5H7.5L6 4z" />
    <path d="M8 7.5v3.5M6.25 9.25h3.5" />
  </svg>
);
export const IconTree = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 3h5M5 3v10h6M5 8h6" />
  </svg>
);
export const IconList = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 4h10M3 8h10M3 12h10" />
  </svg>
);
export const IconHome = (p: P) => (
  <svg {...base(p)}>
    <path d="M2 7.5 8 2.5l6 5" />
    <path d="M4 6.3V13.5h3V10h2v3.5h3V6.3" />
  </svg>
);
export const IconPlus = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 3v10M3 8h10" />
  </svg>
);
export const IconOpen = (p: P) => (
  <svg {...base(p)}>
    <path d="M2 4.5V13h10.5l1.5-6H4.5L2 13" />
    <path d="M2 4.5V3h4l1.2 1.5H12V7" />
  </svg>
);
/** A microscope slide with a stained specimen: example data. */
export const IconExamples = (p: P) => (
  <svg {...base(p)}>
    <rect x="1.5" y="4.5" width="13" height="7" rx="1" />
    <path d="M4.5 4.5v7" />
    <circle cx="9.5" cy="8" r="1.8" />
  </svg>
);
export const IconSave = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 2.5v7M5 7l3 3 3-3" />
    <path d="M2.5 11v2.5h11V11" />
  </svg>
);
export const IconNew = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 2h5.5L12 4.5V14H4z" />
    <path d="M8 7v4.5M5.8 9.2h4.4" />
  </svg>
);
export const IconUndo = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 4L2.5 6.5 5 9" />
    <path d="M2.5 6.5H10a3.5 3.5 0 010 7H7" />
  </svg>
);
export const IconRedo = (p: P) => (
  <svg {...base(p)}>
    <path d="M11 4l2.5 2.5L11 9" />
    <path d="M13.5 6.5H6a3.5 3.5 0 000 7h3" />
  </svg>
);
export const IconTrash = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 9h5.8l.6-9" />
  </svg>
);
export const IconAnalyze = (p: P) => (
  <svg {...base(p)}>
    <path d="M12.5 4V2.5h-9L8.5 8l-5 5.5h9V12" />
  </svg>
);
export const IconPower = (p: P) => (
  <svg {...base(p)}>
    <path d="M2.5 13.5h11M2.5 13.5V2.5" />
    <path d="M3.5 12C6 11.5 7 4.5 13 4" />
  </svg>
);
export const IconExport = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 10V2.5M5 5.5l3-3 3 3" />
    <path d="M2.5 9v4.5h11V9" />
  </svg>
);
export const IconClose = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);
export const IconChevron = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 4l4 4-4 4" />
  </svg>
);
export const IconInstall = (p: P) => (
  <svg {...base(p)}>
    <rect x="2" y="2.5" width="12" height="9" rx="1" />
    <path d="M5.5 14h5M8 5v4M6.2 7.3L8 9l1.8-1.7" />
  </svg>
);
export const IconRefresh = (p: P) => (
  <svg {...base(p)}>
    <path d="M13 8a5 5 0 11-1.5-3.6" />
    <path d="M13 2.5v3h-3" />
  </svg>
);
export const IconMore = (p: P) => (
  <svg {...base(p)}>
    <circle cx="3.5" cy="8" r="1.1" />
    <circle cx="8" cy="8" r="1.1" />
    <circle cx="12.5" cy="8" r="1.1" />
  </svg>
);
/** Share: a link of two rounded loops. */
export const IconShare = (p: P) => (
  <svg {...base(p)}>
    <path d="M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2.2-2.2a2.6 2.6 0 0 0-3.7-3.7l-.9.9" />
    <path d="M9.2 6.8a2.6 2.6 0 0 0-3.7 0L3.3 9a2.6 2.6 0 0 0 3.7 3.7l.9-.9" />
  </svg>
);
/** Four-pointed sparkles, for the graph builder: exploring feels a little magic. */
export const IconSparkle = (p: P) => (
  <svg {...base(p)}>
    <path d="M6.5 2.5c.4 2.6 1.4 3.6 4 4-2.6.4-3.6 1.4-4 4-.4-2.6-1.4-3.6-4-4 2.6-.4 3.6-1.4 4-4Z" fill="currentColor" fillOpacity={0.18} />
    <path d="M12.2 9.6c.2 1.2.7 1.7 1.8 1.9-1.1.2-1.6.7-1.8 1.9-.2-1.2-.7-1.7-1.9-1.9 1.2-.2 1.7-.7 1.9-1.9Z" fill="currentColor" strokeWidth={1.1} />
    <path d="M12.5 2.2v1.8M11.6 3.1h1.8" strokeWidth={1.2} />
  </svg>
);
