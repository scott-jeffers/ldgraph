// The project library: every project kept in this browser, saved as you work.
//
// Each project is stored in IndexedDB under `project:<id>`, and a small index
// (`library`) lists them for the welcome screen with their title, size, a tiny
// preview and the file each one was last saved to. New, Open and Examples never
// replace a project: each makes a new library entry, so there is nothing to lose.
// Projects from earlier versions (one project in localStorage, then one in
// IndexedDB) move into the library on first start.

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { create } from 'zustand';
import { APP_NAME, FILE_EXTENSION } from '../brand';
import { useUI } from '../model/ui';
import { emptyProject } from '../model/factory';
import { uid } from '../model/ids';
import { fixSelection, useStore, type State } from '../model/store';
import type { DataTable, Project, SheetRef, TableKind } from '../model/types';
import { download, safeName } from '../graph/exportGraph';
import { getItem, LEGACY_PROJECT_KEY, removeItem, setItem } from './storage';
import { decodeShare, isShareHash, newerVersion } from './shareLink';
import { holdPart, isAnyShareHash, isLockHash, parsePart, unlockShare } from './shareMore';

export interface ProjectFile {
  name: string;
  handle?: FileSystemFileHandle;
}

/** One project in the library, as the welcome screen lists it. */
export interface LibraryEntry {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  tables: number;
  graphs: number;
  layouts: number;
  file: (ProjectFile & { dirty: boolean }) | null;
  /** A few values from the first table, for the thumbnail. */
  preview: { kind: TableKind; series: number[][] } | null;
}

const INDEX_KEY = 'library';
const OPEN_KEY = 'open';
const SESSION_KEY = 'session';
const projectKey = (id: string) => `project:${id}`;
/** The id a shared project is shown under. It is never written to the library. */
const SHARED_ID = 'shared';
/** Set for the life of the tab, so a reload reopens the project and a fresh visit shows the welcome screen. */
const TAB_KEY = 'ldgraph.tab-open';

/** When every project was last backed up from this browser (localStorage, so it survives the library). */
const BACKUP_KEY = 'ldgraph.last-backup';
function readLastBackup(): number | null {
  try {
    return Number(localStorage.getItem(BACKUP_KEY)) || null;
  } catch {
    return null;
  }
}

export const useLibrary = create<{ entries: LibraryEntry[]; loaded: boolean; lastBackup: number | null }>(() => ({ entries: [], loaded: false, lastBackup: readLastBackup() }));

const byRecent = (a: LibraryEntry, b: LibraryEntry) => b.updatedAt - a.updatedAt;

function setEntries(entries: LibraryEntry[]) {
  useLibrary.setState({ entries: [...entries].sort(byRecent), loaded: true });
}

async function writeIndex(): Promise<boolean> {
  return setItem(INDEX_KEY, useLibrary.getState().entries);
}

/** A few values from a table's first data sets for a thumbnail; XY rows are put in X order. */
export function tablePreview(t: DataTable, rows = 12): NonNullable<LibraryEntry['preview']> {
  const n = Math.max(t.x.length, ...t.datasets.map((d) => d.values.length));
  const order = Array.from({ length: n }, (_, i) => i);
  if (t.kind === 'xy') order.sort((a, b) => (t.x[a] ?? Infinity) - (t.x[b] ?? Infinity));
  const series = t.datasets.slice(0, 3).map((d) =>
    order
      .map((i) => d.values[i])
      .filter(Boolean)
      .slice(0, rows)
      .map((row) => row.find((v): v is number => typeof v === 'number' && Number.isFinite(v)))
      .filter((v): v is number => v !== undefined),
  );
  return { kind: t.kind, series };
}

function previewOf(p: Project): LibraryEntry['preview'] {
  const t = p.tables[0];
  if (!t) return null;
  return tablePreview(t);
}

function entryFor(id: string, st: Pick<State, 'project' | 'file' | 'fileSaved'>, prev?: LibraryEntry): LibraryEntry {
  const p = st.project;
  return {
    id,
    title: p.info.title || 'Untitled project',
    createdAt: prev?.createdAt ?? Date.now(),
    updatedAt: Date.now(),
    tables: p.tables.length,
    graphs: p.graphs.length,
    layouts: (p.layouts ?? []).length,
    file: st.file ? { name: st.file.name, handle: st.file.handle, dirty: p !== st.fileSaved } : null,
    preview: previewOf(p),
  };
}

/** True when the project has changes that are not in its file (or it has no file and holds any work). */
export function hasUnsavedWork(st: Pick<State, 'project' | 'file' | 'fileSaved'> = useStore.getState()): boolean {
  const p = st.project;
  const empty = !p.tables.length && !p.analyses.length && !(p.layouts ?? []).length && !p.info.notes;
  if (st.file) return p !== st.fileSaved;
  return !empty;
}

