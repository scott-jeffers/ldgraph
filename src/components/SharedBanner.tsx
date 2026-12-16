import { useStore } from '../model/store';
import { closeProject, saveSharedCopy } from '../io/library';
import { useUI } from '../model/ui';
import { t, useT } from '../i18n';

/** Above a project opened from a share link: it is view only until saved as a copy. */
export function SharedBanner() {
  useT();
  const viewOnly = useStore((s) => s.viewOnly);
  if (!viewOnly) return null;
  return (
    <div className="shared-banner" role="region" aria-label={t('Shared project')}>
      <p>
        <strong>{t('Shared with you, view only.')}</strong> <span>{t("It isn't kept in this browser until you save a copy.")}</span>
      </p>
      <div className="shared-banner-actions">
        <button
          className="btn primary small"
          onClick={() =>
            void saveSharedCopy().then(() => useUI.getState().toast(t('Saved a copy in this browser. It is yours to edit.')))
          }
        >
          {t('Save a copy')}
        </button>
        <button className="btn ghost small" onClick={() => void closeProject()}>
          {t('Close')}
        </button>
      </div>
    </div>
  );
}
