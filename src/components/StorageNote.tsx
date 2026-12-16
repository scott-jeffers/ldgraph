import { useEffect, useState } from 'react';
import { useLibrary, backUpAllProjects } from '../io/library';
import { useUI } from '../model/ui';
import { openAndReport } from '../io/projectFile';
import './StorageNote.css';
import { t, tn, useT } from '../i18n';

const DAY = 86_400_000;
/** After this long without a backup, the note turns amber. Never a popup. */
const REMIND_AFTER_DAYS = 14;

function ago(time: number, now: number): string {
  const d = Math.floor((now - time) / DAY);
  return d <= 0 ? t('Last backup today.') : d === 1 ? t('Last backup yesterday.') : t('Last backup {n} days ago.', { n: d });
}

function mb(bytes: number): string {
  return bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} kB` : bytes < 1e9 ? `${Math.round(bytes / 1e6)} MB` : `${(bytes / 1e9).toFixed(1)} GB`;
}

/**
 * The start screen's storage corner: how much room the browser gives, when every project
 * was last backed up, and Back up / Restore. A quiet amber note after two weeks without a backup.
 */
export function StorageNote() {
  const { entries, lastBackup } = useLibrary();
  const toast = useUI((u) => u.toast);
  useT();
  const [est, setEst] = useState<{ used: number; quota: number; persisted: boolean } | null>(null);
  // Read once per visit to the start screen; the note doesn't need to tick.
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    void (async () => {
      const s = navigator.storage;
      if (!s?.estimate) return;
      const [e, persisted] = await Promise.all([s.estimate(), s.persisted?.() ?? Promise.resolve(false)]);
      if (live && e.quota) setEst({ used: e.usage ?? 0, quota: e.quota, persisted });
    })();
    return () => {
      live = false;
    };
  }, [entries.length]);

  const stale = entries.length > 0 && (!lastBackup || now - lastBackup > REMIND_AFTER_DAYS * DAY);
  const restore = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.zip';
    input.onchange = () => {
      const f = input.files?.[0];
      if (f) void openAndReport(f);
    };
    input.click();
  };

  return (
    <div className="storage-note">
      <p>{t('Projects stay in this browser and are saved as you work. Nothing is uploaded.')}</p>
      {est && (
        <div className="sn-meter" title={est.persisted ? t('The browser keeps these projects even when it clears space') : t('The browser may clear this storage if the computer runs short of space')}>
          <span>
            {t('{used} used of about {quota}', { used: mb(est.used), quota: mb(est.quota) })}
          </span>
          <i aria-hidden>
            <b style={{ width: `${Math.max(2, Math.min(100, (est.used / est.quota) * 100))}%` }} />
          </i>
        </div>
      )}
      {entries.length > 0 && (
        <p className={stale ? 'sn-backup stale' : 'sn-backup'}>
          {lastBackup ? ago(lastBackup, now) : t('Not backed up yet.')}{' '}
          <button className="linkish" onClick={() => void backUpAllProjects().then((n) => toast(tn(n, 'Downloaded {n} project in one zip file.', 'Downloaded {n} projects in one zip file.')))}>
            {t('Back up all projects')}
          </button>
        </p>
      )}
      <p>
        <button className="linkish" onClick={restore} title={t('Choose a backup .zip to add its projects to this browser. Nothing here is replaced.')}>
          {t('Restore from a backup')}
        </button>
      </p>
    </div>
  );
}
