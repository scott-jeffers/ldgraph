import { hasUnsavedWork, useStore } from '../model/store';
import { canSaveInPlace, saveProject } from '../io/projectFile';
import { t } from '../i18n';

/**
 * Where the project's work is kept, under the app name at the top left.
 * Green: saved to its file. Amber: changes not in the file yet. Blue: kept only
 * in this browser. Red: this browser couldn't save, so download a copy now.
 */
export function SaveStatus() {
  const { project, file, fileSaved, saveState, viewOnly } = useStore();
  const title = project.info.title || t('Untitled project');
  const unsaved = hasUnsavedWork({ project, file, fileSaved });
  const save = () => void saveProject();

  let chip: React.ReactNode;
  if (viewOnly) {
    chip = (
      <span className="save-chip shared" title={t('Opened from a share link. Save a copy to keep and edit it.')}>
        {t('View only')}
      </span>
    );
  } else if (saveState === 'failed') {
    chip = (
      <button className="save-chip bad" onClick={save} title={canSaveInPlace ? t("This browser couldn't keep your latest changes, so they exist only in this tab. Click to save them to a file now.") : t("This browser couldn't keep your latest changes, so they exist only in this tab. Click to download a copy now.")}>
        {t("Can't save here")}
      </button>
    );
  } else if (file && !unsaved) {
    chip = (
      <span className="save-chip ok" title={file.handle ? t('Every change is in {name}', { name: file.name }) : t('Nothing has changed since {name} was opened or downloaded', { name: file.name })}>
        {file.handle ? t('Saved to file') : t('Matches file')}
      </span>
    );
  } else if (file) {
    chip = (
      <button className="save-chip warn" onClick={save} title={file.handle ? t('Your changes are kept in this browser. Click or press Ctrl+S to save them to {name}.', { name: file.name }) : t('Your changes are kept in this browser. Click or press Ctrl+S to download a new copy.')}>
        {t('Unsaved changes')}
      </button>
    );
  } else if (unsaved) {
    chip = (
      <button className="save-chip" onClick={save} title={canSaveInPlace ? t('Saved in this browser as you work. Click or press Ctrl+S to save it to a file.') : t('Saved in this browser as you work. Click or press Ctrl+S to download a copy.')}>
        {t('In this browser only')}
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
