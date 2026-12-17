import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { ANALYSES } from '../src/analysis/registry';
import { runAnalysis } from '../src/analysis/run';
import { SAMPLES } from '../src/model/samples';
import { importPzfx } from '../src/io/pzfx';
import type { Analysis, DataTable } from '../src/model/types';
import type { AnalysisOutput } from '../src/analysis/output';
import { RESULTS as es } from '../src/i18n/results/es';
import { RESULTS as fr } from '../src/i18n/results/fr';
import { RESULTS as de } from '../src/i18n/results/de';
import { RESULTS as zh } from '../src/i18n/results/zh';
import { RESULTS as ja } from '../src/i18n/results/ja';
import { MODELS } from '../src/stats/nonlinear';
import { compile, localizeOutput, placeholders, translateLabel, translateText } from '../src/i18n/results';

const DICTS = { es, fr, de, zh, ja };

describe('results dictionaries', () => {
  const keys = Object.keys(es).sort();
  for (const [lang, d] of Object.entries(DICTS)) {
    it(`${lang} has every key, none empty, same placeholders`, () => {
      expect(Object.keys(d).sort()).toEqual(keys);
      for (const [k, v] of Object.entries(d)) {
        expect(v.trim(), k).not.toBe('');
        expect([...v.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(), k).toEqual(placeholders(k));
      }
    });
  }
});

describe('translating', () => {
  const t = compile('es', es);
  it('uses exact labels, templates, numbers and nested terms', () => {
    expect(translateLabel('P value', t)).toBe('Valor P');
    expect(translateLabel('Mean of Control', t)).toBe('Media de Control');
    expect(translateLabel('−1.2 to infinity', t)).toBe('−1.2 a ∞');
    expect(translateLabel("Tukey's multiple comparisons test", t)).toBe('Prueba de comparaciones múltiples de Tukey');
    expect(translateLabel('0.0123', t)).toBe('0.0123');
    expect(translateLabel('Something new', t)).toBe('Something new');
  });
  it('translates summaries sentence by sentence and keeps names and P values', () => {
    expect(translateText('Drug 1 and Drug 2 differ significantly (paired t test, P = 0.0028).', t)).toBe('Drug 1 y Drug 2 difieren significativamente (prueba t pareada, P = 0.0028).');
    expect(translateText('The means differ significantly (one-way ANOVA, P=0.0159). 1 of 3 comparisons are significant by Tukey\'s test.', t)).toBe(
      'Las medias difieren significativamente (ANOVA de una vía, P=0.0159). 1 de 3 comparaciones son significativas según la prueba de Tukey.',
    );
    expect(translateText('Not a known sentence. Grubbs test (alpha = 0.05) found no outliers.', t)).toBe('Not a known sentence. La prueba de Grubbs (alfa = 0.05) no encontró atípicos.');
  });
  it('leaves English output untouched', () => {
    const out: AnalysisOutput = { tabs: [{ name: 'Results', rows: [{ label: 'P value', value: '0.01' }] }] };
    expect(localizeOutput(out, undefined)).toBe(out);
  });
});

/** Every analysis on the bundled samples and examples: every label, value and summary sentence has a translation. */
describe('coverage', () => {
  const tables: DataTable[] = SAMPLES.map((s) => s.build());
  for (const f of readdirSync('public/examples').filter((f) => f.endsWith('.pzfx'))) {
    try {
      tables.push(...importPzfx(readFileSync(`public/examples/${f}`, 'utf8')).tables);
    } catch {
      /* not every example is a .pzfx table set */
    }
  }
  const names = new Set<string>();
  for (const t of tables) {
    names.add(t.name);
    if (t.xTitle) names.add(t.xTitle);
    for (const d of t.datasets) {
      if (d.title) names.add(d.title);
      for (const l of d.levels ?? []) names.add(l);
    }
    for (const r of t.rowTitles ?? []) r && names.add(r);
  }
  // Fitted parameter names (Top, EC50, HillSlope…) are symbols and stay as they are.
  for (const m of Object.values(MODELS as unknown as Record<string, { params: string[]; derived?: unknown }>)) m.params.forEach((p) => names.add(p));
  for (const p of ['EC50', 'IC50', 'Span', 'Tau']) names.add(p);
  const sorted = [...names].filter((n) => n.length > 1).sort((a, b) => b.length - a.length);
  /** True when nothing but data names, numbers and symbols is left. */
  const onlyData = (s: string) => {
    let x = s;
    for (const n of sorted) x = x.split(n).join(' ');
    x = x.replace(/\bvs\.|\bY = .*|\bP\b|\bHR\b|\bns\b|\b[a-zA-Z]\b|e[+−-]\d+|\bPC\d+|[A-Z][a-z]+\d+[A-Za-z]*/g, ' ');
    return !/[A-Za-z]{2}/.test(x);
  };
  const variants: Record<string, unknown>[] = [{}, { tKind: 'paired' }, { tKind: 'welch' }, { paired: true }, { unequalVar: true }, { model: 'hill' }, { model: 'decay1' }, { posthoc: 'dunnett' }, { posthoc: 'sidak' }, { countModel: 'negbin' }, { countModel: 'quasi' }, { glmInteractions: 'all' }, { glmInteractions: 'none' }, { doeModel: 'linear' }, { doeModel: 'interactions' }, { spcSubgroup: 5, specLSL: 244, specUSL: 256, specTarget: 250 }, { spcRules: 'nelson', specUSL: 256 }, { grrTolerance: 6 }, { stabLower: 95 }, { stabLower: 95, stabUpper: 105 }, { stabUpper: 101 }];

  it('every result string translates', () => {
    const tr = compile('es', es);
    const missing = new Set<string>();
    const check = (s: string | undefined) => {
      if (!s || onlyData(s) || tr.exact.has(s)) return;
      if (translateLabel(s, tr) === s) missing.add(s);
    };
    for (const d of ANALYSES)
      for (const t of tables) {
        if (!d.tables.includes(t.kind)) continue;
        for (const o of variants) {
          const a = { id: 'a', name: d.name, type: d.type, tableId: t.id, datasetIds: t.datasets.slice(0, d.maxSets ?? 99).map((x) => x.id), options: o } as unknown as Analysis;
          let out: AnalysisOutput;
          try {
            out = runAnalysis(a, t);
          } catch {
            continue;
          }
          check(out.error);
          if (out.summary && !tr.exact.has(out.summary))
            for (const s of out.summary.split(/(?<!\bvs)\.\s+/)) check(s.endsWith('.') ? s : s + '.');
          for (const tab of out.tabs) {
            check(tab.name);
            tab.columns?.forEach(check);
            for (const r of tab.rows) [r.label, r.value, ...(r.values ?? [])].forEach(check);
          }
        }
      }
    expect([...missing].sort()).toEqual([]);
  }, 120000);
});
