/**
 * Data files given to the API: the same readers the app's Open command uses, so a file
 * opens here exactly as it would in the app. Files arrive as text, as base64, or as an
 * https link the server downloads once; nothing is kept.
 */
import { importPrism } from '../io/prismFile';
import { importPzfx } from '../io/pzfx';
import { tableFromDelimited } from '../io/delimited';
import { tablesFromXlsx } from '../io/xlsx';
import { APP_NAME } from '../brand';
import type { DataTable, Project } from '../model/types';
import { SpecError } from './spec';

/** The largest file the API reads (after base64 decoding or download). */
export const MAX_FILE_BYTES = 6 * 1024 * 1024;

export const FILE_KINDS = ['.csv', '.tsv', '.txt', '.xlsx', '.pzfx', '.prism', '.ldgraph', '.json'] as const;

export interface OpenedFile {
  /** Data tables read from a data file. */
  tables: DataTable[];
  /** A whole LDGraph project, when the file is one. */
  project?: Project;
  /** Tables the reader couldn't take, with the reason. */
  skipped: string[];
}

const extOf = (name: string) => (name.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? '');
export const baseName = (n: string) => n.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '') || 'Data';

function fromBase64(s: string): Uint8Array {
  const clean = s.replace(/^data:[^,]*,/, '').replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*=*$/.test(clean)) throw new SpecError('content_base64 is not valid base64.');
  if ((clean.length * 3) / 4 > MAX_FILE_BYTES) throw new SpecError(`The file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB. Open it in the app instead.`);
  const bin = atob(clean + '='.repeat((4 - (clean.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const isZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;

/** Read a file's tables (or whole project) by its name's extension. */
export function readFile(name: string, bytes: Uint8Array): OpenedFile {
  const ext = extOf(name);
  const text = () => new TextDecoder().decode(bytes);
  try {
    if (ext === '.prism' || (ext === '' && isZip(bytes) && !isXlsx(bytes))) return importPrism(bytes);
    if (ext === '.xlsx') return tablesFromXlsx(bytes);
    if (ext === '.pzfx') {
      if (typeof DOMParser === 'undefined') throw new Error('This server has no XML reader.');
      return importPzfx(text());
    }
    if (ext === '.ldgraph' || ext === '.json') {
      let p: Project;
      try {
        p = JSON.parse(text()) as Project;
      } catch {
        throw new Error(`${name} isn't an ${APP_NAME} project.`);
      }
      if (!p || p.format !== 'ldgraph-project' || !Array.isArray(p.tables)) throw new Error(`${name} isn't an ${APP_NAME} project.`);
      return { tables: p.tables, project: p, skipped: [] };
    }
    if (ext === '.csv' || ext === '.tsv' || ext === '.txt' || ext === '') {
      const t = tableFromDelimited(text(), baseName(name));
      return { tables: t ? [t] : [], skipped: [] };
    }
  } catch (e) {
    if (e instanceof SpecError) throw e;
    throw new SpecError(`${name} could not be read: ${e instanceof Error ? e.message.replace(/\s+/g, ' ').trim() : String(e)}`);
  }
  throw new SpecError(`${APP_NAME} can't read ${ext} files. It reads ${FILE_KINDS.join(', ')}.`);
}

function isXlsx(b: Uint8Array): boolean {
  // An .xlsx is a zip too; its first entry is usually [Content_Types].xml.
  return new TextDecoder().decode(b.subarray(30, 60)).includes('Content_Types');
}

/** Download a file from an https link, at most MAX_FILE_BYTES, within 15 seconds. */
export async function download(url: string): Promise<{ name: string; bytes: Uint8Array }> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new SpecError('url is not a web address.');
  }
  if (u.protocol !== 'https:') throw new SpecError('url must start with https://.');
  let res: Response;
  try {
    res = await fetch(u.toString(), { redirect: 'follow', signal: AbortSignal.timeout(15_000), headers: { 'User-Agent': `${APP_NAME}-API` } });
  } catch {
    throw new SpecError(`The file at ${u.host} could not be downloaded.`);
  }
  if (!res.ok) throw new SpecError(`The file at ${u.host} could not be downloaded (HTTP ${res.status}).`);
  if (Number(res.headers.get('Content-Length') ?? 0) > MAX_FILE_BYTES) throw new SpecError(`The file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB. Open it in the app instead.`);
  const reader = res.body?.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_FILE_BYTES) {
        await reader.cancel();
        throw new SpecError(`The file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB. Open it in the app instead.`);
      }
      parts.push(value);
    }
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    bytes.set(p, at);
    at += p.length;
  }
  // The name from the link's last path part, or the server's suggested file name.
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const suggested = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i)?.[1];
  const name = suggested ? decodeURIComponent(suggested) : decodeURIComponent(u.pathname.split('/').pop() || 'data');
  return { name, bytes };
}

/** The file named by a tool call: text, base64 or a link. */
export async function fileFromArgs(args: Record<string, unknown>): Promise<{ name: string; bytes: Uint8Array }> {
  const given = ['content_text', 'content_base64', 'url'].filter((k) => args[k] !== undefined);
  if (given.length !== 1) throw new SpecError('Give the file one way: content_text, content_base64 or url.');
  if (args.url !== undefined) {
    if (typeof args.url !== 'string') throw new SpecError('url must be text.');
    const got = await download(args.url);
    return { name: typeof args.name === 'string' && args.name ? args.name : got.name, bytes: got.bytes };
  }
  if (typeof args.name !== 'string' || !args.name) throw new SpecError('name is needed: the file name with its extension, e.g. "results.csv".');
  if (args.content_text !== undefined) {
    if (typeof args.content_text !== 'string') throw new SpecError('content_text must be text.');
    const bytes = new TextEncoder().encode(args.content_text);
    if (bytes.length > MAX_FILE_BYTES) throw new SpecError(`The file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB. Open it in the app instead.`);
    return { name: args.name, bytes };
  }
  if (typeof args.content_base64 !== 'string') throw new SpecError('content_base64 must be text.');
  return { name: args.name, bytes: fromBase64(args.content_base64) };
}
