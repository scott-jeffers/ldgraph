import type { PaletteName } from '../model/types';

/**
 * Categorical palettes for publication graphs, assigned in fixed order.
 * "stain" passes the dataviz validator (lightness band, chroma, deutan/tritan
 * separation, normal-vision floor and 3:1 contrast on white).
 */
export const PALETTES: Record<PaletteName, { label: string; colors: string[] }> = {
  stain: { label: 'Stain (default)', colors: ['#3B4BA8', '#D23F74', '#B86E00', '#00897B', '#8E44AD', '#5C8A12'] },
  contrast: { label: 'Okabe–Ito (colorblind-safe)', colors: ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00'] },
  mono: { label: 'Black and grey', colors: ['#000000', '#6B6B6B', '#000000', '#6B6B6B', '#000000', '#6B6B6B'] },
};

export function colorFor(palette: PaletteName, i: number): string {
  const c = PALETTES[palette].colors;
  return c[i % c.length];
}

/** Marker shapes give every data set a second, non-color cue. */
export const SHAPES = ['circle', 'square', 'triangle', 'diamond', 'triangle-down', 'hexagon'] as const;
export type Shape = (typeof SHAPES)[number];

export function shapePath(shape: Shape, r: number): string {
  switch (shape) {
    case 'circle':
      return `M${-r},0a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`;
    case 'square': {
      const s = r * 0.89;
      return `M${-s},${-s}H${s}V${s}H${-s}Z`;
    }
    case 'triangle': {
      const h = r * 1.15;
      return `M0,${-h}L${h},${h * 0.75}L${-h},${h * 0.75}Z`;
    }
    case 'triangle-down': {
      const h = r * 1.15;
      return `M0,${h}L${h},${-h * 0.75}L${-h},${-h * 0.75}Z`;
    }
    case 'diamond': {
      const d = r * 1.25;
      return `M0,${-d}L${d},0L0,${d}L${-d},0Z`;
    }
    case 'hexagon': {
      const pts = Array.from({ length: 6 }, (_, k) => {
        const a = (Math.PI / 3) * k;
        return `${(r * 1.05 * Math.cos(a)).toFixed(2)},${(r * 1.05 * Math.sin(a)).toFixed(2)}`;
      });
      return `M${pts.join('L')}Z`;
    }
  }
}

/** Every color a data set can be given: the validated palettes' colors, with names people can pick by. */
export const NAMED_COLORS: { color: string; name: string }[] = [
  { color: '#3B4BA8', name: 'Hematoxylin blue' },
  { color: '#D23F74', name: 'Eosin pink' },
  { color: '#B86E00', name: 'Amber' },
  { color: '#00897B', name: 'Teal' },
  { color: '#8E44AD', name: 'Violet' },
  { color: '#5C8A12', name: 'Moss green' },
  { color: '#0072B2', name: 'Blue' },
  { color: '#E69F00', name: 'Orange' },
  { color: '#009E73', name: 'Bluish green' },
  { color: '#CC79A7', name: 'Reddish purple' },
  { color: '#56B4E9', name: 'Sky blue' },
  { color: '#D55E00', name: 'Vermilion' },
  { color: '#000000', name: 'Black' },
  { color: '#6B6B6B', name: 'Grey' },
];

export const SHAPE_NAMES: Record<Shape, string> = {
  circle: 'Circle',
  square: 'Square',
  triangle: 'Triangle',
  diamond: 'Diamond',
  'triangle-down': 'Upside-down triangle',
  hexagon: 'Hexagon',
};
