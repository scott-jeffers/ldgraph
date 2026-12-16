// Saving a project to a file, and opening one so that Save writes back to it.
//
// Chromium browsers (Chrome, Edge and the installed app) have the File System
// Access API, so Save updates the file that was opened, like a desktop program.
// Firefox and Safari don't (https://caniuse.com/mdn-api_window_showsavefilepicker),
// so there Save downloads a copy, as web.dev's "save a file" pattern recommends.

import { APP_NAME, FILE_EXTENSION } from '../brand';
import { download, safeName } from '../graph/exportGraph';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { DATA_EXTENSIONS, importDataFile, openFile } from './openFile';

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

/**
 * Phones and tablets have no Downloads folder people look in, so there a copy goes
 * through the share sheet (Files, Drive, mail) when the browser can share files.
 * https://developer.mozilla.org/docs/Web/API/Navigator/canShare
 */
function shareable(name: string): File | null {
  if (typeof matchMedia === 'undefined' || !matchMedia('(pointer: coarse)').matches || typeof navigator === 'undefined' || !navigator.canShare) return null;
  const f = new File([projectBlob()], name, { type: 'application/json' });
  try {
    return navigator.canShare({ files: [f] }) ? f : null;
  } catch {
    return null;
  }
}

function downloadCopy(): void {
  const project = useStore.getState().project;
  const name = suggestedName();
  const f = shareable(name);
  if (f) {
    navigator
      .share({ files: [f], title: project.info.title || name })
      .then(() => {
        useStore.getState().setFile({ name }, project);
        toast(`Shared ${name}.`);
      })
      .catch((e) => {
        // Cancelled: nothing to do. Refused (no gesture, no target): download instead.
        if (!isAbort(e)) {
          download(name, f);
          useStore.getState().setFile({ name }, project);
          toast(`Downloaded ${name}.`);
        }
      });
    return;
  }
  download(name, projectBlob());
  useStore.getState().setFile({ name }, project);
  toast(`Downloaded ${name}.`);
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

/** Save as: pick a new file where the browser allows it, otherwise download a copy. */
export async function saveProjectAs(): Promise<void> {
  if (!useStore.getState().projectId) return;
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
  if (!useStore.getState().projectId) return;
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

/** Open: the browser's file picker. In Chromium it returns a handle so Save can write back. */
export async function openWithPicker(fallback: () => void): Promise<void> {
  if (!w.showOpenFilePicker) return fallback();
  let handle: FileSystemFileHandle | undefined;
  try {
    [handle] = await w.showOpenFilePicker({
      id: 'ldgraph-project',
      types: [{ description: `${APP_NAME} projects, backups and data`, accept: { 'application/octet-stream': [FILE_EXTENSION, '.json', '.zip', ...DATA_EXTENSIONS] } }],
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

/** Download a copy of the project, whatever the browser can do. */
export function downloadProjectCopy(): void {
  if (useStore.getState().projectId) downloadCopy();
}

/** Import data: add the tables in a CSV or other data file to the open project. */
export function importWithPicker(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = DATA_EXTENSIONS.join(',');
  // Several files at once: each becomes its own table (or tables), one after another.
  input.multiple = true;
  input.onchange = async () => {
    for (const f of Array.from(input.files ?? [])) {
      try {
        toast(await importDataFile(f));
      } catch (e) {
        toast(e instanceof Error ? e.message : String(e));
      }
    }
  };
  input.click();
}

/**
 * Send the project file itself, for projects too big for a link: through the share
 * sheet where the browser can share files (phones, Safari, Chrome on Windows and
 * ChromeOS), otherwise as a download to attach by hand.
 */
export async function sendProjectFile(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const name = `${safeName(useStore.getState().project.info.title)}${FILE_EXTENSION}`;
  const f = new File([projectBlob()], name, { type: 'application/json' });
  let can = false;
  try {
    can = typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [f] });
  } catch {
    can = false;
  }
  if (can) {
    try {
      await navigator.share({ files: [f], title: useStore.getState().project.info.title || name });
      return 'shared';
    } catch (e) {
      if (isAbort(e)) return 'cancelled';
    }
  }
  download(name, f);
  return 'downloaded';
}