// ---- Saving the open project ---------------------------------------------------------

let saveTimer: ReturnType<typeof setTimeout> | undefined;
/** The project object last written, so a save with nothing new is skipped. */
let lastWritten: { id: string; project: Project; file: ProjectFile | null; dirty: boolean } | null = null;

/** Write the open project to the library now. Resolves false (and shows the failure) if it couldn't be kept. */
export async function writeNow(): Promise<boolean> {
  clearTimeout(saveTimer);
  const st = useStore.getState();
  const id = st.projectId;
  if (!id || st.viewOnly) return true;
  const dirty = st.project !== st.fileSaved;
  if (lastWritten && lastWritten.id === id && lastWritten.project === st.project && lastWritten.file === st.file && lastWritten.dirty === dirty) return true;
  const ok = await setItem(projectKey(id), st.project);
  if (ok) {
    lastWritten = { id, project: st.project, file: st.file, dirty };
    const entries = useLibrary.getState().entries;
    const prev = entries.find((e) => e.id === id);
    setEntries([...entries.filter((e) => e.id !== id), entryFor(id, st, prev)]);
    await writeIndex();
  }
  if (useStore.getState().saveState !== (ok ? 'saved' : 'failed')) useStore.setState({ saveState: ok ? 'saved' : 'failed' });
  return ok;
}

/** Save soon: called by the store after every change. */
export function schedulePersist(): void {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void writeNow(), 300);
}

// Never lose the last edit when the window closes or goes to the background.
if (typeof window !== 'undefined') {
  const flush = () => void writeNow();
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
}

// ---- Start-up --------------------------------------------------------------------------

/** Move projects kept by earlier versions into the library. */
async function migrate(entries: LibraryEntry[]): Promise<LibraryEntry[]> {
  const found: { p: Project; file: { name: string; handle?: FileSystemFileHandle; dirty: boolean } | null }[] = [];
  const single = await getItem<Project>('project');
  if (single?.format === 'ldgraph-project') found.push({ p: single, file: (await getItem('file')) ?? null });
  try {
    const raw = localStorage.getItem(LEGACY_PROJECT_KEY);
    const legacy = raw ? (JSON.parse(raw) as Project) : null;
    if (legacy?.format === 'ldgraph-project' && !found.length) found.push({ p: legacy, file: null });
  } catch {
    /* nothing kept there */
  }
  for (const { p, file } of found) {
    const id = uid('prj');
    if (!(await setItem(projectKey(id), p))) continue;
    const st = { project: p, file: file ? { name: file.name, handle: file.handle } : null, fileSaved: file && !file.dirty ? p : null };
    entries = [...entries, entryFor(id, st)];
    await setItem(OPEN_KEY, id);
  }
  if (found.length) {
    await setItem(INDEX_KEY, entries);
    await removeItem('project');
    await removeItem('file');
    try {
      localStorage.removeItem(LEGACY_PROJECT_KEY);
    } catch {
      /* nothing to tidy */
    }
  }
  return entries;
}

/**
 * Before the app first renders: load the library, and reopen the project that was
 * open when this tab reloaded (after an update, say). A fresh visit starts on the welcome screen.
 */
export async function loadLibrary(): Promise<void> {
  const entries = await migrate((await getItem<LibraryEntry[]>(INDEX_KEY)) ?? []);
  setEntries(entries);
  let reload = false;
  try {
    reload = sessionStorage.getItem(TAB_KEY) === '1';
    sessionStorage.setItem(TAB_KEY, '1');
  } catch {
    /* no session storage: always start on the welcome screen */
  }
  const openId = await getItem<string | null>(OPEN_KEY);
  if (typeof location !== 'undefined' && isAnyShareHash(location.hash)) return;
  if (reload && openId && entries.some((e) => e.id === openId)) await openLibraryProject(openId, false);
}

// ---- Switching projects -----------------------------------------------------------------

/**
 * Save the open project before switching away. A project that was never given
 * anything (no tables, notes or file) is dropped instead, so the list doesn't fill with blanks.
 */
async function leaveProject(): Promise<void> {
  const st = useStore.getState();
  if (st.viewOnly) {
    // A shared project was only ever shown: nothing to keep.
    clearTimeout(saveTimer);
    clearShareHash();
    return;
  }
  if (st.projectId && !st.file && !hasUnsavedWork(st) && st.project.info.title === emptyProject().info.title) {
    clearTimeout(saveTimer);
    await removeItem(projectKey(st.projectId));
    setEntries(useLibrary.getState().entries.filter((e) => e.id !== st.projectId));
    await writeIndex();
    return;
  }
  await writeNow();
}

