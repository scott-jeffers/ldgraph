import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DICTS, LANGS, t, tn, useLang } from '../src/i18n';

/** Every English string the code passes to t(), tn() or msg(). */
function keysInCode(): Set<string> {
  const files: string[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) {
        if (f !== 'i18n') walk(p);
      } else if (/\.tsx?$/.test(f)) files.push(p);
    }
  };
  walk('src');
  const str = `(?:'((?:[^'\\\\]|\\\\.)*)'|"((?:[^"\\\\]|\\\\.)*)")`;
  const one = new RegExp(`\\b(?:t|tr|msg)\\(\\s*${str}`, 'g');
  const two = new RegExp(`\\btn\\(\\s*[^,]+,\\s*${str}\\s*,\\s*${str}`, 'g');
  const keys = new Set<string>();
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(one)) keys.add(m[1] ?? m[2]);
    for (const m of s.matchAll(two)) {
      keys.add(m[1] ?? m[2]);
      keys.add(m[3] ?? m[4]);
    }
  }
  return keys;
}

const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('interface translations', () => {
  const keys = keysInCode();

  it('finds the wrapped strings', () => {
    expect(keys.size).toBeGreaterThan(150);
    expect(keys.has('Recent projects')).toBe(true);
  });

  for (const [lang, dict] of Object.entries(DICTS)) {
    it(`${lang} covers every string, keeps placeholders and has no stale entries`, () => {
      const missing = [...keys].filter((k) => !(k in dict));
      expect(missing).toEqual([]);
      const stale = Object.keys(dict).filter((k) => !keys.has(k));
      expect(stale).toEqual([]);
      for (const [en, tr] of Object.entries(dict)) {
        expect(tr.trim(), en).not.toBe('');
        expect(holes(tr), en).toEqual(holes(en));
      }
    });
  }

  it('lists each language under its own name', () => {
    expect(LANGS.map((l) => l.code)).toEqual(['en', ...Object.keys(DICTS)].sort((a, b) => LANGS.findIndex((l) => l.code === a) - LANGS.findIndex((l) => l.code === b)));
  });

  it('looks up the chosen language and falls back to English', () => {
    useLang.getState().setLang('de');
    expect(t('Open')).toBe('Öffnen');
    expect(tn(3, '{n} table', '{n} tables')).toBe('3 Tabellen');
    expect(t('Not a known string')).toBe('Not a known string');
    useLang.getState().setLang('ja');
    expect(t('Welcome to {app}', { app: 'X' })).toBe('X へようこそ');
    useLang.getState().setLang('en');
    expect(t('Open')).toBe('Open');
  });
});
