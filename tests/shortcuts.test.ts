import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { filterShortcuts, keyCaps, SHORTCUTS } from '../src/menu/shortcuts';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

describe('shortcuts sheet', () => {
  it('shows keys as caps, with Mac symbols on a Mac', () => {
    expect(keyCaps('Mod+Shift+C', false)).toEqual(['Ctrl', 'Shift', 'C']);
    expect(keyCaps('Mod+Shift+C', true)).toEqual(['⌘', '⇧', 'C']);
    expect(keyCaps('Shift+Right-click', false)).toEqual(['Shift', 'Right-click']);
    expect(keyCaps('Up', false)).toEqual(['↑']);
    expect(keyCaps('?', false)).toEqual(['?']);
  });

  it('filters by words and by keys', () => {
    const paste = filterShortcuts('paste', SHORTCUTS, false);
    expect(paste.map((g) => g.title)).toEqual(['Data table']);
    expect(filterShortcuts('ctrl+d', SHORTCUTS, false).flatMap((g) => g.items.map((i) => i.label))).toContain('Fill down from the top cell');
    expect(filterShortcuts('zoom pointer', SHORTCUTS, false)).toHaveLength(1);
    expect(filterShortcuts('nothing like this', SHORTCUTS, false)).toEqual([]);
  });

  it('lists every shortcut that a menu shows', () => {
    const listed = new Set(SHORTCUTS.flatMap((g) => g.items.flatMap((i) => [i.keys, i.alt])));
    const used = new Set<string>();
    for (const f of files(join(__dirname, '../src'))) {
      for (const m of readFileSync(f, 'utf8').matchAll(/shortcut: '([^']+)'/g)) used.add(m[1]);
    }
    expect(used.size).toBeGreaterThan(5);
    expect([...used].filter((k) => !listed.has(k))).toEqual([]);
  });
});
