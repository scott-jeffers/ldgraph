import { useState } from 'react';
import { Modal } from './Modal';
import { filterShortcuts, keyCaps } from '../menu/shortcuts';
import { t } from '../i18n';

function Keys({ keys }: { keys: string }) {
  return (
    <span className="keys">
      {keyCaps(keys).map((k, i) => (
        <kbd key={i}>{k}</kbd>
      ))}
    </span>
  );
}

/** Every shortcut on one sheet, grouped by where it works, with a filter. */
export function ShortcutSheet({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const groups = filterShortcuts(q);
  return (
    <Modal
      title={t('Keyboard shortcuts')}
      wide
      onClose={onClose}
      footer={
        <button className="btn primary" onClick={onClose}>
          {t('Close')}
        </button>
      }
    >
      <div className="shortcuts">
        <input
          className="sc-find"
          type="search"
          data-autofocus
          placeholder={t('Find a shortcut, for example paste or zoom')}
          aria-label={t('Find a shortcut')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {groups.length === 0 ? (
          <p className="hint">{t('No shortcut matches “{q}”. Right-click anything to see what it can do.', { q })}</p>
        ) : (
          <div className="sc-groups">
            {groups.map((g) => (
              <section key={g.title} className="sc-group">
                <h3>{t(g.title)}</h3>
                <dl>
                  {g.items.map((s) => (
                    <div className="sc-row" key={s.label + s.keys}>
                      <dt>{t(s.label)}</dt>
                      <dd>
                        <Keys keys={s.keys} />
                        {s.alt && (
                          <>
                            <span className="sc-or">{t('or')}</span>
                            <Keys keys={s.alt} />
                          </>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
