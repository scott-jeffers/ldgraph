/**
 * Results in the interface language. Analyses always build their results in English (they
 * run in a Web Worker and their text is the reference); this module translates the finished
 * output just before it is shown or exported.
 *
 * Each language file maps English text to its translation. A key is either an exact label
 * ("P value") or a template whose placeholders match part of a label:
 *   {a}   any text, kept as it is (data set names, P values)
 *   {#a}  a number, kept as it is ("infinity" becomes ∞)
 *   {~a}  text that is itself translated when it has a translation ("Tukey's", "Row Factor")
 * Summaries are translated sentence by sentence. Anything without a translation stays in English.
 */
import { useEffect, useState } from 'react';
import { useLang, type Lang } from '..';
import type { AnalysisOutput } from '../../analysis/output';

export type ResultsDict = Record<string, string>;

const LOADERS: Record<Exclude<Lang, 'en'>, () => Promise<{ RESULTS: ResultsDict }>> = {
  es: () => import('./es'),
  fr: () => import('./fr'),
  de: () => import('./de'),
  zh: () => import('./zh'),
  ja: () => import('./ja'),
};

type Kind = 'raw' | 'num' | 'tr';
interface Template {
  re: RegExp;
  slots: { name: string; kind: Kind }[];
  out: string;
  /** Literal characters in the key: longer templates are more specific and are tried first. */
  weight: number;
}

export interface Translator {
  lang: Lang;
  exact: Map<string, string>;
  lower: Map<string, string>;
  templates: Template[];
}

const PLACEHOLDER = /\{([#~]?)(\w+)\}/g;
const NUM = String.raw`([−+-]?(?:\d[\d.,]*(?:e[+−-]?\d+)?%?|infinity))`;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The English key's placeholders, without their kind marks: the translation must use the same names. */
export function placeholders(key: string): string[] {
  return [...key.matchAll(PLACEHOLDER)].map((m) => m[2]).sort();
}

export function compile(lang: Lang, dict: ResultsDict): Translator {
  const exact = new Map<string, string>();
  const lower = new Map<string, string>();
  const templates: Template[] = [];
  for (const [en, tr] of Object.entries(dict)) {
    if (!/\{[#~]?\w+\}/.test(en)) {
      exact.set(en, tr);
      if (!lower.has(en.toLowerCase())) lower.set(en.toLowerCase(), tr);
      continue;
    }
    const slots: Template['slots'] = [];
    let re = '^';
    let last = 0;
    let weight = 0;
    for (const m of en.matchAll(PLACEHOLDER)) {
      const lit = en.slice(last, m.index);
      re += escape(lit);
      weight += lit.length;
      re += m[1] === '#' ? NUM : '(.+?)';
      slots.push({ name: m[2], kind: m[1] === '#' ? 'num' : m[1] === '~' ? 'tr' : 'raw' });
      last = m.index! + m[0].length;
    }
    const tail = en.slice(last);
    re += escape(tail) + '$';
    weight += tail.length;
    templates.push({ re: new RegExp(re, 'u'), slots, out: tr, weight });
  }
  templates.sort((a, b) => b.weight - a.weight);
  return { lang, exact, lower, templates };
}

const hasWords = (s: string) => /[A-Za-z]{2}|^[A-Za-z]$/.test(s);

/** One label or value. Returns the English text when nothing matches. */
export function translateLabel(s: string, tr: Translator | undefined, depth = 0): string {
  if (!tr || !s || !hasWords(s)) return s;
  const hit = tr.exact.get(s);
  if (hit !== undefined) return hit;
  for (const t of tr.templates) {
    const m = t.re.exec(s);
    if (!m) continue;
    const vals: Record<string, string> = {};
    t.slots.forEach((slot, i) => {
      const v = m[i + 1];
      vals[slot.name] = slot.kind === 'num' ? v.replace('infinity', '∞') : slot.kind === 'tr' && depth < 2 ? loose(v, tr, depth + 1) : v;
    });
    return t.out.replace(/\{(\w+)\}/g, (all, name: string) => vals[name] ?? all);
  }
  return s;
}

/** A piece inside a sentence: also matches when only the letter case differs ("one-way ANOVA"). */
function loose(s: string, tr: Translator, depth: number): string {
  const exact = tr.exact.get(s);
  if (exact !== undefined) return exact;
  const ci = tr.lower.get(s.toLowerCase());
  if (ci !== undefined) {
    const startsLower = /^[a-z]/.test(s);
    return startsLower && (tr.lang === 'es' || tr.lang === 'fr') ? ci.charAt(0).toLowerCase() + ci.slice(1) : ci;
  }
  return translateLabel(s, tr, depth);
}

/** Sentence ends: a period then a space, except after "vs." and similar abbreviations. */
function sentences(s: string): string[] {
  const out: string[] = [];
  let start = 0;
  const re = /\.\s+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const before = s.slice(start, m.index);
    if (/(?:^|\s)(?:vs|e\.g|i\.e|approx)$/.test(before)) continue;
    out.push(s.slice(start, m.index + 1));
    start = m.index + m[0].length;
  }
  if (start < s.length) out.push(s.slice(start));
  return out;
}

/** A summary or note: whole text first, then sentence by sentence. */
export function translateText(s: string, tr: Translator | undefined): string {
  if (!tr || !s) return s;
  const whole = tr.exact.get(s);
  if (whole !== undefined) return whole;
  const parts = sentences(s).map((x) => translateLabel(x, tr));
  return parts.join(tr.lang === 'zh' || tr.lang === 'ja' ? '' : ' ');
}

/** The whole output in the translator's language; the same object for English. */
export function localizeOutput(out: AnalysisOutput, tr: Translator | undefined): AnalysisOutput {
  if (!tr) return out;
  const L = (s: string) => translateLabel(s, tr);
  return {
    ...out,
    error: out.error && translateText(out.error, tr),
    summary: out.summary && translateText(out.summary, tr),
    tabs: out.tabs.map((tab) => ({
      ...tab,
      name: L(tab.name),
      columns: tab.columns?.map(L),
      rows: tab.rows.map((r) => ({ ...r, label: L(r.label), value: r.value === undefined ? undefined : L(r.value), values: r.values?.map(L) })),
    })),
  };
}

const cache: Partial<Record<Lang, Translator>> = {};

/** For tests and non-React callers. */
export async function loadTranslator(lang: Exclude<Lang, 'en'>): Promise<Translator> {
  return (cache[lang] ??= compile(lang, (await LOADERS[lang]()).RESULTS));
}

/** The translator for the interface language; undefined for English or while it loads. */
export function useResultsTranslator(): Translator | undefined {
  const lang = useLang((l) => l.lang);
  const [, loaded] = useState(0);
  useEffect(() => {
    if (lang === 'en' || cache[lang]) return;
    let live = true;
    void loadTranslator(lang).then(() => live && loaded((n) => n + 1));
    return () => {
      live = false;
    };
  }, [lang]);
  return lang === 'en' ? undefined : cache[lang];
}
