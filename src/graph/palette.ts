import type { PaletteName } from '../model/types';
import { msg } from '../i18n';

/**
 * Categorical palettes for publication graphs, assigned in fixed order.
 * "stain", "harbor", "field" and "ember" pass the dataviz validator (lightness band, chroma,
 * deutan/tritan separation, normal-vision floor and 3:1 contrast on white). Okabe–Ito is the
 * published colorblind-safe set (Okabe and Ito 2008), kept as people know it. "blues", "rose",
 * "greens" and "greys" are one-hue ramps that pass the validator's ordinal checks (monotone
 * lightness, visible steps, single hue, light end at least 2:1 on white), for ordered data sets.
 */
export const PALETTES: Record<PaletteName, { label: string; hint: string; colors: string[] }> = {
  stain: { label: msg('Stain'), hint: msg('default'), colors: ['#3B4BA8', '#D23F74', '#B86E00', '#00897B', '#8E44AD', '#5C8A12'] },
  contrast: { label: msg('Okabe–Ito'), hint: msg('colorblind-safe'), colors: ['#0072B2', '#E69F00', '#009E73', '#CC79A7', '#56B4E9', '#D55E00'] },
  harbor: { label: msg('Harbor'), hint: msg('six distinct'), colors: ['#135BBA', '#D37A18', '#813995', '#17A497', '#972732', '#6CA321'] },
  field: { label: msg('Field'), hint: msg('six distinct'), colors: ['#2C4D93', '#B48A33', '#862061', '#17A69E', '#873A0F', '#7C74E7'] },
  ember: { label: msg('Ember'), hint: msg('six distinct'), colors: ['#AC1523', '#07A3BB', '#990C72', '#51A443', '#414698', '#C5803D'] },
  blues: { label: msg('Blues'), hint: msg('in order, dark to light'), colors: ['#022F6C', '#164588', '#2D5FA8', '#4677C0', '#6493D9', '#7EACF1'] },
  rose: { label: msg('Rose'), hint: msg('in order, dark to light'), colors: ['#5E0636', '#7A1F4B', '#9A3764', '#B2517B', '#CE6F96', '#E68AAF'] },
  greens: { label: msg('Greens'), hint: msg('in order, dark to light'), colors: ['#004110', '#005823', '#1E733A', '#3D8A52', '#5EA56E', '#7ABD88'] },
  greys: { label: msg('Greys'), hint: msg('prints in grey'), colors: ['#333333', '#484848', '#606060', '#777777', '#929292', '#ABABAB'] },
  mono: { label: msg('Black and grey'), hint: msg('shapes tell sets apart'), colors: ['#000000', '#6B6B6B', '#000000', '#6B6B6B', '#000000', '#6B6B6B'] },
};

/** Palettes whose colors are steps of one hue, for data sets that have an order (doses, times). */
export const ORDERED_PALETTES: PaletteName[] = ['blues', 'rose', 'greens', 'greys'];

export function colorFor(palette: PaletteName, i: number): string {
  const c = (PALETTES[palette] ?? PALETTES.stain).colors;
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

/**
 * Distance between two colors in OKLab (Ottosson 2020, https://bottosson.github.io/posts/oklab/),
 * scaled by 100. Below about 15, people with full color vision struggle to tell two marks apart,
 * the same floor the dataviz palette validator uses.
 */
export function colorDistance(a: string, b: string): number {
  const [l1, a1, b1] = oklab(a);
  const [l2, a2, b2] = oklab(b);
  return 100 * Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

export const CLOSE_COLORS = 15;

function oklab(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const lin = [0, 2, 4].map((i) => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const [r, g, b] = lin;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** Pairs of shown data sets whose colors are too close to tell apart, as [i, j] indexes. */
export function closePairs(colors: (string | null)[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < colors.length; i++)
    for (let j = i + 1; j < colors.length; j++) {
      const a = colors[i];
      const b = colors[j];
      if (a && b && /^#[0-9a-f]{6}$/i.test(a) && /^#[0-9a-f]{6}$/i.test(b) && colorDistance(a, b) < CLOSE_COLORS) out.push([i, j]);
    }
  return out;
}
