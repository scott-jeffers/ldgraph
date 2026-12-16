import { LANGS, useLang, useT, type Lang } from '../i18n';

/** Interface language, each listed under its own name. Sits on the dark ink panels. */
export function LanguagePicker() {
  const t = useT();
  const lang = useLang((l) => l.lang);
  const setLang = useLang((l) => l.setLang);
  return (
    <label className="nav-theme">
      <span>{t('Language')}</span>
      <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
        {LANGS.map((l) => (
          <option key={l.code} value={l.code} lang={l.code === 'zh' ? 'zh-Hans' : l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );
}
