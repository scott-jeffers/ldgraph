// Two more kinds of share link, each with its own prefix so "#share=1." stays frozen:
//
//   #sharelock=1.<salt>.<iv>.<sealed>   A share link sealed with a passphrase. The packed
//       project (the same bytes "#share=1." carries) is encrypted in the browser with
//       AES-GCM (NIST SP 800-38D), under a key derived from the passphrase with PBKDF2-SHA-256
//       (RFC 8018 section 5.2) at LOCK_ROUNDS rounds, per OWASP's Password Storage Cheat Sheet.
//       Only someone with the passphrase can read it; nothing is uploaded.
//
//   #sharepart=1.<id>.<i>.<n>.<piece>   One of n links that together hold one fragment (a
//       "share=1." or "sharelock=1." link) too long to send as one. The app keeps the pieces
//       it has seen in this browser and opens the project once it has all n.
//
// COMPATIBILITY RULE (as for "#share=1."): both encodings are frozen once shipped. A change
// gets a new prefix; these decoders stay. Golden links in tests/fixtures/share-links/.

import { decodeShare, fromBase64Url, isShareHash, toBase64Url } from './shareLink';
import type { Project } from '../model/types';
import { encodeProject } from './shareLink';

export const LOCK_PREFIX = '#sharelock=1.';
export const PART_PREFIX = '#sharepart=1.';
/** PBKDF2 rounds for version 1 of locked links. Frozen: changing it would break old links. */
export const LOCK_ROUNDS = 600_000;

export const isLockHash = (h: string) => h.startsWith(LOCK_PREFIX);
export const isPartHash = (h: string) => h.startsWith(PART_PREFIX);
/** Any fragment that carries a project, or a piece of one. */
export const isAnyShareHash = (h: string) => isShareHash(h) || isLockHash(h) || isPartHash(h);

const subtle = () => {
  const c = globalThis.crypto?.subtle;
  if (!c) throw new Error('This browser cannot lock or unlock links. Open the page over https, or use a newer browser.');
  return c;
};

async function lockKey(pass: string, salt: Uint8Array, use: KeyUsage): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', new TextEncoder().encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: LOCK_ROUNDS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}

/** Seal a "#share=1." fragment with a passphrase. */
export async function lockFragment(shareHash: string, pass: string, rnd: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): Promise<string> {
  if (!isShareHash(shareHash)) throw new Error('Only a share link can be locked.');
  if (!pass) throw new Error('Choose a passphrase.');
  const packed = fromBase64Url(shareHash.slice('#share=1.'.length));
  const salt = rnd(16);
  const iv = rnd(12);
  const key = await lockKey(pass, salt, 'encrypt');
  const sealed = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, packed as BufferSource));
  return `${LOCK_PREFIX}${toBase64Url(salt)}.${toBase64Url(iv)}.${toBase64Url(sealed)}`;
}

/** A project packed and sealed with a passphrase. */
export const lockProject = (p: Project, pass: string) => lockFragment(encodeProject(p), pass);

export class WrongPassphrase extends Error {
  constructor() {
    super("That passphrase doesn't open this link. Check it and try again.");
  }
}

/** Open a "#sharelock=1." fragment back into the "#share=1." fragment it seals. */
export async function unlockFragment(hash: string, pass: string): Promise<string> {
  if (!isLockHash(hash)) throw new Error("This link isn't locked.");
  const [s, i, c] = hash.slice(LOCK_PREFIX.length).replace(/[^A-Za-z0-9_.-]/g, '').split('.');
  let salt: Uint8Array, iv: Uint8Array, sealed: Uint8Array;
  try {
    salt = fromBase64Url(s);
    iv = fromBase64Url(i);
    sealed = fromBase64Url(c);
  } catch {
    salt = iv = sealed = new Uint8Array();
  }
  if (salt.length !== 16 || iv.length !== 12 || sealed.length < 17) throw new Error('This locked link is damaged or was cut short. Ask for the link again, or for the project file.');
  const key = await lockKey(pass, salt, 'decrypt');
  let plain: Uint8Array;
  try {
    plain = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, sealed as BufferSource));
  } catch {
    // AES-GCM checks its tag, so a wrong passphrase (or a damaged link) fails here.
    throw new WrongPassphrase();
  }
  return '#share=1.' + toBase64Url(plain);
}

export async function unlockShare(hash: string, pass: string): Promise<{ project: Project; savedBy?: string }> {
  return decodeShare(await unlockFragment(hash, pass));
}

// ---- Split links ---------------------------------------------------------------------------

export interface Part {
  id: string;
  /** 1-based. */
  i: number;
  n: number;
  piece: string;
}

/** A short name for the whole fragment, the same in every piece (FNV-1a, 2 x 32 bits, base 36). */
function partId(s: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ s.length;
  for (let k = 0; k < s.length; k++) {
    const c = s.charCodeAt(k);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x01000193 + 2);
  }
  return ((a >>> 0).toString(36) + (b >>> 0).toString(36)).slice(0, 10);
}

