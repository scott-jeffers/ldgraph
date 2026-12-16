/**
 * Interface translations. Strings are written in English in the code and looked up by
 * that English text, so a missing translation shows the English rather than a key.
 * Statistics results, help pages and graph text stay in English for now; the menus,
 * toolbar, navigator and start screen follow the chosen language.
 */
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { de } from './de';
import { es } from './es';
import { fr } from './fr';
import { ja } from './ja';
import { zh } from './zh';

export type Lang = 'en' | 'es' | 'fr' | 'de' | 'zh' | 'ja';

/** Each language under its own name, so people find theirs whatever is showing. */
export const LANGS: { code: Lang; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'zh', name: '简体中文' },
  { code: 'ja', name: '日本語' },
];

export const DICTS: Record<Exclude<Lang, 'en'>, Record<string, string>> = { es, fr, de, zh, ja };

const KEY = 'ldgraph.lang';
const HTML_LANG: Record<Lang, string> = { en: 'en', es: 'es', fr: 'fr', de: 'de', zh: 'zh-Hans', ja: 'ja' };

function initial(): Lang {
  try {
    const s = localStorage.getItem(KEY);
    if (s && LANGS.some((l) => l.code === s)) return s as Lang;
  } catch {
    /* private mode */
  }
  // First visit: follow the browser's language when we have it.
  const nav = typeof navigator !== 'undefined' ? (navigator.language ?? '').slice(0, 2).toLowerCase() : '';
  return LANGS.find((l) => l.code === nav)?.code ?? 'en';
}

export const useLang = create<{ lang: Lang; setLang: (l: Lang) => void }>((set) => ({
  lang: initial(),
  setLang: (lang) => {
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      /* private mode: this visit only */
    }
    if (typeof document !== 'undefined') document.documentElement.lang = HTML_LANG[lang];
    set({ lang });
  },
}));

if (typeof document !== 'undefined') document.documentElement.lang = HTML_LANG[useLang.getState().lang];

/** Fills {name} placeholders. */
function fill(s: string, vars?: Record<string, string | number>): string {
  return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s;
}

/** The English text in the chosen language. Reads the language at call time (for menus built on demand). */
export function t(en: string, vars?: Record<string, string | number>): string {
  const lang = useLang.getState().lang;
  return fill(lang === 'en' ? en : (DICTS[lang][en] ?? en), vars);
}

/** t for components: re-renders when the language changes. */
export function useT(): typeof t {
  const snap = () => useLang.getState().lang;
  // The second snapshot lets static rendering (exports, reports) use translated components.
  useSyncExternalStore(useLang.subscribe, snap, snap);
  return t;
}

/** A count with its noun: pass both English forms, each with {n}. */
export function tn(n: number, one: string, many: string): string {
  return t(n === 1 ? one : many, { n });
}

/** Marks English text that is translated later with t(), so the dictionary check finds it. */
export function msg<T extends string>(en: T): T {
  return en;
}
