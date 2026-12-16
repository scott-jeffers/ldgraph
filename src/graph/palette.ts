import type { PaletteName } from '../model/types';
import { msg } from '../i18n';

/**
 * Categorical palettes for publication graphs, assigned in fixed order.
 * "stain" passes the dataviz validator (lightness band, chroma, deutan/tritan
 * separation, normal-vision floor and 3:1 contrast on white).
 */
export const PALETTES: Record<PaletteName, { label: string; colors: string[] }> = {
  stain: { label: msg('Stain (default)'), colors: ['#3B4BA8', '#D23F74', '#B86E00', '#00897B', '#8E44AD', '#5C8A12'] },
  contrast: { label: msg('Okabe–Ito (colorblind-safe)'), colors: ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00'] },
  mono: { label: msg('Black and grey'), colors: ['#000000', '#6B6B6B', '#000000', '#6B6B6B', '#000000', '#6B6B6B'] },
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
  { color: '#3B4BA8', name: msg('Hematoxylin blue') },
  { color: '#D23F74', name: msg('Eosin pink') },
  { color: '#B86E00', name: msg('Amber') },
  { color: '#00897B', name: msg('Teal') },
  { color: '#8E44AD', name: msg('Violet') },
  { color: '#5C8A12', name: msg('Moss green') },
  { color: '#0072B2', name: msg('Blue') },
  { color: '#E69F00', name: msg('Orange') },
  { color: '#009E73', name: msg('Bluish green') },
  { color: '#CC79A7', name: msg('Reddish purple') },
  { color: '#56B4E9', name: msg('Sky blue') },
  { color: '#D55E00', name: msg('Vermilion') },
  { color: '#000000', name: msg('Black') },
  { color: '#6B6B6B', name: msg('Grey') },
];

export const SHAPE_NAMES: Record<Shape, string> = {
  circle: msg('Circle'),
  square: msg('Square'),
  triangle: msg('Triangle'),
  diamond: msg('Diamond'),
  'triangle-down': msg('Upside-down triangle'),
  hexagon: msg('Hexagon'),
};
