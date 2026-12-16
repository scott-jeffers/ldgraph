// Saving a project to a file, and opening one so that Save writes back to it.
//
// Chromium browsers (Chrome, Edge and the installed app) have the File System
// Access API, so Save updates the file that was opened, like a desktop program.
// Firefox and Safari don't (https://caniuse.com/mdn-api_window_showsavefilepicker),
// so there Save downloads a copy, as web.dev's "save a file" pattern recommends.

import { APP_NAME, FILE_EXTENSION } from '../brand';
import { download, safeName } from '../graph/exportGraph';
import { hasUnsavedWork, useStore } from '../model/store';
import { useUI } from '../model/ui';
import { openFile } from './openFile';

const toast = (t: string) => useUI.getState().toast(t);

interface PickerType {
  description: string;
  accept: Record<string, string[]>;
}
interface PickerWindow {
  showSaveFilePicker?: (o: { suggestedName?: string; types?: PickerType[]; id?: string }) => Promise<FileSystemFileHandle>;
  showOpenFilePicker?: (o: { types?: PickerType[]; id?: string; multiple?: boolean; excludeAcceptAllOption?: boolean }) => Promise<FileSystemFileHandle[]>;
}
const w = (typeof window !== 'undefined' ? window : {}) as unknown as PickerWindow;

/** True where Save can write back to the opened file. */
export const canSaveInPlace = typeof w.showSaveFilePicker === 'function';

const PROJECT_TYPE: PickerType = { description: `${APP_NAME} project`, accept: { 'application/x-ldgraph+json': [FILE_EXTENSION] } };

function projectBlob(): Blob {
  return new Blob([JSON.stringify(useStore.getState().project, null, 1)], { type: 'application/json' });
}

function suggestedName(): string {
  const st = useStore.getState();
  return st.file?.name ?? `${safeName(st.project.info.title)}${FILE_EXTENSION}`;
}

async function writeTo(handle: FileSystemFileHandle): Promise<void> {
  const h = handle as FileSystemFileHandle & {
    queryPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
    requestPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
  };
  if (h.queryPermission && (await h.queryPermission({ mode: 'readwrite' })) !== 'granted') {
    if (!h.requestPermission || (await h.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error('permission');
  }
  const project = useStore.getState().project;
  const stream = await handle.createWritable();
  await stream.write(projectBlob());
  await stream.close();
  useStore.getState().setFile({ name: handle.name, handle }, project);
}

function downloadCopy(): void {
  const project = useStore.getState().project;
  const name = suggestedName();
  download(name, projectBlob());
  useStore.getState().setFile({ name }, project);
  toast(`Downloaded ${name}.`);
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

/** Save as: pick a new file where the browser allows it, otherwise download a copy. */
export async function saveProjectAs(): Promise<void> {
  if (!w.showSaveFilePicker) return downloadCopy();
  try {
    const handle = await w.showSaveFilePicker({ suggestedName: suggestedName(), types: [PROJECT_TYPE], id: 'ldgraph-project' });
    await writeTo(handle);
    toast(`Saved to ${handle.name}.`);
  } catch (e) {
    if (!isAbort(e)) toast(`Couldn't save the file. ${e instanceof Error ? e.message : ''}`.trim());
  }
}

/** Save: write back to the project's file when there is one, otherwise as Save as. */
export async function saveProject(): Promise<void> {
  const handle = useStore.getState().file?.handle;
  if (handle && canSaveInPlace) {
    try {
      await writeTo(handle);
      return;
    } catch {
      // The file moved, or permission was refused: ask where to save instead.
    }
  }
  return saveProjectAs();
}

/**
 * Asks before replacing a project that holds work not saved to a file.
 * Returns true to go ahead.
 */
export function confirmReplace(what: string): boolean {
  const st = useStore.getState();
  if (!hasUnsavedWork(st)) return true;
  const where = st.file ? `It has changes that aren't saved to ${st.file.name}.` : "It isn't saved to a file yet.";
  return confirm(`${what} This replaces “${st.project.info.title || 'Untitled project'}”. ${where}\n\nChoose Cancel, then Save, to keep a copy first.`);
}

/** Open: the browser's file picker. In Chromium it returns a handle so Save can write back. */
export async function openWithPicker(fallback: () => void): Promise<void> {
  if (!w.showOpenFilePicker) return fallback();
  let handle: FileSystemFileHandle | undefined;
  try {
    [handle] = await w.showOpenFilePicker({
      id: 'ldgraph-project',
      types: [{ description: `${APP_NAME} projects and data`, accept: { 'application/octet-stream': [FILE_EXTENSION, '.json', '.pzfx', '.prism'] } }],
    });
  } catch (e) {
    if (!isAbort(e)) fallback();
    return;
  }
  if (handle) await openAndReport(await handle.getFile(), handle);
}

/** Open a file and show what happened. */
export async function openAndReport(f: File, handle?: FileSystemFileHandle): Promise<void> {
  try {
    const msg = await openFile(f, handle);
    if (msg) toast(msg);
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e));
  }
}
