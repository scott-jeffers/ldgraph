import { hasUnsavedWork, useStore } from '../model/store';
import { canSaveInPlace, saveProject } from '../io/projectFile';

/**
 * Where the project's work is kept, under the app name at the top left.
 * Green: saved to its file. Amber: changes not in the file yet. Blue: kept only
 * in this browser. Red: this browser couldn't save, so download a copy now.
 */
export function SaveStatus() {
  const { project, file, fileSaved, saveState } = useStore();
  const title = project.info.title || 'Untitled project';
  const unsaved = hasUnsavedWork({ project, file, fileSaved });
  const save = () => void saveProject();
  const verb = canSaveInPlace ? 'save it to a file' : 'download a copy';

  let chip: React.ReactNode;
  if (saveState === 'failed') {
    chip = (
      <button className="save-chip bad" onClick={save} title={`This browser couldn't keep your latest changes, so they exist only in this tab. Click to ${verb} now.`}>
        Can't save here
      </button>
    );
  } else if (file && !unsaved) {
    chip = (
      <span className="save-chip ok" title={file.handle ? `Every change is in ${file.name}` : `Nothing has changed since ${file.name} was opened or downloaded`}>
        {file.handle ? 'Saved to file' : 'Matches file'}
      </span>
    );
  } else if (file) {
    chip = (
      <button className="save-chip warn" onClick={save} title={`Your changes are kept in this browser. Click or press Ctrl+S to ${file.handle ? `save them to ${file.name}` : 'download a new copy'}.`}>
        Unsaved changes
      </button>
    );
  } else if (unsaved) {
    chip = (
      <button className="save-chip" onClick={save} title={`Saved in this browser as you work. Click or press Ctrl+S to ${verb}.`}>
        In this browser only
      </button>
    );
  } else {
    chip = null;
  }

  return chip ? (
    <div className="save-status" aria-live="polite" title={title}>
      {chip}
    </div>
  ) : null;
}
