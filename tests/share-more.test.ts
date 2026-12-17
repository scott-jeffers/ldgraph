import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { decodeShare, encodeProject } from '../src/io/shareLink';
import { forgetParts, fragmentsIn, heldParts, holdPart, isAnyShareHash, joinParts, lockFragment, parsePart, splitFragment, unlockFragment, unlockShare, WrongPassphrase } from '../src/io/shareMore';

const DIR = 'tests/fixtures/share-links';
const PLAIN = readFileSync(`${DIR}/v0.88.0-samples.txt`, 'utf8').trim();
const PASS = 'correct horse battery staple';
const BASE = 'https://ldgraph.com/app/';

describe('locked links', () => {
  it('seal and open back to the same plain link', async () => {
    const locked = await lockFragment(PLAIN, PASS);
    expect(locked.startsWith('#sharelock=1.')).toBe(true);
    expect(locked).not.toContain(PLAIN.slice(20, 60));
    expect(await unlockFragment(locked, PASS)).toBe(PLAIN);
  });
  it('refuse a wrong passphrase', async () => {
    const locked = await lockFragment(PLAIN, PASS);
    await expect(unlockFragment(locked, 'correct horse battery stapl')).rejects.toBeInstanceOf(WrongPassphrase);
  });
  it('say a cut-short link is damaged', async () => {
    const locked = await lockFragment(PLAIN, PASS);
    await expect(unlockFragment(locked.slice(0, 30), PASS)).rejects.toThrow(/damaged|passphrase/);
  });
  it('lock the same project twice to different links (fresh salt and IV)', async () => {
    expect(await lockFragment(PLAIN, PASS)).not.toBe(await lockFragment(PLAIN, PASS));
  });
});

describe('split links', () => {
  it('cut a link into pieces that each fit, and join them in any order', () => {
    const parts = splitFragment(PLAIN, BASE, 2000);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(p.length).toBeLessThanOrEqual(2000);
    const hashes = parts.map((p) => p.slice(p.indexOf('#'))).reverse();
    expect(joinParts(hashes)).toBe(PLAIN);
  });
  it('find every link in pasted text', () => {
    const parts = splitFragment(PLAIN, BASE, 2000);
    const pasted = parts.join('\n\nand the next one: ') + '.';
    expect(fragmentsIn(pasted).length).toBe(parts.length);
    expect(joinParts(fragmentsIn(pasted))).toBe(PLAIN);
  });
  it('name the missing piece', () => {
    const parts = splitFragment(PLAIN, BASE, 2000).map((p) => p.slice(p.indexOf('#')));
    expect(() => joinParts(parts.slice(1))).toThrow(/link 1 is missing/);
  });
  it('refuse pieces that were changed', () => {
    const parts = splitFragment(PLAIN, BASE, 2000).map((p) => p.slice(p.indexOf('#')));
    parts[0] = parts[0].slice(0, -3) + 'AAA';
    expect(() => joinParts(parts)).toThrow(/belong together/);
  });
  it('are kept as they arrive until the last one opens the project', () => {
    const parts = splitFragment(PLAIN, BASE, 2000).map((p) => p.slice(p.indexOf('#')));
    const first = parsePart(parts[1])!;
    forgetParts(first.id);
    let r = holdPart(first);
    expect('whole' in r).toBe(false);
    expect(heldParts(first.id)).toEqual([2]);
    for (const h of [parts[0], ...parts.slice(2)]) r = holdPart(parsePart(h)!);
    expect(r).toEqual({ whole: PLAIN });
    expect(heldParts(first.id)).toEqual([]);
  });
  it('can carry a locked link', async () => {
    const locked = await lockFragment(PLAIN, PASS);
    const parts = splitFragment(locked, BASE, 2000).map((p) => p.slice(p.indexOf('#')));
    expect(parts.every(isAnyShareHash)).toBe(true);
    expect(await unlockFragment(joinParts(parts), PASS)).toBe(PLAIN);
  });
});

// Golden: once made, these files never change, and must open the same project forever.
describe('golden locked and split links', () => {
  it('open to the same project as the plain link', async () => {
    const lockFile = `${DIR}/v0.89.0-locked.link`;
    const splitFile = `${DIR}/v0.89.0-split.links`;
    if (!existsSync(lockFile)) writeFileSync(lockFile, (await lockFragment(PLAIN, PASS)) + '\n');
    if (!existsSync(splitFile)) {
      const parts = splitFragment(PLAIN, BASE, 2000);
      writeFileSync(splitFile, [...parts.slice(1), parts[0]].join('\n') + '\n');
    }
    const want = JSON.stringify(decodeShare(PLAIN));
    expect(JSON.stringify(await unlockShare(readFileSync(lockFile, 'utf8').trim(), PASS))).toBe(want);
    const lines = readFileSync(splitFile, 'utf8').trim().split('\n');
    expect(JSON.stringify(decodeShare(joinParts(fragmentsIn(lines.join('\n')))))).toBe(want);
    // A plain link of today's project still uses the frozen prefix.
    expect(encodeProject(decodeShare(PLAIN).project).startsWith('#share=1.')).toBe(true);
  });
});
