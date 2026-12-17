/**
 * Map outlines, loaded on demand so the main app stays small.
 * US states: us-atlas (U.S. Census Bureau cartographic boundaries, public domain), already drawn in an
 * Albers projection with Alaska and Hawaii moved below the lower 48.
 * World: world-atlas (Natural Earth 1:110m admin-0 countries, public domain), drawn in the Equal Earth
 * projection (Šavrič, Patterson and Jenny 2018), which keeps every country's area true.
 */
import { geoEqualEarth, geoIdentity, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { FeatureCollection, Geometry } from 'geojson';
import type { Topology } from 'topojson-specification';
import usTopo from 'us-atlas/states-albers-10m.json';
import worldTopo from 'world-atlas/countries-110m.json';

export interface Place {
  name: string;
  /** Lower-case names and codes that refer to this place. */
  keys: string[];
  d: string;
}

type Props = { name: string };
const collection = (topo: unknown, key: string) =>
  feature(topo as Topology, (topo as Topology).objects[key]) as unknown as FeatureCollection<Geometry, Props>;

const US = collection(usTopo, 'states');
const WORLD = (() => {
  const fc = collection(worldTopo, 'countries');
  // Antarctica takes a fifth of the frame and holds no data people map; leave it off.
  return { ...fc, features: fc.features.filter((f) => f.properties.name !== 'Antarctica') };
})();

const POSTAL: Record<string, string> = {
  Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE',
  'District of Columbia': 'DC', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA',
  Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN',
  Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ',
  'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR',
  Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT',
  Vermont: 'VT', Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY', 'Puerto Rico': 'PR',
  'American Samoa': 'AS', Guam: 'GU', 'Commonwealth of the Northern Mariana Islands': 'MP', 'United States Virgin Islands': 'VI',
};

/** Other names people use for countries whose map names are short forms. */
const COUNTRY_ALIASES: Record<string, string[]> = {
  'United States of America': ['united states', 'usa', 'us', 'u.s.', 'u.s.a.', 'america'],
  'United Kingdom': ['uk', 'great britain', 'britain', 'england', 'gb'],
  Russia: ['russian federation'],
  'Dem. Rep. Congo': ['democratic republic of the congo', 'dr congo', 'drc', 'congo, dem. rep.'],
  Congo: ['republic of the congo', 'congo, rep.'],
  'Central African Rep.': ['central african republic'],
  'Dominican Rep.': ['dominican republic'],
  'Eq. Guinea': ['equatorial guinea'],
  'Bosnia and Herz.': ['bosnia and herzegovina', 'bosnia'],
  'S. Sudan': ['south sudan'],
  'Solomon Is.': ['solomon islands'],
  'Falkland Is.': ['falkland islands'],
  'W. Sahara': ['western sahara'],
  'Côte d\'Ivoire': ['cote d\'ivoire', 'ivory coast'],
  Czechia: ['czech republic'],
  eSwatini: ['eswatini', 'swaziland'],
  Macedonia: ['north macedonia'],
  'South Korea': ['korea, rep.', 'republic of korea', 'korea'],
  'North Korea': ['korea, dem. rep.', 'dprk'],
  Iran: ['iran, islamic rep.'],
  Syria: ['syrian arab republic'],
  Laos: ['lao pdr'],
  Vietnam: ['viet nam'],
  Turkey: ['türkiye', 'turkiye'],
  Myanmar: ['burma'],
  'Timor-Leste': ['east timor'],
  Egypt: ['egypt, arab rep.'],
  Venezuela: ['venezuela, rb'],
  Yemen: ['yemen, rep.'],
  Gambia: ['the gambia', 'gambia, the'],
  Bahamas: ['the bahamas', 'bahamas, the'],
  'Fr. S. Antarctic Lands': ['french southern and antarctic lands'],
  'N. Cyprus': ['northern cyprus'],
  'United Arab Emirates': ['uae'],
};

/** Folds a place name for matching: lower case, accents and punctuation dropped. */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

function places(fc: FeatureCollection<Geometry, Props>, project: ReturnType<typeof geoIdentity> | ReturnType<typeof geoEqualEarth>, extra: (n: string) => string[]): Place[] {
  const path = geoPath(project);
  return fc.features.map((f) => ({ name: f.properties.name, keys: [f.properties.name, ...extra(f.properties.name)].map(fold), d: path(f) ?? '' }));
}

/** Outlines of every place, fitted into the box. */
export function mapPlaces(kind: 'us' | 'world', box: [[number, number], [number, number]]): Place[] {
  if (kind === 'us') {
    const proj = geoIdentity().fitExtent(box, US);
    return places(US, proj, (n) => (POSTAL[n] ? [POSTAL[n]] : []));
  }
  const proj = geoEqualEarth().fitExtent(box, WORLD);
  return places(WORLD, proj, (n) => COUNTRY_ALIASES[n] ?? []);
}

/** Which map fits these place names better: the one that knows more of them. */
export function guessMap(names: string[]): 'us' | 'world' {
  const f = names.map(fold);
  const us = new Set(US.features.flatMap((x) => [fold(x.properties.name), fold(POSTAL[x.properties.name] ?? '')]));
  const hits = f.filter((n) => us.has(n)).length;
  return hits >= Math.max(1, f.length / 2) ? 'us' : 'world';
}
