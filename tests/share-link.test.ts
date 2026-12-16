import { describe, expect, it } from 'vitest';
import { deflateSync, strToU8 } from 'fflate';
import { decodeProject, encodeProject, isShareHash, linkTier, shareUrl } from '../src/io/shareLink';
import { emptyProject, newGraph, newTable } from '../src/model/factory';
import { useStore } from '../src/model/store';
import type { Project } from '../src/model/types';

const b64url = (b: Uint8Array) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

function sample(): Project {
  const t = newTable('column', 'Plant growth');
  return { ...emptyProject(), info: { title: 'Plant growth', experimenter: '', notes: 'n = 10' }, tables: [t], graphs: [newGraph(t)] };
}

describe('share links', () => {
  it('round-trips a whole project through the link fragment', () => {
    const p = sample();
    const hash = encodeProject(p);
    expect(isShareHash(hash)).toBe(true);
    expect(hash).toMatch(/^#share=1\.[A-Za-z0-9_-]+$/);
    expect(decodeProject(hash)).toEqual(p);
  });

  it('puts the project after the #, so it never reaches a server', () => {
    const url = shareUrl(sample(), 'https://example.org/');
    const u = new URL(url);
    expect(u.pathname).toBe('/');
    expect(u.search).toBe('');
    expect(u.hash.startsWith('#share=1.')).toBe(true);
  });

  it('keeps a small project short', () => {
    expect(encodeProject(sample()).length).toBeLessThan(2000);
  });

  it('says a damaged or cut-short link is damaged', () => {
    const hash = encodeProject(sample());
    expect(() => decodeProject(hash.slice(0, hash.length - 40))).toThrow(/damaged or was cut short/);
    expect(() => decodeProject('#share=1.@@@')).toThrow(/damaged/);
  });

  it('refuses anything that is not a project', () => {
    const hash = '#share=1.' + b64url(deflateSync(strToU8(JSON.stringify({ hello: 'world' }))));
    expect(() => decodeProject(hash)).toThrow(/doesn't hold a project/);
  });

  it('refuses a link that unpacks to something huge', () => {
    const bomb = '#share=1.' + b64url(deflateSync(new Uint8Array(80 * 1024 * 1024).fill(32), { level: 9 }));
    expect(bomb.length).toBeLessThan(200_000);
    expect(() => decodeProject(bomb)).toThrow(/damaged/);
  });

  it('drops layout pictures that are not embedded images', () => {
    const p = sample();
    const layout = { id: 'l1', name: 'Layout 1', widthMm: 210, heightMm: 297, rows: 1, cols: 1, panels: [null], letters: 'none', gapMm: 4, mode: 'free', items: [
      { id: 'a', kind: 'image', src: 'javascript:alert(1)' },
      { id: 'b', kind: 'image', src: 'data:image/png;base64,AAAA' },
      { id: 'c', kind: 'text' },
    ] } as unknown as NonNullable<Project['layouts']>[number];
    const out = decodeProject(encodeProject({ ...p, layouts: [layout] }));
    expect(out.layouts![0].items!.map((i) => i.id)).toEqual(['b', 'c']);
  });

  it('grades link length by where it can travel', () => {
    expect(linkTier(1500)).toBe('anywhere');
    expect(linkTier(20_000)).toBe('email');
    expect(linkTier(500_000)).toBe('long');
    expect(linkTier(3_000_000)).toBe('too-long');
  });
});

describe('a shared project is view only', () => {
  it('refuses edits until it is saved as a copy', () => {
    const p = sample();
    useStore.getState().loadProject('shared', p, null, null, true);
    useStore.getState().renameTable(p.tables[0].id, 'Renamed');
    expect(useStore.getState().project).toBe(p);
    expect(useStore.getState().past).toHaveLength(0);
    useStore.getState().unloadProject();
    expect(useStore.getState().viewOnly).toBe(false);
  });
});
