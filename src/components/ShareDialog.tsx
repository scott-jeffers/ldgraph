import { Fragment, useEffect, useRef, useState } from 'react';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { LINK_TIERS, linkTier, shareUrl, type LinkTier } from '../io/shareLink';
import { sendProjectFile } from '../io/projectFile';
import { t, useT } from '../i18n';
import { Modal } from './Modal';

/**
 * Share: a link that holds the whole project, so the person who opens it sees every
 * table, result, graph and layout, view only. The meter shows how far a link that
 * long can travel; a project too big for a link goes as a file instead.
 */

// The meter runs on a log scale from 100 characters to a little past the longest link a
// browser opens, so small and big projects both read clearly and an oversized link shows.
const LO = Math.log10(100);
const HI = Math.log10(LINK_TIERS[LINK_TIERS.length - 1].max * 2);
const at = (n: number) => Math.max(0, Math.min(1, (Math.log10(Math.max(n, 100)) - LO) / (HI - LO)));

function tierNote(tier: LinkTier): string {
  switch (tier) {
    case 'anywhere':
      return t('Short enough for anywhere, even a text message.');
    case 'email':
      return t('Fine in email and most chat apps. A text message may cut it short.');
    case 'long':
      return t('Long. Email works, and so does pasting it into a browser, but chat apps may cut it short. Sending the file is safer.');
    default:
      return t('Too big for a link. Send the project file instead: whoever gets it opens it with File, Open.');
  }
}

export function ShareDialog() {
  useT();
  const close = () => useUI.getState().setShareOpen(false);
  const project = useStore((s) => s.project);
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  // Packing a big project takes a moment, so it starts after the dialog has painted.
  useEffect(() => {
    const id = setTimeout(() => setUrl(shareUrl(project)), 0);
    return () => clearTimeout(id);
  }, [project]);

  const len = url?.length ?? 0;
  const tier = url ? linkTier(len) : null;
  const tooLong = tier === 'too-long';
  const canShareLink = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const title = project.info.title || t('Untitled project');

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // No clipboard permission: select the link so Ctrl+C copies it.
      field.current?.select();
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const shareLink = () => {
    if (url) navigator.share({ title, url }).catch(() => undefined);
  };
  const sendFile = () =>
    void sendProjectFile().then((r) => {
      if (r === 'downloaded') useUI.getState().toast(t('Downloaded the project file. Attach it to an email or message.'));
      if (r !== 'cancelled') close();
    });

  /** Each place a link goes, with the longest link it takes. */
  const places = [
    { max: LINK_TIERS[0].max, tick: '2,000', name: t('Text message'), short: t('text message') },
    { max: LINK_TIERS[1].max, tick: '30,000', name: t('Email and chat apps'), short: t('email and chat') },
    { max: LINK_TIERS[2].max, tick: '2 MB', name: t('Pasted into a browser'), short: t('browser') },
  ];
  const fmt = (n: number) => n.toLocaleString();

  return (
    <Modal
      title={t('Share this project')}
      onClose={close}
      footer={
        <>
          <button className={`btn${tooLong ? ' primary' : ' ghost'} share-file`} onClick={sendFile}>
            {t('Send the file instead')}
          </button>
          {canShareLink && !tooLong && (
            <button className="btn" disabled={!url} onClick={shareLink}>
              {t('Share…')}
            </button>
          )}
          {!tooLong && (
            <button className="btn primary" disabled={!url} onClick={() => void copy()} data-autofocus data-learn="copy-link" data-copied={copied || undefined}>
              {copied ? t('Copied') : t('Copy link')}
            </button>
          )}
        </>
      }
    >
      <div className="share">
        <p className="share-lede">
          {t('Anyone who opens the link sees every table, result, graph and layout, view only, and can save their own copy.')}{' '}
          <span className="muted">{t("The project travels inside the link itself, so it isn't uploaded anywhere.")}</span>
        </p>
        <input
          ref={field}
          className="share-url"
          readOnly
          value={url ? (tooLong ? '' : url) : t('Packing the project…')}
          aria-label={t('Share link')}
          onFocus={(e) => e.currentTarget.select()}
          hidden={tooLong}
        />
        <div className={`share-meter${tier ? ` t-${tier}` : ''}`} aria-hidden={!url}>
          <div className="share-meter-head">
            <span>{t('Link size')}</span>
            <strong>{url ? t('{n} characters', { n: fmt(len) }) : '…'}</strong>
          </div>
          <div className="share-gauge">
            <span className="share-track" />
            {url && <span className="share-fill" style={{ width: `${at(len) * 100}%` }} />}
            {url && (
              <span className="share-you" style={{ left: `${Math.min(0.92, Math.max(0.06, at(len))) * 100}%` }}>
                {t('Your link')}
              </span>
            )}
            {places.map((p) => (
              <span key={p.max} className="share-tick" style={{ left: `${at(p.max) * 100}%` }}>
                <span>
                  <b>{p.tick}</b>
                  {p.short}
                </span>
              </span>
            ))}
          </div>
          {url && (
            <dl className="share-fits">
              {places.map((p) => {
                const fits = len <= p.max;
                const used = Math.max(1, Math.round((len / p.max) * 100));
                return (
                  <Fragment key={p.max}>
                    <dt>
                      {p.name} <span className="muted">({p.tick})</span>
                    </dt>
                    <dd className={fits ? 'yes' : 'no'}>
                      {fits ? t('Fits, {pct}% used', { pct: used }) : t('Too long by {n}', { n: fmt(len - p.max) })}
                    </dd>
                  </Fragment>
                );
              })}
            </dl>
          )}
          {tier && <p className="share-note" role="status">{tierNote(tier)}</p>}
        </div>
      </div>
    </Modal>
  );
}
