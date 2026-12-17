import { type PictureFormat } from '../graph/exportGraph';
import { useLayoutEffect, useRef, useState } from 'react';
import { useStore } from '../model/store';
import { APP_NAME } from '../brand';
import { canSaveInPlace, openAndReport, openWithPicker, saveProject } from '../io/projectFile';
import { OPEN_ACCEPT } from '../io/openFile';
import { SEP, tidy, type MenuSource } from '../menu/model';
import { fileMenuItems, goHome, pictureMenuItems, reportMenuItems, savePzfx } from './commandMenus';
import { SaveStatus } from './SaveStatus';
import { Brand } from './Brand';
import { useUI } from '../model/ui';
import { useMenu } from '../menu/menu';
import { canDeleteSheet, deleteSheet } from '../menu/sheets';
import { install, isInstalled, updateNow } from '../pwa';
import { t, useT } from '../i18n';
import { IconPower, IconHome, IconInstall, IconShare, IconMore, IconRefresh, IconAnalyze, IconExport, IconGraph, IconNew, IconOpen, IconRedo, IconSave, IconTable, IconTrash, IconUndo } from './icons';

interface Props {
  onNewTable: () => void;
  onAnalyze: () => void;
  onNewGraph: () => void;
  onExportGraph: (kind: PictureFormat) => void;
  canExport: boolean;
  onInstallHelp: () => void;
  onExamples: () => void;
}

/** Room the More button takes, in pixels. */
const MORE_W = 84;