/** Open a project from the library. */
export async function openLibraryProject(id: string, flushFirst = true): Promise<boolean> {
  if (flushFirst && useStore.getState().projectId !== id) await leaveProject();
  const p = await getItem<Project>(projectKey(id));
  const entry = useLibrary.getState().entries.find((e) => e.id === id);
  if (!p || !entry) return false;
  const file = entry.file ? { name: entry.file.name, handle: entry.file.handle } : null;
  lastWritten = null;
  useStore.getState().loadProject(id, p, file, entry.file && !entry.file.dirty ? p : null);
  await setItem(OPEN_KEY, id);
  return true;
}

/** Start a new project in the library and open it. */
export async function newProject(p: Project = emptyProject(), file: ProjectFile | null = null): Promise<string> {
  await leaveProject();
  const id = uid('prj');
  lastWritten = null;
  useStore.getState().loadProject(id, p, file);
  await setItem(OPEN_KEY, id);
  await writeNow();
  return id;
}

/**
 * Open a project read from a file. If the library already holds this very file
 * (same file handle), that entry is updated and opened rather than duplicated.
 */
export async function openProjectFromFile(p: Project, file: ProjectFile): Promise<void> {
  if (file.handle) {
    for (const e of useLibrary.getState().entries) {
      const h = e.file?.handle;
      if (h && (await h.isSameEntry(file.handle).catch(() => false))) {
        if (useStore.getState().projectId !== e.id) await leaveProject();
        lastWritten = null;
        useStore.getState().loadProject(e.id, p, file);
        await setItem(OPEN_KEY, e.id);
        await writeNow();
        return;
      }
    }
  }
  await newProject(p, file);
}

// ---- Shared projects (from a link) ----------------------------------------------------------

