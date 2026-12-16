// Share links: the whole project, compressed, inside the link itself.
//
// The project goes after the "#" of the address (the fragment). Browsers never send the
// fragment to the web server (RFC 3986 section 3.5; https://developer.mozilla.org/docs/Web/URI/Reference/Fragment),
// so opening a link loads the page as usual and the project is unpacked in the browser.
// Nothing is uploaded, and there is no server that keeps links. The cost is length:
// a bigger project makes a longer link, and some apps cut long links short.
//
// Format: #share=1.<base64url of the DEFLATE-compressed project JSON> (RFC 1951, RFC 4648 section 5).

import { Inflate, deflateSync, strFromU8, strToU8 } from 'fflate';
import { APP_DOMAIN, APP_PATH } from '../brand';
import type { Project } from '../model/types';

const PREFIX = '#share=1.';
/** No shared project unpacks to more than this, so a crafted link can't fill memory. */
const MAX_UNPACKED = 64 * 1024 * 1024;

/**
 * How far a link of a given length travels. Chromium refuses addresses over 2 MB
 * (https://chromium.googlesource.com/chromium/src/+/main/docs/security/url_display_guidelines/url_display_guidelines.md);
 * chat apps cap a message at tens of thousands of characters (Slack: 40,000,
 * https://api.slack.com/methods/chat.postMessage); text messages and social posts cut far sooner.
 */
export const LINK_TIERS = [
  { max: 2_000, tier: 'anywhere' },
  { max: 30_000, tier: 'email' },
  { max: 2_000_000, tier: 'long' },
] as const;
export type LinkTier = (typeof LINK_TIERS)[number]['tier'] | 'too-long';

export function linkTier(length: number): LinkTier {
  return LINK_TIERS.find((x) => length <= x.max)?.tier ?? 'too-long';
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** The fragment that carries a project ("#share=1.…"). */
export function encodeProject(p: Project): string {
  return PREFIX + toBase64Url(deflateSync(strToU8(JSON.stringify(p)), { level: 9 }));
}

/** A full link to the app with the project inside. */
export function shareUrl(p: Project, base = typeof location !== 'undefined' && location.origin.startsWith('http') ? location.origin + location.pathname : `https://${APP_DOMAIN}/${APP_PATH}`): string {
  return base + encodeProject(p);
}

export function isShareHash(hash: string): boolean {
  return hash.startsWith(PREFIX);
}

/** Read a project from a share fragment. Throws a message for the person when the link is damaged. */
export function decodeProject(hash: string): Project {
  if (!isShareHash(hash)) throw new Error("This link doesn't hold a project.");
  let p: Project;
  try {
    const packed = fromBase64Url(hash.slice(PREFIX.length).replace(/[^A-Za-z0-9_-]/g, ''));
    p = JSON.parse(strFromU8(inflateCapped(packed))) as Project;
  } catch {
    throw new Error('This share link is damaged or was cut short. Ask for the link again, or for the project file.');
  }
  if (!p || p.format !== 'ldgraph-project' || !Array.isArray(p.tables) || !Array.isArray(p.graphs) || !Array.isArray(p.analyses) || !p.info) {
    throw new Error("This share link doesn't hold a project this version can open.");
  }
  return sanitize(p);
}

/** Unpack, stopping once the output passes MAX_UNPACKED (a few bytes can unpack to gigabytes). */
function inflateCapped(packed: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [];
  let size = 0;
  let done = false;
  const inf = new Inflate((chunk, final) => {
    size += chunk.length;
    if (size > MAX_UNPACKED) throw new Error('too big');
    parts.push(chunk);
    if (final) done = true;
  });
  for (let i = 0; i < packed.length; i += 0x4000) inf.push(packed.subarray(i, i + 0x4000), i + 0x4000 >= packed.length);
  if (!done) throw new Error('cut short');
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of parts) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** Pictures on layouts must be pictures: anything other than an embedded image is dropped. */
function sanitize(p: Project): Project {
  if (!p.layouts) return p;
  return {
    ...p,
    layouts: p.layouts.map((l) =>
      Array.isArray(l.items) ? { ...l, items: l.items.filter((it) => it.src === undefined || (typeof it.src === 'string' && /^data:image\/(png|jpeg|gif|webp|svg\+xml);/i.test(it.src))) } : l,
    ),
  };
}
