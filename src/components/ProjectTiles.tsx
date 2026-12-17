import { useState } from 'react';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { useViewPrefs } from '../model/viewPrefs';
import { newProject, openLibraryProject, useLibrary } from '../io/library';
import { menuHandler } from '../menu/menu';
import { t, tn, useT } from '../i18n';
import { IconChevron, IconPlus } from './icons';

/** How many projects show as tiles; the rest are on the start screen. */
const SHOWN = 4;
const OPEN_KEY = 'ldgraph.tiles.open';

/**
 * This browser's projects as tiles above the navigator tree: pick a project, then work
 * in its tree. The open one is marked; the rest are one click away.
 */
export function ProjectTiles() {
  useT();
  const show = useViewPrefs((v) => v.projectTiles);
  const entries = useLibrary((l) => l.entries);
  const openId = useStore((s) => s.projectId);
  const viewOnly = useStore((s) => s.viewOnly);
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(OPEN_KEY) !== '0';
    } catch {
      return true;
    }
  });
  if (!show) return null;
  const toggle = () => {
    setOpen(!open);
    try {
      localStorage.setItem(OPEN_KEY, open ? '0' : '1');
    } catch {
      /* private mode */
    }
  };
  const recent = [...entries].sort((a, b) => b.updatedAt - a.updatedAt);
  // The open project always shows, even when it isn't among the most recent.
  const shown = recent.slice(0, SHOWN);
  const mine = recent.find((e) => e.id === openId);
  if (mine && !shown.includes(mine)) shown[SHOWN - 1] = mine;
  const hide = () => useViewPrefs.getState().setView({ projectTiles: false });

  return (
    <section className="nav-tiles" onContextMenu={menuHandler(t('Projects'), () => [{ label: t('Hide project tiles'), run: hide }])}>
      <h2>
        <button className="nav-sec" aria-expanded={open} onClick={toggle} title={open ? t('Collapse {name}', { name: t('Projects') }) : t('Expand {name}', { name: t('Projects') })}>
          <span className={`nav-twist${open ? ' open' : ''}`} aria-hidden>
            <IconChevron />
          </span>
          {t('Projects')}
          {!open && entries.length > 0 && <span className="nav-count">{entries.length}</span>}
        </button>
        <button className="nav-add" onClick={() => void newProject()} title={t('New project')} aria-label={t('New project')}>
          <IconPlus />
        </button>
      </h2>
      {open && (
        <>
          <ul className="tiles">
            {viewOnly && (
              <li>
                <span className="tile on shared" aria-current="true">
                  <b>{t('Shared with you')}</b>
                  <small>{t('View only')}</small>
                </span>
              </li>
            )}
            {shown.map((e) => {
              const on = !viewOnly && e.id === openId;
              const counts = [tn(e.tables, '{n} table', '{n} tables'), e.graphs ? tn(e.graphs, '{n} graph', '{n} graphs') : ''].filter(Boolean).join(t(', '));
              return (
                <li key={e.id}>
                  <button className={`tile${on ? ' on' : ''}`} aria-current={on || undefined} onClick={() => !on && void openLibraryProject(e.id)} title={e.title}>
                    <b>{e.title}</b>
                    <small>{counts}</small>
                  </button>
                </li>
              );
            })}
          </ul>
          {entries.length > shown.length && (
            <button className="tiles-all" onClick={() => useUI.getState().setHome(true)}>
              {t('All {n} projects', { n: entries.length })}
            </button>
          )}
        </>
      )}
    </section>
  );
}
