import { msg } from './i18n';
export const THEMES = [
  { key: 'stain', name: msg('Stain'), note: 'Dark ink navigator, pink Analyze' },
  { key: 'notebook', name: msg('Notebook'), note: 'Graph paper, red margin rule' },
  { key: 'fluorescence', name: msg('Fluorescence (dark)'), note: 'Dark mode' },
  { key: 'classic', name: msg('Bench classic'), note: 'Light and familiar' },
] as const;
export type ThemeKey = (typeof THEMES)[number]['key'];

const KEY = 'ldgraph.theme';

export function initialTheme(): ThemeKey {
  const fromUrl = new URLSearchParams(location.search).get('theme');
  const stored = fromUrl ?? localStorage.getItem(KEY);
  return (THEMES.find((t) => t.key === stored)?.key ?? 'stain') as ThemeKey;
}

export function applyTheme(t: ThemeKey) {
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* ignore */
  }
}
