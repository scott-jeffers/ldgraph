/**
 * Play bar for bubble plots over time: play and pause, step, and a slider over every time in the
 * data. While playing, frames are only shown; the time where it stops is saved with the graph,
 * so exported pictures and share links show that time.
 */
import { useEffect, useRef, useState } from "react";
import { fmtTick } from "../graph/GraphSVG";
import { useT } from "../i18n";

export function BubblePlayer({ times, at, onShow, onSave }: { times: number[]; at: number; onShow: (at: number | null) => void; onSave: (at: number) => void }) {
  const t = useT();
  const [playing, setPlaying] = useState(false);
  const [frame, setFrame] = useState(() => Math.max(0, times.indexOf(at)));
  const frameRef = useRef(frame);
  frameRef.current = frame;
  // Follow the saved time when it changes from outside (undo, Format panel).
  useEffect(() => {
    if (!playing) setFrame(Math.max(0, times.indexOf(at)));
  }, [at, times, playing]);
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      const next = frameRef.current + 1;
      if (next >= times.length) {
        setPlaying(false);
        onShow(null);
        onSave(times[times.length - 1]);
        return;
      }
      setFrame(next);
      onShow(times[next]);
    }, 750);
    return () => window.clearInterval(id);
  }, [playing, times, onShow, onSave]);
  const toggle = () => {
    if (playing) {
      setPlaying(false);
      onShow(null);
      onSave(times[frame]);
      return;
    }
    // From the end, start again at the beginning.
    const start = frame >= times.length - 1 ? 0 : frame;
    setFrame(start);
    onShow(times[start]);
    setPlaying(true);
  };
  const go = (i: number) => {
    const k = Math.max(0, Math.min(times.length - 1, i));
    setPlaying(false);
    setFrame(k);
    onShow(null);
    onSave(times[k]);
  };
  const step = times.length > 1 ? times[1] - times[0] : 1;
  return (
    <div className="bubble-player" role="group" aria-label={t("Play through time")}>
      <button className="btn ghost small bp-step" onClick={() => go(frame - 1)} disabled={frame <= 0} aria-label={t("Previous time")}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M4 3v10M13 3 6 8l7 5Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      </button>
      <button className="btn small bp-play" onClick={toggle} aria-label={playing ? t("Pause") : t("Play")} aria-pressed={playing}>
        {playing ? (
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <rect x="3.5" y="3" width="3" height="10" rx="0.6" fill="currentColor" />
            <rect x="9.5" y="3" width="3" height="10" rx="0.6" fill="currentColor" />
          </svg>
        ) : (
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M4.5 2.8v10.4L13 8Z" fill="currentColor" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      <button className="btn ghost small bp-step" onClick={() => go(frame + 1)} disabled={frame >= times.length - 1} aria-label={t("Next time")}>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <path d="M12 3v10M3 3l7 5-7 5Z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      </button>
      <input
        type="range"
        min={0}
        max={times.length - 1}
        step={1}
        value={frame}
        onChange={(e) => go(+e.target.value)}
        aria-label={t("Time shown")}
        aria-valuetext={fmtTick(times[frame], step)}
      />
      <output className="bp-time">{fmtTick(times[frame], step)}</output>
    </div>
  );
}
