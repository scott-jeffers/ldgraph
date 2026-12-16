import { describe, expect, it } from 'vitest';
import { buildDocs } from '../src/docs/site';
import { TOPICS } from '../src/help/topics';

describe('documentation site', () => {
  const files = buildDocs('9.9.9');
  const names = new Set(files.map((f) => f.path));

  it('has a page for every help topic, the guides and a home page', () => {
    for (const t of TOPICS) expect(names.has(`${t.id}.html`)).toBe(true);
    for (const p of ['index.html', 'quick-start.html', 'graph-types.html', 'shortcuts.html', 'files.html', 'docs.css']) expect(names.has(p)).toBe(true);
  });

  it('links only to pages that exist', () => {
    for (const f of files.filter((x) => x.path.endsWith('.html')))
      for (const m of f.html.matchAll(/href="([a-z0-9-]+\.html)"/g)) expect(names.has(m[1]), `${f.path} → ${m[1]}`).toBe(true);
  });

  it('stays clear of other products and file formats it must not name', () => {
    for (const f of files) expect(f.html).not.toMatch(/pzfx|\.prism|graphpad|\bprism\b/i);
  });

  it('escapes text and shows the version', () => {
    const t = files.find((f) => f.path === 'analysis-anova1.html')!.html;
    expect(t).toContain('9.9.9');
    expect(t).not.toMatch(/P < 0/);
  });
});
