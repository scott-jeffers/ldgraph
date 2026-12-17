import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { LINK_TIERS, encodeProject, linkTier, type LinkTier } from '../io/shareLink';
import { lockFragment, splitFragment } from '../io/shareMore';
import { APP_DOMAIN, APP_PATH } from '../brand';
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

/** The address a link opens: this copy of the app, or the public one when run from a file. */
const linkBase = () =>
  typeof location !== 'undefined' && location.origin.startsWith('http') ? location.origin + location.pathname : `https://${APP_DOMAIN}/${APP_PATH}`;

/** More pieces than this is no longer a sensible way to send a project. */
const MAX_PARTS = 40;

export function ShareDialog() {
  useT();
  const close = () => useUI.getState().setShareOpen(false);
  const project = useStore((s) => s.project);
  const [plain, setPlain] = useState<string | null>(null);
  const [locking, setLocking] = useState(false);
  const [pass, setPass] = useState('');
  /** The last sealed link and the passphrase it was sealed with. It stays on screen while a new
   * passphrase is being sealed, so the dialog doesn't blank and jump on every keystroke. */
  const [locked, setLocked] = useState<{ pass: string; hash: string } | null>(null);
  /** Split into links that each fit this place (a LINK_TIERS max), or 0 for one link. */
  const [splitAt, setSplitAt] = useState(0);
  const [copied, setCopied] = useState<number | 'all' | null>(null);
  const field = useRef<HTMLInputElement>(null);

  // Packing a big project takes a moment, so it starts after the dialog has painted.
  useEffect(() => {
    const id = setTimeout(() => setPlain(encodeProject(project)), 0);
    return () => clearTimeout(id);
  }, [project]);
  // Sealing takes about half a second on purpose (it slows guessing), so it waits for typing to pause.
  useEffect(() => {
    if (!locking || !pass || !plain) {
      setLocked(null);
      return;
    }
    let live = true;
    const id = setTimeout(() => void lockFragment(plain, pass).then((h) => live && setLocked({ pass, hash: h })), 400);
    return () => {
      live = false;
      clearTimeout(id);
    };
  }, [locking, pass, plain]);

  const base = linkBase();
  const hash = locking ? (pass ? (locked?.hash ?? null) : null) : plain;
  /** A new passphrase is still being sealed: what shows is the link for the previous one. */
  const sealing = locking && !!pass && !!plain && locked?.pass !== pass;
  const ready = !!hash && !sealing;
  const url = hash ? base + hash : null;
  const len = url?.length ?? 0;
  const tier = url ? linkTier(len) : null;
  const tooLong = tier === 'too-long';
  // A link too long for a browser can still go as pieces that fit in email.
  const split = splitAt || (tooLong ? LINK_TIERS[1].max : 0);
  const parts = useMemo(() => (url && hash && split && len > split ? splitFragment(hash, base, split) : null), [url, hash, split, len, base]);
  const tooMany = !!parts && parts.length > MAX_PARTS;
  const fileOnly = tooMany || (tooLong && !parts);
  const canShareLink = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const title = project.info.title || t('Untitled project');
  // Splitting walks the whole link, so the counts are worked out once per link, not on every render.
  const counts = useMemo(
    () => (hash ? LINK_TIERS.slice(0, 2).map((x) => (len > x.max ? splitFragment(hash, base, x.max).length : 1)) : [0, 0]),
    [hash, base, len],
  );
  const count = (max: number) => counts[max === LINK_TIERS[0].max ? 0 : 1];

  const copyText = async (text: string, which: number | 'all') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // No clipboard permission: select the link so Ctrl+C copies it.
      if (which === 0) field.current?.select();
      return;
    }
    setCopied(which);
    setTimeout(() => setCopied(null), 2000);
  };
  const copy = () => {
    if (!ready) return;
    if (parts) void copyText(parts.join('\n\n'), 'all');
    else if (url) void copyText(url, 0);
  };
  const shareLink = () => {
    if (ready && url && !parts) navigator.share({ title, url }).catch(() => undefined);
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
          <button className={`btn${fileOnly ? ' primary' : ' ghost'} share-file`} onClick={sendFile}>
            {t('Send the file instead')}
          </button>
          {canShareLink && !fileOnly && !parts && (
            <button className="btn" disabled={!ready} onClick={shareLink}>
              {t('Share…')}
            </button>
          )}
          {!fileOnly && (
            <button className="btn primary" disabled={!ready} onClick={copy} data-autofocus data-learn="copy-link" data-copied={copied !== null || undefined}>
              {sealing ? t('Locking…') : copied !== null ? t('Copied') : parts ? t('Copy all {n} links', { n: parts.length }) : t('Copy link')}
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
        <div className="share-opts">
          <label className="share-lock">
            <input type="checkbox" checked={locking} onChange={(e) => setLocking(e.target.checked)} />
            <span>{t('Lock with a passphrase')}</span>
          </label>
          {locking && (
            <input
              className="share-pass"
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder={t('Passphrase to tell them separately')}
              aria-label={t('Passphrase')}
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              autoFocus
            />
          )}
        </div>
        {locking && <p className="share-lock-note muted">{t('Only someone who types the passphrase can open the link. Send it another way, for example by phone. Nobody can recover a lost passphrase.')}</p>}
        {!parts && (
          <input
            ref={field}
            className={`share-url${sealing ? ' sealing' : ''}`}
            readOnly
            value={url ? (fileOnly ? '' : url) : locking && !pass ? t('Type a passphrase to make the link') : sealing ? t('Locking the link…') : t('Packing the project…')}
            aria-label={t('Share link')}
            onFocus={(e) => e.currentTarget.select()}
            hidden={fileOnly}
          />
        )}
        {url && tier !== 'anywhere' && (
          <fieldset className="share-split">
            <legend>{t('Split into several links')}</legend>
            {!tooLong && (
              <label>
                <input type="radio" name="split" checked={!splitAt} onChange={() => setSplitAt(0)} />
                {t('One link')}
              </label>
            )}
            {len > LINK_TIERS[1].max && (
              <label>
                <input type="radio" name="split" checked={split === LINK_TIERS[1].max} onChange={() => setSplitAt(LINK_TIERS[1].max)} />
                {t('Links that fit email and chat ({n})', { n: count(LINK_TIERS[1].max) })}
              </label>
            )}
            <label>
              <input type="radio" name="split" checked={split === LINK_TIERS[0].max} onChange={() => setSplitAt(LINK_TIERS[0].max)} />
              {t('Links that fit a text message ({n})', { n: count(LINK_TIERS[0].max) })}
            </label>
            <p className="muted">{t('Send every link. Whoever opens them all, in any order, gets the whole project. Nothing goes through a server.')}</p>
          </fieldset>
        )}
        {parts && !tooMany && (
          <ol className={`share-parts${sealing ? ' sealing' : ''}`} aria-label={t('Links to send')}>
            {parts.map((p, k) => (
              <li key={k}>
                <span className="share-part-n">{t('Link {i} of {n}', { i: k + 1, n: parts.length })}</span>
                <input readOnly value={p} aria-label={t('Link {i} of {n}', { i: k + 1, n: parts.length })} onFocus={(e) => e.currentTarget.select()} />
                <button className="btn ghost" disabled={sealing} onClick={() => void copyText(p, k + 1)}>
                  {copied === k + 1 ? t('Copied') : t('Copy')}
                </button>
              </li>
            ))}
          </ol>
        )}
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
          {tier && <p className="share-note" role="status">{tooMany ? t('Too big even for split links. Send the project file instead: whoever gets it opens it with File, Open.') : parts ? t('Split into {n} links. Each one fits where you send it.', { n: parts.length }) : tierNote(tier)}</p>}
        </div>
      </div>
    </Modal>
  );
}
