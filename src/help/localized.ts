/**
 * Help pages in the interface language. The English pages in topics.ts stay the source;
 * each language file holds the same pages' title, summary, paragraphs, checks and defaults,
 * loaded only when that language is chosen. Anything missing or out of step shows in English.
 */
import { useEffect, useState } from 'react';
import { useLang, type Lang } from '../i18n';
import type { HelpTopic } from './topics';

export type TopicText = Pick<HelpTopic, 'title' | 'summary' | 'body' | 'checks' | 'defaults'>;
type Texts = Record<string, TopicText>;

const LOADERS: Record<Exclude<Lang, 'en'>, () => Promise<{ HELP: Texts }>> = {
  es: () => import('./i18n/es'),
  fr: () => import('./i18n/fr'),
  de: () => import('./i18n/de'),
  zh: () => import('./i18n/zh'),
  ja: () => import('./i18n/ja'),
};
const cache: Partial<Record<Lang, Texts>> = {};

/** The topic in the given texts' language, falling back to English part by part. */
export function localTopic(t: HelpTopic, texts: Texts | undefined): HelpTopic {
  const x = texts?.[t.id];
  if (!x) return t;
  const same = (en?: string[], tr?: string[]) => (en && tr && tr.length === en.length ? tr : en);
  return { ...t, title: x.title || t.title, summary: x.summary || t.summary, body: same(t.body, x.body), checks: same(t.checks, x.checks), defaults: t.defaults && x.defaults ? x.defaults : t.defaults };
}

/** Loads the chosen language's help pages; undefined for English or while loading. */
export function useHelpTexts(): Texts | undefined {
  const lang = useLang((l) => l.lang);
  const [, loaded] = useState(0);
  useEffect(() => {
    if (lang === 'en' || cache[lang]) return;
    let live = true;
    void LOADERS[lang]().then((m) => {
      cache[lang] = m.HELP;
      if (live) loaded((n) => n + 1);
    });
    return () => {
      live = false;
    };
  }, [lang]);
  return lang === 'en' ? undefined : cache[lang];
}

/** For tests and non-React callers. */
export async function loadHelpTexts(lang: Exclude<Lang, 'en'>): Promise<Texts> {
  return (cache[lang] ??= (await LOADERS[lang]()).HELP);
}
