import { useStore } from '../model/store';
import { APP_NAME } from '../brand';
import { menuHandler } from '../menu/menu';
import { useUI } from '../model/ui';
import { t } from '../i18n';

export function InfoView() {
  const { project, setInfo } = useStore();
  const i = project.info;
  const toast = useUI((u) => u.toast);
  const onMenu = menuHandler(t('Project info'), () => [
    {
      label: t('Copy project info as text'),
      primary: true,
      run: () => {
        const text = [`Project: ${i.title}`, i.experimenter && `Experimenter: ${i.experimenter}`, i.notes && `\n${i.notes}`].filter(Boolean).join('\n');
        navigator.clipboard
          ?.writeText(text)
          .then(() => toast(t('Copied the project info.')))
          .catch(() => toast(t("The browser didn't allow copying.")));
      },
    },
  ]);
  return (
    <div className="info-sheet" onContextMenu={onMenu}>
      <label>
        <span>{t('Project title')}</span>
        <input value={i.title} onChange={(e) => setInfo({ title: e.target.value })} />
      </label>
      <label>
        <span>{t('Experimenter')}</span>
        <input value={i.experimenter} onChange={(e) => setInfo({ experimenter: e.target.value })} placeholder={t('Who ran the experiment')} />
      </label>
      <label className="grow">
        <span>{t('Notes')}</span>
        <textarea
          value={i.notes}
          onChange={(e) => setInfo({ notes: e.target.value })}
          placeholder={t("Protocol, reagent lot numbers, instrument settings, anything you'll want when writing the methods section.")}
        />
      </label>
      <p className="muted">
        {t('{app} keeps this project in your browser and saves a copy to your computer when you click Save. Nothing is uploaded.', { app: APP_NAME })}
      </p>
    </div>
  );
}
