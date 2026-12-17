import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal } from '../components/Modal';
import { useStore } from '../model/store';
import { useUI } from '../model/ui';
import { newProject } from '../io/library';
import { colorFor, shapePath, SHAPES } from '../graph/palette';
import { t, useT } from '../i18n';
import { axisProblem, readPoints, type AxisCal, type Clicked } from './calibrate';
import { addDigitized, digitizedTable, type MakeAs } from './make';
import { pictureUrl, useDigitize } from './state';
import './Digitizer.css';

type Mark = 'x1' | 'x2' | 'y1' | 'y2' | 'points';
interface Cal {
  x1?: number;
  x2?: number;
  y1?: number;
  y2?: number;
  vx1: string;
  vx2: string;
  vy1: string;
  vy2: string;
  xLog: boolean;
  yLog: boolean;
}
const EMPTY: Cal = { vx1: '', vx2: '', vy1: '', vy2: '', xLog: false, yLog: false };
/** Loupe size on screen and how much it magnifies. */
const LOUPE = 128;
const ZOOM = 4;

const num = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(/\s/g, '').replace(/,(?=\d{1,2}$)/, '.')));

/**
 * Read numbers off a picture of a graph: mark two known values on each axis, then click the
 * points. Everything happens on this computer; the picture is never uploaded.
 */
