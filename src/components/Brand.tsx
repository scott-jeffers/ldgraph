import type { ReactNode } from 'react';
import { APP_NAME } from '../brand';
import { t } from "../i18n";

/**
 * The logo, name and status chip at the top left. The start screen and the app draw the same
 * one, so nothing in the corner moves when you go between them.
 */
export function Brand({ onLogo, status, name }: { onLogo?: () => void; status: ReactNode; name?: string }) {
  const logo = (
    <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
      <rect x="1" y="1" width="20" height="20" rx="5" fill="#1E1C3B" />
      <path d="M5.5 15.5V6.5M5.5 15.5h11" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="9" cy="12" r="1.5" fill="#D23F74" />
      <circle cx="12.5" cy="9.5" r="1.5" fill="#fff" />
      <circle cx="15.5" cy="7" r="1.5" fill="#D23F74" />
    </svg>
  );
  return (
    <div className="brand" title={APP_NAME}>
      {onLogo ? (
        <button className="brand-logo" onClick={onLogo} title={t("Start screen")} aria-label={t("Start screen")}>
          {logo}
        </button>
      ) : (
        <span className="brand-logo">{logo}</span>
      )}
      <div className="brand-text">
        <span className="brand-name">{name ?? APP_NAME}</span>
        {status}
      </div>
    </div>
  );
}
