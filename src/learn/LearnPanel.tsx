import { useEffect, useState } from "react";
import { useStore } from "../model/store";
import { useLearn } from "./learnState";
import { WALKTHROUGHS, type Ctx, type Lost } from "./walkthroughs";
import { t, useT } from "../i18n";
import "./Learn.css";

const has = (sel: string) => !!document.querySelector(sel);

/** The control a step points at, when it is on screen and visible. */
function targetBox(sel?: string): DOMRect | null {
  if (!sel) return null;
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return r;
  }
  return null;
}

/**
 * The Learn panel: a list of walkthroughs, and the one you're doing. Each step waits until
 * the app sees it done (it checks a few times a second), rings the control to use, and puts
 * a banner over the page with a way back when you leave the place the step needs.
 */
export function LearnPanel() {
  useT();
  const { open, folded, active, step, finished, done } = useLearn();
  const [box, setBox] = useState<DOMRect | null>(null);
  const [lost, setLost] = useState<Lost | null>(null);
  const w = WALKTHROUGHS.find((x) => x.id === active);
  const s = w && !finished ? w.steps[step] : undefined;

  useEffect(() => {
    if (!open || !w || !s) {
      setBox(null);
      setLost(null);
      return;
    }
    const tick = () => {
      const st = useStore.getState();
      const ctx: Ctx = { s: st, base: useLearn.getState().base ?? st.project, has };
      if (s.done(ctx)) {
        if (step < w.steps.length - 1) useLearn.getState().go(step + 1);
        else useLearn.getState().finish();
        return;
      }
      setLost(s.lost?.(ctx) ?? null);
      const b = targetBox(s.target);
      setBox((old) => (old && b && old.x === b.x && old.y === b.y && old.width === b.width && old.height === b.height ? old : b));
    };
    tick();
    const id = setInterval(tick, 300);
    return () => clearInterval(id);
  }, [open, w, s, step]);

  if (!open) return null;

  // Keep the panel off the control it points at.
  const panelW = 330;
  const onRight = !box || box.right < window.innerWidth - panelW - 40 || box.top > window.innerHeight - 40;
  const pad = 5;

  return (
    <>
      {box && (
        <div
          className="learn-ring"
          aria-hidden
          style={{ left: box.left - pad, top: box.top - pad, width: box.width + pad * 2, height: box.height + pad * 2 }}
        />
      )}
      {lost && (
        <div className="learn-lost" role="alert">
          <span>{t(lost.text, lost.vars)}</span>
          <button className="learn-btn pri" onClick={() => void lost.fix.run()}>
            {t(lost.fix.label)}
          </button>
        </div>
      )}
      <section className={`learn${onRight ? "" : " left"}${folded ? " folded" : ""}`} aria-label={t("Learn")}>
        <header className="learn-head">
          <h2>{w ? t(w.title) : t("Learn by doing")}</h2>
          <button className="learn-icon" onClick={() => useLearn.getState().fold(!folded)} aria-label={folded ? t("Show the steps") : t("Fold the panel")} aria-expanded={!folded}>
            {folded ? "▴" : "▾"}
          </button>
          <button className="learn-icon" onClick={() => useLearn.getState().close()} aria-label={t("Close")}>
            ×
          </button>
        </header>
        {folded ? (
          s && <p className="learn-fold-line">{t("Step {i} of {n}: {title}", { i: step + 1, n: w!.steps.length, title: t(s.title) })}</p>
        ) : !w ? (
          <>
            <p className="learn-intro">{t("Short walkthroughs that wait for you to do each step in your own project.")}</p>
            <ul className="learn-list">
              {WALKTHROUGHS.map((x) => (
                <li key={x.id}>
                  <button onClick={() => useLearn.getState().start(x.id)}>
                    <b>
                      {done.includes(x.id) && <span className="learn-tick" aria-label={t("Done before")}>✓ </span>}
                      {t(x.title)}
                    </b>
                    <span>{t(x.about)}</span>
                    <small>{x.minutes === 1 ? t("About 1 minute") : t("About {n} minutes", { n: x.minutes })}</small>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : finished ? (
          <div className="learn-finished" role="status">
            <p className="learn-big">{t("Done. That's the whole walkthrough.")}</p>
            <div className="learn-actions">
              <button className="learn-btn" onClick={() => useLearn.getState().close()}>
                {t("Close")}
              </button>
              <button className="learn-btn pri" onClick={() => useLearn.getState().leave()}>
                {t("More walkthroughs")}
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="learn-count">
              {t("Step {i} of {n}", { i: step + 1, n: w.steps.length })}, {w.minutes === 1 ? t("about 1 minute") : t("about {n} minutes", { n: w.minutes })}
            </p>
            <ol className="learn-steps">
              {w.steps.map((x, i) => (
                <li key={i} className={i < step ? "was" : i === step ? "now" : "later"} aria-current={i === step ? "step" : undefined}>
                  <span className="learn-mark" aria-hidden>
                    {i < step ? "✓" : i === step ? "●" : "○"}
                  </span>
                  <span>{t(x.title)}</span>
                </li>
              ))}
            </ol>
            {s && (
              <div className="learn-now" aria-live="polite">
                <p>{t(s.text)}</p>
                {s.assist && (
                  <button className="learn-btn" onClick={() => void s.assist!.run()}>
                    {t(s.assist.label)}
                  </button>
                )}
                <p className="learn-wait">{t("Waiting for you to do this. The next step appears by itself.")}</p>
              </div>
            )}
            <div className="learn-actions">
              {step > 0 && (
                <button className="learn-btn" onClick={() => useLearn.getState().go(step - 1)}>
                  {t("Back")}
                </button>
              )}
              {w.video && (
                <a className="learn-btn" href={`/demos/${w.video}.mp4`} target="_blank" rel="noopener">
                  {t("Watch video")}
                </a>
              )}
              <button className="learn-btn" onClick={() => useLearn.getState().leave()}>
                {t("Stop")}
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