/**
 * Cut a share fragment ("#share=1.…" or "#sharelock=1.…") into links of at most `maxLen`
 * characters each, counting `base` (the address up to the "#").
 */
export function splitFragment(hash: string, base: string, maxLen: number): string[] {
  if (!isShareHash(hash) && !isLockHash(hash)) throw new Error('Only a share link can be split.');
  const body = hash.slice(1);
  const id = partId(body);
  // Room for the piece once the address, prefix and "id.i.n." are in.
  const head = base.length + PART_PREFIX.length + id.length + 3 + 2 * String(Math.ceil(body.length / 100)).length;
  const room = maxLen - head;
  if (room < 100) throw new Error('Links that short cannot hold a project.');
  // No piece ends in "." (pasted text may lose a final full stop), so a cut never falls just after one.
  const pieces: string[] = [];
  for (let at = 0; at < body.length; ) {
    let end = Math.min(body.length, at + room);
    while (end < body.length && body[end - 1] === '.') end--;
    pieces.push(body.slice(at, end));
    at = end;
  }
  return pieces.map((piece, k) => `${base}${PART_PREFIX}${id}.${k + 1}.${pieces.length}.${piece}`);
}

export function parsePart(hash: string): Part | null {
  if (!isPartHash(hash)) return null;
  const m = /^([a-z0-9]{1,16})\.(\d{1,4})\.(\d{1,4})\.(.*)$/s.exec(hash.slice(PART_PREFIX.length));
  if (!m) return null;
  const i = +m[2];
  const n = +m[3];
  if (i < 1 || n < 1 || i > n) return null;
  return { id: m[1], i, n, piece: m[4].replace(/[^A-Za-z0-9_.=-]/g, '') };
}

/** Find share links of any kind in pasted text (several links pasted at once). */
export function fragmentsIn(text: string): string[] {
  const out: string[] = [];
  // A full stop after a link ends the sentence, not the link (none of these links ends in one).
  for (const m of text.matchAll(/#share(?:part|lock)?=1\.[A-Za-z0-9_.=-]+/g)) out.push(m[0].replace(/\.+$/, ''));
  return out;
}

const STORE = 'ldgraph.parts.';
/** Pieces are kept for a week, then forgotten. */
const KEEP_MS = 7 * 24 * 3600 * 1000;

interface Held {
  n: number;
  at: number;
  pieces: Record<number, string>;
}

function readHeld(id: string): Held | null {
  try {
    const h = JSON.parse(localStorage.getItem(STORE + id) ?? 'null') as Held | null;
    return h && Date.now() - h.at < KEEP_MS ? h : null;
  } catch {
    return null;
  }
}

/** Memory for the pieces when this browser won't keep them (private mode). */
const mem = new Map<string, Held>();

/**
 * Keep one piece. Returns the whole fragment once every piece is here, or which pieces
 * are still missing.
 */
export function holdPart(p: Part): { whole: string } | { id: string; n: number; have: number[] } {
  const prev = readHeld(p.id) ?? mem.get(p.id);
  const h: Held = prev && prev.n === p.n ? prev : { n: p.n, at: Date.now(), pieces: {} };
  h.pieces[p.i] = p.piece;
  h.at = Date.now();
  const have = Object.keys(h.pieces).map(Number).sort((a, b) => a - b);
  if (have.length === p.n) {
    forgetParts(p.id);
    const body = have.map((k) => h.pieces[k]).join('');
    if (partId(body) !== p.id) throw new Error("These links don't belong together, or one was cut short. Ask for the links again.");
    return { whole: '#' + body };
  }
  mem.set(p.id, h);
  try {
    localStorage.setItem(STORE + p.id, JSON.stringify(h));
  } catch {
    /* kept in memory for this visit */
  }
  return { id: p.id, n: p.n, have };
}

export function heldParts(id: string): number[] {
  const h = readHeld(id) ?? mem.get(id);
  return h ? Object.keys(h.pieces).map(Number).sort((a, b) => a - b) : [];
}

export function forgetParts(id: string): void {
  mem.delete(id);
  try {
    localStorage.removeItem(STORE + id);
  } catch {
    /* nothing kept */
  }
}

/**
 * Put split links back together without keeping anything: every piece must be in `hashes`.
 * Returns the whole fragment, or throws a message naming what is missing.
 */
export function joinParts(hashes: string[]): string {
  const parts = hashes.map(parsePart).filter((p): p is Part => !!p);
  if (!parts.length) throw new Error('No split links found.');
  const { id, n } = parts[0];
  const pieces = new Map<number, string>();
  for (const p of parts) if (p.id === id && p.n === n) pieces.set(p.i, p.piece);
  const missing = Array.from({ length: n }, (_, k) => k + 1).filter((k) => !pieces.has(k));
  if (missing.length) throw new Error(`This project is split across ${n} links; link ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} missing.`);
  const body = Array.from({ length: n }, (_, k) => pieces.get(k + 1)).join('');
  if (partId(body) !== id) throw new Error("These links don't belong together, or one was cut short. Ask for the links again.");
  return '#' + body;
}
