import { useState } from 'react';
import { useUI } from '../model/ui';
import { openLockedShare, openShareHash } from '../io/library';
import { forgetParts, fragmentsIn } from '../io/shareMore';
import { t, useT } from '../i18n';
import { Modal } from './Modal';

/**
 * What a share link needs before it opens: the passphrase of a locked link, or the
 * other pieces of a project split across several links.
 */
export function LinkAskDialog() {
  useT();
  const ask = useUI((s) => s.linkAsk);
  if (!ask) return null;
  return ask.kind === 'lock' ? <LockAsk hash={ask.hash} /> : <PartsAsk id={ask.id} n={ask.n} have={ask.have} />;
}

const close = () => useUI.getState().setLinkAsk(null);

function LockAsk({ hash }: { hash: string }) {
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const open = async () => {
    if (!pass || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await openLockedShare(hash, pass);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  return (
    <Modal
      title={t('Open a locked project')}
      onClose={close}
      footer={
        <>
          <button className="btn ghost" onClick={close}>
            {t('Cancel')}
          </button>
          <button className="btn primary" disabled={!pass || busy} onClick={() => void open()}>
            {busy ? t('Unlocking…') : t('Unlock')}
          </button>
        </>
      }
    >
      <form
        className="link-ask"
        onSubmit={(e) => {
          e.preventDefault();
          void open();
        }}
      >
        <p>{t('Whoever sent this link locked it with a passphrase. Type it to open the project, view only.')}</p>
        <label className="link-pass">
          <span>{t('Passphrase')}</span>
          <input type="password" autoComplete="off" data-autofocus value={pass} onChange={(e) => setPass(e.target.value)} aria-invalid={!!problem || undefined} />
        </label>
        {problem && (
          <p className="link-problem" role="alert">
            {problem}
          </p>
        )}
        <p className="muted">{t('The passphrase never leaves this browser. The project is unlocked here.')}</p>
      </form>
    </Modal>
  );
}

function PartsAsk({ id, n, have }: { id: string; n: number; have: number[] }) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const take = async (value: string) => {
    setText(value);
    const found = fragmentsIn(value);
    if (!found.length) return;
    setProblem(null);
    for (const f of found) {
      const err = await openShareHash(f);
      if (err) {
        setProblem(err);
        return;
      }
    }
    setText('');
  };
  const missing = Array.from({ length: n }, (_, k) => k + 1).filter((k) => !have.includes(k));
  return (
    <Modal
      title={t('This project comes in {n} links', { n })}
      onClose={close}
      footer={
        <>
          <button
            className="btn ghost"
            onClick={() => {
              forgetParts(id);
              close();
            }}
          >
            {t('Forget these links')}
          </button>
          <button className="btn primary" onClick={close}>
            {t('Wait for the rest')}
          </button>
        </>
      }
    >
      <div className="link-ask">
        <ol className="link-slots" aria-label={t('Links received')}>
          {Array.from({ length: n }, (_, k) => k + 1).map((k) => (
            <li key={k} className={have.includes(k) ? 'got' : ''} title={have.includes(k) ? t('Link {i} received', { i: k }) : t('Link {i} still needed', { i: k })}>
              {k}
            </li>
          ))}
        </ol>
        <p role="status">
          {t('{have} of {n} received. Still needed: {list}.', { have: have.length, n, list: missing.join(', ') })}
        </p>
        <label className="link-paste">
          <span>{t('Paste the other links here')}</span>
          <textarea rows={3} data-autofocus value={text} onChange={(e) => void take(e.target.value)} placeholder="https://…#sharepart=1.…" spellCheck={false} />
        </label>
        {problem && (
          <p className="link-problem" role="alert">
            {problem}
          </p>
        )}
        <p className="muted">{t('Or open each link in this browser. It keeps the pieces for a week and opens the project once all of them are here.')}</p>
      </div>
    </Modal>
  );
}