/** Take the project out of the address, so a reload or a bookmark doesn't bring the shared copy back. */
function clearShareHash(): void {
  if (typeof location !== 'undefined' && isAnyShareHash(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
}

/** Show a project from a share link, view only. It is not added to the library until saved as a copy. */
export async function viewSharedProject(p: Project): Promise<void> {
  if (!useStore.getState().viewOnly) await leaveProject();
  lastWritten = null;
  useStore.getState().loadProject(SHARED_ID, p, null, null, true);
}

/** Open the project in the address's share link, if there is one. Returns a message when the link can't be read. */
export async function openShareFromAddress(): Promise<string | null> {
  if (typeof location === 'undefined' || !isAnyShareHash(location.hash)) return null;
  const hash = location.hash;
  // A locked link or a piece of a split one shouldn't sit in the address once read.
  if (!isShareHash(hash)) history.replaceState(history.state, '', location.pathname + location.search);
  return openShareHash(hash);
}

/**
 * Open any kind of share fragment. A plain link opens at once; a locked one asks for its
 * passphrase; a piece of a split link is kept until the rest arrive.
 */
export async function openShareHash(hash: string): Promise<string | null> {
  useUI.getState().setShareOpen(false);
  try {
    if (isLockHash(hash)) {
      useUI.getState().setLinkAsk({ kind: 'lock', hash });
      return null;
    }
    const part = parsePart(hash);
    if (part) {
      const r = holdPart(part);
      if ('whole' in r) {
        useUI.getState().setLinkAsk(null);
        return openShareHash(r.whole);
      }
      useUI.getState().setLinkAsk({ kind: 'parts', ...r });
      return null;
    }
    if (!isShareHash(hash)) throw new Error("This link doesn't hold a project.");
    await showShared(decodeShare(hash));
    return null;
  } catch (e) {
    clearShareHash();
    return e instanceof Error ? e.message : String(e);
  }
}

/** Open a locked link with its passphrase. Throws when the passphrase is wrong. */
export async function openLockedShare(hash: string, pass: string): Promise<void> {
  await showShared(await unlockShare(hash, pass));
  useUI.getState().setLinkAsk(null);
}

async function showShared({ project, savedBy }: { project: Project; savedBy?: string }): Promise<void> {
  await viewSharedProject(project);
  useUI.getState().setHome(false);
  const newer = savedBy && newerVersion({ ...project, savedBy });
  // Forward compatibility: an older copy opens a newer link, shows what it understands and says so.
  if (newer) useUI.getState().toast(`This link was made with a newer ${APP_NAME} (${newer}). Reload the page to update and see everything in it.`);
}

/** Keep the shared project being viewed as a new project in this browser, ready to edit. */
export async function saveSharedCopy(): Promise<void> {
  const st = useStore.getState();
  if (!st.viewOnly) return;
  const current = st.current;
  await newProject(st.project);
  if (current.kind !== 'info') useStore.getState().select(current);
}

/** Save, then go back to the welcome screen. */
export async function closeProject(): Promise<void> {
  await leaveProject();
  lastWritten = null;
  useStore.getState().unloadProject();
  await setItem(OPEN_KEY, null);
}

export async function deleteLibraryProject(id: string): Promise<void> {
  if (useStore.getState().projectId === id) await closeProject();
  await removeItem(projectKey(id));
  setEntries(useLibrary.getState().entries.filter((e) => e.id !== id));
  await writeIndex();
}

export async function duplicateLibraryProject(id: string): Promise<void> {
  await writeNow();
  const p = await getItem<Project>(projectKey(id));
  const entry = useLibrary.getState().entries.find((e) => e.id === id);
  if (!p || !entry) return;
  const copy: Project = { ...p, info: { ...p.info, title: `${p.info.title || 'Untitled project'} copy` } };
  const nid = uid('prj');
  if (!(await setItem(projectKey(nid), copy))) return;
  setEntries([...useLibrary.getState().entries, entryFor(nid, { project: copy, file: null, fileSaved: null })]);
  await writeIndex();
}

/** Every project in the library as .ldgraph files in one zip. */
export async function backUpAllProjects(): Promise<number> {
  await writeNow();
  const files: Record<string, Uint8Array> = {};
  const used = new Set<string>();
  for (const e of useLibrary.getState().entries) {
    const p = await getItem<Project>(projectKey(e.id));
    if (!p) continue;
    let name = `${safeName(e.title)}${FILE_EXTENSION}`;
    for (let n = 2; used.has(name); n++) name = `${safeName(e.title)} (${n})${FILE_EXTENSION}`;
    used.add(name);
    files[name] = strToU8(JSON.stringify(p, null, 1));
  }
  const day = new Date();
  const stamp = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  download(`LDGraph projects ${stamp}.zip`, new Blob([zipSync(files)], { type: 'application/zip' }));
  try {
    localStorage.setItem(BACKUP_KEY, String(Date.now()));
  } catch {
    /* private mode: no reminder */
  }
  useLibrary.setState({ lastBackup: Date.now() });
  return Object.keys(files).length;
}

// ---- Reloading for an update ---------------------------------------------------------------

/**
 * Save the project now, plus the open sheet and undo history, so an update can
 * reload the app and put everything back. Resolves false if the project couldn't be kept.
 */
export async function keepWorkForReload(): Promise<boolean> {
  if (!(await writeNow())) return false;
  const st = useStore.getState();
  if (st.projectId) await setItem(SESSION_KEY, { at: Date.now(), id: st.projectId, current: st.current, past: st.past.slice(-50), future: st.future.slice(0, 50) });
  return true;
}

/** After a reload for an update: bring back the open sheet and undo history. */
export async function restoreSession(): Promise<boolean> {
  const s = await getItem<{ at: number; id: string; current: SheetRef; past: Project[]; future: Project[] }>(SESSION_KEY);
  if (!s) return false;
  await removeItem(SESSION_KEY);
  if (Date.now() - s.at > 2 * 60 * 1000 || s.id !== useStore.getState().projectId) return false;
  useStore.setState({ current: s.current, past: s.past ?? [], future: s.future ?? [] });
  fixSelection(useStore.getState, useStore.setState);
  return true;
}

/**
 * Restore a backup: every LDGraph project in a zip is added to the library as a new
 * entry. Nothing already in the library is replaced, and the open project stays open.
 */
export async function restoreBackup(zip: Uint8Array): Promise<{ restored: number; skipped: string[] }> {
  const files = unzipSync(zip);
  const skipped: string[] = [];
  const added: LibraryEntry[] = [];
  for (const [name, bytes] of Object.entries(files)) {
    if (name.endsWith('/')) continue;
    let p: Project | null = null;
    try {
      p = JSON.parse(strFromU8(bytes)) as Project;
    } catch {
      p = null;
    }
    if (!p || p.format !== 'ldgraph-project' || !Array.isArray(p.tables)) {
      skipped.push(name.split('/').pop() || name);
      continue;
    }
    const id = uid('prj');
    if (!(await setItem(projectKey(id), p))) throw new Error('This browser has no room left to restore the backup. Delete some projects and try again.');
    added.push(entryFor(id, { project: p, file: null, fileSaved: null }));
  }
  if (added.length) {
    setEntries([...useLibrary.getState().entries, ...added]);
    await writeIndex();
  }
  return { restored: added.length, skipped };
}
