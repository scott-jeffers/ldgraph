import { useRef } from 'react';
import { useStore } from '../../model/store';
import { useUI } from '../../model/ui';
import { useMenu } from '../../menu/menu';
import { SEP, tidy } from '../../menu/model';
import { openAndReport } from '../../io/projectFile';
import { OPEN_ACCEPT } from '../../io/openFile';
import { app } from '../../menu/sheets';
import { openHelp } from '../../help/state';
import { install, isInstalled, updateNow } from '../../pwa';
import type { PictureFormat } from '../../graph/exportGraph';
import { t, useT } from '../../i18n';
import { Brand } from '../Brand';
import { SaveStatus } from '../SaveStatus';
import { fileMenuItems, goHome, pictureMenuItems, reportMenuItems, savePzfx } from '../commandMenus';
import { IconMore, IconShare, IconUndo } from '../icons';

interface Props {
  onNewTable: () => void;
  onNewGraph: () => void;
  onExamples: () => void;
  onInstallHelp: () => void;
  onExportGraph: (kind: PictureFormat) => void;
  canExport: boolean;
}

/**
 * The phone's app bar: logo (back to the start screen), the project's name and save status,
 * Undo, and one More button that holds the toolbar's commands. It is the same height on
 * every screen, so nothing below it moves when you switch sheets.
 */
export function PhoneBar({ onNewTable, onNewGraph, onExamples, onInstallHelp, onExportGraph, canExport }: Props) {
  useT();
  const title = useStore((s) => s.project.info.title);
  const canUndo = useStore((s) => s.past.length > 0);
  const hasTables = useStore((s) => s.project.tables.length > 0);
  const updateReady = useUI((u) => u.updateReady);
  const fileRef = useRef<HTMLInputElement>(null);

  const more = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    useMenu.getState().show(
      r.right,
      r.bottom + 4,
      tidy([
        updateReady && { label: t('Update to the new version'), primary: true, run: () => void updateNow() },
        updateReady && SEP,
        { kind: 'sub', label: t('File'), items: fileMenuItems({ openFallback: () => fileRef.current?.click(), onExamples }) },
        SEP,
        { label: t('New table'), run: onNewTable },
        { label: t('New graph'), disabled: !hasTables && t('This project has no data tables yet'), run: onNewGraph },
        { label: t('Redo'), disabled: !useStore.getState().future.length && t('Nothing to redo'), run: () => useStore.getState().redo() },
        SEP,
        { kind: 'sub', label: t('Export picture'), items: pictureMenuItems(canExport, onExportGraph) },
        { kind: 'sub', label: t('Project report'), items: reportMenuItems() },
        { label: t('Save tables as .pzfx'), disabled: !hasTables && t('This project has no tables yet'), run: savePzfx },
        SEP,
        { label: t('Go to a sheet…'), run: () => app.goTo() },
        { label: t('Help'), run: () => openHelp() },
        !isInstalled() && { label: t('Install app'), run: async () => (await install()) === 'help' && onInstallHelp() },
      ]),
      t('More'),
      el,
    );
  };

  return (
    <header className="phone-bar">
      <Brand onLogo={goHome} status={<SaveStatus />} name={title || t('Untitled project')} />
      <button className="phone-ib" onClick={() => useStore.getState().undo()} disabled={!canUndo} aria-label={t('Undo')} title={t('Undo')}>
        <IconUndo width={20} height={20} />
      </button>
      <button className="phone-ib" onClick={() => useUI.getState().setShareOpen(true)} aria-label={t('Share')} title={t('Share')}>
        <IconShare width={20} height={20} />
      </button>
      <button className={`phone-ib${updateReady ? ' dot' : ''}`} aria-haspopup="menu" aria-label={t('More')} title={t('More')} onClick={(e) => more(e.currentTarget)}>
        <IconMore width={20} height={20} />
      </button>
      <input
        ref={fileRef}
        type="file"
        className="open-input"
        accept={OPEN_ACCEPT}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void openAndReport(f);
          e.target.value = '';
        }}
      />
    </header>
  );
}