export function Digitizer() {
  useT();
  const { src: startSrc, name: startName, close } = useDigitize();
  const [src, setSrc] = useState<string | null>(startSrc);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [cal, setCal] = useState<Cal>(EMPTY);
  const [mode, setMode] = useState<Mark>('x1');
  const [pts, setPts] = useState<Clicked[]>([]);
  const [sets, setSets] = useState<string[]>([t('Data set {letter}', { letter: 'A' })]);
  const [cur, setCur] = useState(0);
  const [as, setAs] = useState<MakeAs>('xy');
  const [connect, setConnect] = useState(false);
  const [name, setName] = useState(startName ? startName.replace(/\.[a-z]+$/i, '') : t('Read from a picture'));
  const [hover, setHover] = useState<{ x: number; y: number; sx: number; sy: number } | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const valueRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const xa: Partial<AxisCal> = { p1: cal.x1, p2: cal.x2, v1: num(cal.vx1), v2: num(cal.vx2), log: cal.xLog };
  const ya: Partial<AxisCal> = { p1: cal.y1, p2: cal.y2, v1: num(cal.vy1), v2: num(cal.vy2), log: cal.yLog };
  const xProblem = axisProblem(xa);
  const yProblem = axisProblem(ya);
  const ready = !xProblem && !yProblem;
  const read = useMemo(() => (ready ? readPoints(pts, xa as AxisCal, ya as AxisCal) : []), [ready, pts, cal]); // eslint-disable-line react-hooks/exhaustive-deps

  // Paste a picture from the clipboard.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/'));
      if (f) void pictureUrl(f).then(load);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const load = (url: string) => {
    setSrc(url);
    setSize(null);
    setCal(EMPTY);
    setPts([]);
    setMode('x1');
  };

  /** Picture pixels under a pointer event. */
  const at = (e: React.MouseEvent) => {
    const img = imgRef.current!;
    const r = img.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * img.naturalWidth) / r.width, y: ((e.clientY - r.top) * img.naturalHeight) / r.height, sx: e.clientX - r.left, sy: e.clientY - r.top };
  };
  const NEXT: Record<Mark, Mark> = { x1: 'x2', x2: 'y1', y1: 'y2', y2: 'points', points: 'points' };
  const click = (e: React.MouseEvent) => {
    if (!size) return;
    const p = at(e);
    if (mode === 'points') {
      setPts([...pts, { x: p.x, y: p.y, set: cur }]);
      return;
    }
    const pos = mode[0] === 'x' ? p.x : p.y;
    setCal({ ...cal, [mode]: pos });
    const field = valueRefs.current[mode];
    setTimeout(() => field?.focus(), 0);
    // Go on to the next mark that is still missing.
    let next = NEXT[mode];
    while (next !== 'points' && cal[next] !== undefined) next = NEXT[next];
    setMode(next);
  };
  const undo = () => {
    if (pts.length) setPts(pts.slice(0, -1));
  };
  const make = async () => {
    if (!ready || !read.length) return;
    if (!useStore.getState().projectId) await newProject();
    const st = useStore.getState();
    const table = digitizedTable(name.trim() || t('Read from a picture'), sets, read, as);
    const made = addDigitized(st.project, table, { connect, xLog: cal.xLog, yLog: cal.yLog });
    st.update(() => made.project);
    st.select({ kind: 'table', id: table.id });
    useUI.getState().setHome(false);
    useUI.getState().toast(t('Made {name} from {n} points. Check the graph against the picture.', { name: table.name, n: read.length }));
    close();
  };

  // Scale from picture pixels to screen pixels, for drawing marks over the picture.
  const shown = imgRef.current?.getBoundingClientRect();
  const k = size && shown ? shown.width / size.w : 1;
  const markLine = (key: 'x1' | 'x2' | 'y1' | 'y2') => {
    const p = cal[key];
    if (p === undefined || !size) return null;
    const label = { x1: 'X1', x2: 'X2', y1: 'Y1', y2: 'Y2' }[key];
    return key[0] === 'x' ? (
      <g key={key} className="dg-cal">
        <line x1={p} x2={p} y1={0} y2={size.h} />
        <text x={p + 4 / k} y={14 / k} fontSize={12 / k}>
          {label}
        </text>
      </g>
    ) : (
      <g key={key} className="dg-cal">
        <line y1={p} y2={p} x1={0} x2={size.w} />
        <text x={4 / k} y={p - 4 / k} fontSize={12 / k}>
          {label}
        </text>
      </g>
    );
  };

  const prompt: Record<Mark, string> = {
    x1: t('Click a labelled tick on the X axis, then type its value.'),
    x2: t('Click a second X tick, far from the first, and type its value.'),
    y1: t('Click a labelled tick on the Y axis, then type its value.'),
    y2: t('Click a second Y tick, far from the first, and type its value.'),
    points: t('Click each point of {set}. Ctrl+Z takes the last one back.', { set: sets[cur] }),
  };
  const axisRow = (key: 'x1' | 'x2' | 'y1' | 'y2', vKey: 'vx1' | 'vx2' | 'vy1' | 'vy2', label: string) => (
    <div className={`dg-mark${mode === key ? ' on' : ''}`}>
      <button className={`btn${mode === key ? ' primary' : ' ghost'}`} onClick={() => setMode(key)} disabled={!size} aria-pressed={mode === key}>
        {cal[key] === undefined ? t('Mark {label}', { label }) : t('Move {label}', { label })}
      </button>
      <input
        ref={(el) => {
          valueRefs.current[key] = el;
        }}
        inputMode="decimal"
        value={cal[vKey]}
        onChange={(e) => setCal({ ...cal, [vKey]: e.target.value })}
        aria-label={t('Value at {label}', { label })}
        placeholder={t('Value')}
      />
    </div>
  );

  return (
    <Modal
      title={t('Read data from a graph picture')}
      onClose={close}
      wide
      footer={
        <>
          <span className="dg-foot muted">{t('The picture stays on this computer.')}</span>
          <button className="btn ghost" onClick={close}>
            {t('Cancel')}
          </button>
          <button className="btn primary" disabled={!ready || !read.length} onClick={() => void make()}>
            {t('Make table and graph')}
          </button>
        </>
      }
    >
      <div
        className="dg"
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !(e.target instanceof HTMLInputElement)) {
            e.preventDefault();
            undo();
          }
        }}
      >
        <div
          className={`dg-stage${src ? '' : ' empty'}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const f = [...e.dataTransfer.files].find((x) => x.type.startsWith('image/'));
            if (!f) return;
            e.preventDefault();
            e.stopPropagation();
            void pictureUrl(f).then(load);
          }}
        >
          {src ? (
            <div className="dg-pic">
              <img
                ref={imgRef}
                src={src}
                alt={t('The graph picture being read')}
                draggable={false}
                onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              />
              {size && (
                <svg
                  className={`dg-over m-${mode}`}
                  viewBox={`0 0 ${size.w} ${size.h}`}
                  preserveAspectRatio="none"
                  onClick={click}
                  onMouseMove={(e) => setHover(at(e))}
                  onMouseLeave={() => setHover(null)}
                  role="application"
                  aria-label={prompt[mode]}
                >
                  {(['x1', 'x2', 'y1', 'y2'] as const).map(markLine)}
                  {pts.map((p, i) => (
                    <path
                      key={i}
                      className="dg-pt"
                      d={shapePath(SHAPES[p.set % SHAPES.length], 5 / k)}
                      transform={`translate(${p.x} ${p.y})`}
                      fill={colorFor('stain', p.set)}
                      strokeWidth={1.2 / k}
                    />
                  ))}
                </svg>
              )}
              {hover && size && (
                <div
                  className="dg-loupe"
                  aria-hidden
                  style={{
                    left: hover.sx + 18,
                    top: hover.sy - LOUPE - 18 < 0 ? hover.sy + 18 : hover.sy - LOUPE - 18,
                    backgroundImage: `url("${src}")`,
                    backgroundSize: `${size.w * k * ZOOM}px ${size.h * k * ZOOM}px`,
                    backgroundPosition: `${LOUPE / 2 - hover.sx * ZOOM}px ${LOUPE / 2 - hover.sy * ZOOM}px`,
                  }}
                />
              )}
            </div>
          ) : (
            <div className="dg-empty">
              <p>{t('Drop a picture of a graph here, paste one with Ctrl+V, or choose a file.')}</p>
              <label className="btn primary">
                {t('Choose a picture…')}
                <input type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && void pictureUrl(e.target.files[0]).then(load)} />
              </label>
              <p className="muted">{t('Works with PNG, JPEG and other pictures of graphs from papers, slides or screenshots. The picture must be upright.')}</p>
            </div>
          )}
        </div>

        <aside className="dg-side">
          <p className="dg-prompt" role="status">
            {src ? prompt[mode] : t('Start with a picture.')}
          </p>
          <section>
            <h3>{t('X axis')}</h3>
            {axisRow('x1', 'vx1', 'X1')}
            {axisRow('x2', 'vx2', 'X2')}
            <label className="dg-check">
              <input type="checkbox" checked={cal.xLog} onChange={(e) => setCal({ ...cal, xLog: e.target.checked })} />
              {t('Log scale')}
            </label>
            {size && cal.x2 !== undefined && xProblem && <p className="dg-warn">{t(xProblem)}</p>}
          </section>
          <section>
            <h3>{t('Y axis')}</h3>
            {axisRow('y1', 'vy1', 'Y1')}
            {axisRow('y2', 'vy2', 'Y2')}
            <label className="dg-check">
              <input type="checkbox" checked={cal.yLog} onChange={(e) => setCal({ ...cal, yLog: e.target.checked })} />
              {t('Log scale')}
            </label>
            {size && cal.y2 !== undefined && yProblem && <p className="dg-warn">{t(yProblem)}</p>}
          </section>
          <section>
            <h3>{t('Points')}</h3>
            <div className="dg-sets" role="radiogroup" aria-label={t('Data set being clicked')}>
              {sets.map((s, i) => (
                <span key={i} className={`dg-set${i === cur ? ' on' : ''}`}>
                  <svg viewBox="-6 -6 12 12" aria-hidden>
                    <path d={shapePath(SHAPES[i % SHAPES.length], 4.5)} fill={colorFor('stain', i)} />
                  </svg>
                  <input
                    value={s}
                    onChange={(e) => setSets(sets.map((x, j) => (j === i ? e.target.value : x)))}
                    onFocus={() => {
                      setCur(i);
                      setMode('points');
                    }}
                    aria-label={t('Name of data set {n}', { n: i + 1 })}
                  />
                  <small>{pts.filter((p) => p.set === i).length}</small>
                </span>
              ))}
              <button
                className="btn ghost"
                onClick={() => {
                  setSets([...sets, t('Data set {letter}', { letter: String.fromCharCode(65 + sets.length) })]);
                  setCur(sets.length);
                  setMode('points');
                }}
                disabled={sets.length >= 12}
              >
                {t('Add a data set')}
              </button>
            </div>
            <div className="dg-pts-head">
              <button className={`btn${mode === 'points' ? ' primary' : ' ghost'}`} onClick={() => setMode('points')} disabled={!size} aria-pressed={mode === 'points'}>
                {t('Click points')}
              </button>
              <button className="btn ghost" onClick={undo} disabled={!pts.length}>
                {t('Take back the last point')}
              </button>
            </div>
            {ready && read.length > 0 && (
              <div className="dg-table">
                <table>
                  <thead>
                    <tr>
                      <th />
                      <th>X</th>
                      <th>Y</th>
                    </tr>
                  </thead>
                  <tbody>
                    {read.map((r, i) => (
                      <tr key={i}>
                        <td>{sets[r.set]}</td>
                        <td>{r.x}</td>
                        <td>{r.y}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <section>
            <h3>{t('Make')}</h3>
            <label className="dg-name">
              <span>{t('Table name')}</span>
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="dg-check">
              <input type="radio" name="dg-as" checked={as === 'xy'} onChange={() => setAs('xy')} />
              {t('XY table: points or a curve')}
            </label>
            {as === 'xy' && (
              <label className="dg-check dg-sub">
                <input type="checkbox" checked={connect} onChange={(e) => setConnect(e.target.checked)} />
                {t('Connect the points')}
              </label>
            )}
            <label className="dg-check">
              <input type="radio" name="dg-as" checked={as === 'column'} onChange={() => setAs('column')} />
              {t('Column table: bar heights or dots, Y only')}
            </label>
          </section>
        </aside>
      </div>
    </Modal>
  );
}
