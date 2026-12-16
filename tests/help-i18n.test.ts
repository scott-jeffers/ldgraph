import { describe, expect, it } from 'vitest';
import { TOPICS } from '../src/help/topics';
import { loadHelpTexts, localTopic } from '../src/help/localized';

const LANGS = ['es', 'fr', 'de', 'zh', 'ja'] as const;

describe('help pages in other languages', () => {
  for (const lang of LANGS) {
    it(`${lang} has every page, with the same paragraphs, checks and defaults as the English`, async () => {
      const texts = await loadHelpTexts(lang);
      // A new page needs its translations too (src/help/i18n/<lang>.ts); until then it shows in English.
      expect(TOPICS.filter((t) => !texts[t.id]).map((t) => t.id)).toEqual([]);
      expect(Object.keys(texts).filter((id) => !TOPICS.some((t) => t.id === id))).toEqual([]);
      for (const t of TOPICS) {
        const x = texts[t.id];
        expect(x.title.trim(), t.id).not.toBe('');
        expect(x.summary.trim(), t.id).not.toBe('');
        expect(x.body?.length ?? 0, `${t.id} body`).toBe(t.body?.length ?? 0);
        expect(x.checks?.length ?? 0, `${t.id} checks`).toBe(t.checks?.length ?? 0);
        expect(!!x.defaults, `${t.id} defaults`).toBe(!!t.defaults);
      }
    });
  }

  it('shows a page in English where a translation is missing or out of step', async () => {
    const es = await loadHelpTexts('es');
    const t = TOPICS.find((x) => x.id === 'analysis-ttest')!;
    expect(localTopic(t, es).title).toBe('Prueba t');
    expect(localTopic(t, undefined)).toBe(t);
    const short = { [t.id]: { ...es[t.id], checks: ['solo una'] } };
    expect(localTopic(t, short).checks).toEqual(t.checks);
  });
});