export function Toolbar({ onNewTable, onAnalyze, onNewGraph, onExportGraph, canExport, onInstallHelp, onExamples }: Props) {
  const s = useStore();
  useT();
  const { canInstall, updateReady } = useUI();
  const installed = isInstalled();
  const fileRef = useRef<HTMLInputElement>(null);
  const cur = s.current;
  const canDelete = canDeleteSheet(cur);
  const tableId =
    cur.kind === 'table'
      ? cur.id
      : cur.kind === 'analysis'
        ? s.project.analyses.find((a) => a.id === cur.id)?.tableId
        : cur.kind === 'graph'
          ? s.project.graphs.find((g) => g.id === cur.id)?.tableId
          : undefined;

  // Groups at the end fold into a More menu when the window is too narrow to show them all,
  // so nothing is ever cut off or needs sideways scrolling. Widths are measured while shown.
  const barRef = useRef<HTMLElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<HTMLDivElement>(null);
  const powerRef = useRef<HTMLButtonElement>(null);
  const widths = useRef({ export: 0, app: 0, power: 0 });
  const [folded, setFolded] = useState(0);
  const hasApp = updateReady || !installed || canInstall;
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const fit = () => {
      if (exportRef.current && !exportRef.current.hidden) widths.current.export = exportRef.current.offsetWidth;
      if (appRef.current && !appRef.current.hidden) widths.current.app = appRef.current.offsetWidth;
      if (powerRef.current && !powerRef.current.hidden) widths.current.power = powerRef.current.offsetWidth + 2;
      const shown = bar.scrollWidth - (folded >= 2 ? 0 : widths.current.export + widths.current.power) - (folded >= 1 || !hasApp ? 0 : widths.current.app);
      const base = folded > 0 ? shown - MORE_W : shown;
      const room = bar.clientWidth;
      // The Sample size button folds into More with Export, the first to go when the window is narrow.
      const keep = widths.current.export + widths.current.power;
      const next = base + keep + (hasApp ? widths.current.app : 0) <= room ? 0 : hasApp && base + keep + MORE_W <= room ? 1 : 2;
      if (next !== folded) setFolded(next);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(bar);
    return () => ro.disconnect();
  }, [folded, hasApp]);

  const openMenu = (el: HTMLElement, items: MenuSource, label: string) => {
    const r = el.getBoundingClientRect();
    useMenu.getState().show(r.left, r.bottom + 4, tidy(items), label, el);
  };
  const installApp = async () => {
    if ((await install()) === 'help') onInstallHelp();
  };
  const pictureItems = () => pictureMenuItems(canExport, onExportGraph);
  const reportItems = reportMenuItems;

  return (
    <header className="toolbar" ref={barRef}>
      <Brand onLogo={goHome} status={<SaveStatus />} />

      <div className="tb-group" aria-label={t('File')}>
        <div className="tb-buttons">
          <button className="tb home-btn" onClick={goHome} title={t('Start screen: recent projects, new projects and examples. Your project stays open.')}>
            <IconHome /> {t('Home')}
          </button>
          <button
            className="tb"
            aria-haspopup="menu"
            title={t('New, open, import, save and back up projects')}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              useMenu.getState().show(
                r.left,
                r.bottom + 4,
                tidy(fileMenuItems({ openFallback: () => fileRef.current?.click(), onExamples })),
                t('File'),
                e.currentTarget,
              );
            }}
          >
            <IconNew /> {t('File')}
          </button>
          <button className="tb" onClick={() => void openWithPicker(() => fileRef.current?.click())} title={t('Open an {app} project, CSV or Excel file as its own project (Ctrl+O)', { app: APP_NAME })}>
            <IconOpen /> {t('Open')}
          </button>
          <button
            className="tb"
            onClick={() => void saveProject()}
            title={
              canSaveInPlace
                ? s.file?.handle
                  ? t('Save to {file} (Ctrl+S). Save as a new file: Ctrl+Shift+S', { file: s.file.name })
                  : t('Save the project to a file on your computer (Ctrl+S)')
                : t('Download a copy of the project to your computer (Ctrl+S)')
            }
          >
            <IconSave /> {canSaveInPlace ? t('Save') : t('Download')}
          </button>
          <button className="tb share-btn" data-learn="share" onClick={() => useUI.getState().setShareOpen(true)} aria-label={t('Share')} title={t('Make a link that holds the whole project, for anyone to view')}>
            <IconShare /> <span className="tb-text">{t('Share')}</span>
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
        </div>
        <span className="tb-label">{t('File')}</span>
      </div>

      <div className="tb-group" aria-label={t('Edit')}>
        <div className="tb-buttons">
          <button className="tb icon-only" onClick={s.undo} disabled={!s.past.length} title={t('Undo (Ctrl+Z)')} aria-label={t('Undo')}>
            <IconUndo />
          </button>
          <button className="tb icon-only" onClick={s.redo} disabled={!s.future.length} title={t('Redo (Ctrl+Shift+Z)')} aria-label={t('Redo')}>
            <IconRedo />
          </button>
          <button
            className="tb icon-only"
            disabled={!canDelete}
            title={t('Delete this sheet')}
            aria-label={t('Delete this sheet')}
            onClick={() => deleteSheet(cur)}
          >
            <IconTrash />
          </button>
        </div>
        <span className="tb-label">{t('Edit')}</span>
      </div>

      <div className="tb-group" aria-label={t('Sheet')}>
        <div className="tb-buttons">
          <button className="tb" onClick={onNewTable}>
            <IconTable /> {t('New table')}
          </button>
          <button className="tb" disabled={!s.project.tables.length} onClick={onNewGraph}>
            <IconGraph /> {t('New graph')}
          </button>
        </div>
        <span className="tb-label">{t('Sheet')}</span>
      </div>

      <div className="tb-group" aria-label={t('Analysis')}>
        <div className="tb-buttons">
          <button className="tb analyze" disabled={!tableId} onClick={onAnalyze} title={t('Analyze the data in this table')}>
            <IconAnalyze /> {t('Analyze')}
          </button>
          <button className="tb" ref={powerRef} hidden={folded >= 2} onClick={() => useUI.getState().setPowerOpen(true)} title={t('Sample size and power for planning an experiment')} data-power="">
            <IconPower /> {t('Sample size')}
          </button>
        </div>
        <span className="tb-label">{t('Analysis')}</span>
      </div>

      <div className="tb-group" aria-label={t('Export')} ref={exportRef} hidden={folded >= 2}>
        <div className="tb-buttons">
          <button
            className="tb"
            disabled={!canExport && !s.project.graphs.length}
            aria-haspopup="menu"
            title={t('Save this graph or layout, or every graph at once, as PDF, SVG, PNG or TIFF')}
            onClick={(e) => openMenu(e.currentTarget, pictureItems(), t('Export picture'))}
          >
            <IconExport /> {t('Picture')}
          </button>
          <button className="tb" disabled={!s.project.tables.length} onClick={savePzfx} title={t('Save the data tables as a .pzfx file')}>
            <IconExport /> .pzfx
          </button>
          <button
            className="tb"
            disabled={!s.project.tables.length}
            aria-haspopup="menu"
            title={t('Print every table, graph and result in one document, or build your own report')}
            onClick={(e) => openMenu(e.currentTarget, reportItems(), t('Project report'))}
          >
            <IconExport /> {t('Print all')}
          </button>
        </div>
        <span className="tb-label">{t('Export')}</span>
      </div>

      {hasApp && (
        <div className="tb-group tb-app" aria-label={t('App')} ref={appRef} hidden={folded >= 1}>
          <div className="tb-buttons">
            {updateReady && (
              <button className="tb update" onClick={() => void updateNow()} title={t('A new version is ready. Your project and undo history are kept.')}>
                <IconRefresh /> {t('Update')}
              </button>
            )}
            {!installed && (
              <button className="tb" onClick={() => void installApp()} title={t('Install {app} as an app on this computer', { app: APP_NAME })}>
                <IconInstall /> {t('Install app')}
              </button>
            )}
          </div>
          <span className="tb-label">{t('App')}</span>
        </div>
      )}

      {folded > 0 && (
        <div className="tb-group" aria-label={t('More')}>
          <div className="tb-buttons">
            <button
              className={`tb${updateReady ? ' update' : ''}`}
              aria-haspopup="menu"
              title={t("Export and app commands that don't fit in this window")}
              onClick={(e) =>
                openMenu(
                  e.currentTarget,
                  [
                    folded >= 2 && { label: t('Sample size and power…'), run: () => useUI.getState().setPowerOpen(true) },
                    folded >= 2 && SEP,
                    folded >= 2 && { kind: 'sub', label: t('Picture'), items: pictureItems() },
                    folded >= 2 && { label: t('Save tables as .pzfx'), disabled: !s.project.tables.length && t('This project has no tables yet'), run: savePzfx },
                    folded >= 2 && { kind: 'sub', label: t('Print all'), items: reportItems() },
                    SEP,
                    updateReady && { label: t('Update to the new version'), primary: true, run: () => void updateNow() },
                    !installed && { label: t('Install app'), run: () => void installApp() },
                  ],
                  t('More'),
                )
              }
            >
              <IconMore /> {t('More')}
            </button>
          </div>
          <span className="tb-label">{updateReady ? t('Update ready') : folded >= 2 ? t('Export, app') : t('App')}</span>
        </div>
      )}
    </header>
  );
}
