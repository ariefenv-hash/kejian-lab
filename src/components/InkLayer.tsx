import { useEffect, useRef, useState } from 'react';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';

type Mode = 'pointer' | 'pen' | 'eraser';
interface Stroke { color: string; w: number; pts: [number, number][]; line?: [[number, number], [number, number]] }

const COLORS = [
  ['auto', '跟随主题'], ['#e03131', '红'], ['#d4940a', '金'], ['#0b9cc6', '青'],
  ['#1d9a52', '绿'], ['#7a4fe0', '紫'], ['#e8590c', '橙'],
];
const WIDTHS = [2, 4, 7, 11];

/**
 * 黑板画笔层（自编）：指针 / 画笔 / 橡皮、颜色与粗细、撤销与清空、
 * 停笔半秒自动拉直并吸附到 15° 整数倍、快捷键 P/E/V/Ctrl+Z。
 */
export const InkLayer: React.FC<{ theme: M3ThemeTokens; children: React.ReactNode; onFullscreen?: () => void }> = ({ theme, children, onFullscreen }) => {
  const host = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const st = useRef<{ strokes: Stroke[]; cur: Stroke | null; undo: { t: string; items?: Stroke[]; s?: Stroke }[]; color: string; w: number }>(
    { strokes: [], cur: null, undo: [], color: 'auto', w: 4 });
  const [mode, setMode] = useState<Mode>('pointer');
  const [color, setColor] = useState('auto');
  const [w, setW] = useState(4);
  const data = useRef({ mode, color, w, theme });
  data.current = { mode, color, w, theme };
  const straightenTimer = useRef<number>(0);

  useEffect(() => { st.current.color = color; st.current.w = w; }, [color, w]);

  useEffect(() => {
    const el = cv.current, hostEl = host.current;
    if (!el || !hostEl) return;
    const g = el.getContext('2d');
    if (!g) return;
    const resize = () => {
      const r = hostEl.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      el.width = Math.round(r.width * dpr); el.height = Math.round(r.height * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); redraw();
    };
    const col = () => data.current.color === 'auto' ? data.current.theme.primary : data.current.color;
    const stroke = (s: Stroke) => {
      g.save(); g.strokeStyle = s.color; g.lineWidth = s.w;
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      const pts = s.line ?? s.pts;
      pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
      g.stroke(); g.restore();
    };
    const redraw = () => {
      const r = hostEl.getBoundingClientRect();
      g.clearRect(0, 0, r.width, r.height);
      st.current.strokes.forEach(stroke); if (st.current.cur) stroke(st.current.cur);
    };
    const snap = (a: [number, number], b: [number, number]): [number, number] => {
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 12) return b;
      const ang = Math.atan2(dy, dx), step = Math.PI / 12;
      const k = Math.round(ang / step) * step;
      return [a[0] + Math.cos(k) * len, a[1] + Math.sin(k) * len];
    };
    const straighten = () => {
      const c = st.current.cur;
      if (c && !c.line && c.pts.length > 2) {
        const a = c.pts[0], b = c.pts[c.pts.length - 1];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= 12) c.line = [a, snap(a, b)];
        redraw();
      }
    };
    const pt = (e: PointerEvent): [number, number] => {
      const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top];
    };
    const down = (e: PointerEvent) => {
      const m = data.current.mode;
      if (m === 'pointer') return;
      e.preventDefault(); el.setPointerCapture(e.pointerId);
      if (m === 'eraser') {
        const p = pt(e);
        const idx = st.current.strokes.findIndex(s => (s.line ?? s.pts).some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < s.w + 12));
        if (idx >= 0) {
          const removed = st.current.strokes.splice(idx, 1)[0];
          st.current.undo.push({ t: 'erase', s: removed }); redraw();
        }
        return;
      }
      st.current.cur = { color: col(), w: data.current.w, pts: [pt(e)] };
      redraw();
    };
    const move = (e: PointerEvent) => {
      const c = st.current.cur; if (!c) return;
      c.pts.push(pt(e)); redraw();
      window.clearTimeout(straightenTimer.current);
      straightenTimer.current = window.setTimeout(straighten, 480);
    };
    const up = () => {
      const c = st.current.cur; if (!c) return;
      window.clearTimeout(straightenTimer.current); straighten();
      st.current.strokes.push(c); st.current.undo.push({ t: 'add', s: c }); st.current.cur = null; redraw();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    const ro = new ResizeObserver(resize); ro.observe(hostEl); resize();
    const key = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        const u = st.current.undo.pop();
        if (u?.t === 'add' && u.s) st.current.strokes = st.current.strokes.filter(s => s !== u.s);
        if (u?.t === 'erase' && u.s) st.current.strokes.push(u.s!);
        redraw(); return;
      }
      const map: Record<string, Mode> = { p: 'pen', e: 'eraser', v: 'pointer' };
      const k = e.key.toLowerCase();
      if (map[k]) { setMode(map[k]); }
      if (k === 'f') onFullscreen?.();
    };
    window.addEventListener('keydown', key);
    (el as HTMLCanvasElement & { __clear?: () => void }).__clear = () => {
      st.current.strokes = []; st.current.undo = []; st.current.cur = null; redraw();
    };
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', key); ro.disconnect();
      window.clearTimeout(straightenTimer.current);
    };
  }, [onFullscreen]);

  const clear = () => (cv.current as HTMLCanvasElement & { __clear?: () => void })?.__clear?.();

  return (
    <div className="ink-wrap" ref={host} data-ink={mode}>
      {children}
      <canvas ref={cv} className={`ink-overlay${mode !== 'pointer' ? ' active' : ''}${mode === 'eraser' ? ' erase' : ''}`} aria-hidden="true" />
      <div className="penbar" role="toolbar" aria-label="黑板画笔工具" data-penbar>
        <button type="button" className="pb" data-tool="pointer" aria-pressed={mode === 'pointer'} title="指针（V）" onClick={() => setMode('pointer')}>⌖</button>
        <button type="button" className="pb" data-tool="pen" aria-pressed={mode === 'pen'} title="画笔（P）" onClick={() => setMode('pen')}>✎</button>
        <button type="button" className="pb" data-tool="eraser" aria-pressed={mode === 'eraser'} title="橡皮（E）" onClick={() => setMode('eraser')}>⌫</button>
        <span className="pb-sep" />
        {COLORS.map(([c, n]) => (
          <button key={c} type="button" className="pb sw" data-color={c} aria-pressed={color === c} title={n}
            onClick={() => setColor(c)}><i style={{ background: c === 'auto' ? theme.primary : c }} /></button>
        ))}
        <span className="pb-sep" />
        {WIDTHS.map(v => (
          <button key={v} type="button" className="pb wd" data-w={v} aria-pressed={w === v} title={`${v}px`}
            onClick={() => setW(v)}><i style={{ width: v + 3, height: v + 3 }} /></button>
        ))}
        <span className="pb-sep" />
        <button type="button" className="pb" data-tool="undo" title="撤销（Ctrl+Z）" onClick={() => {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }));
        }}>↶</button>
        <button type="button" className="pb" data-tool="clear" title="清空批注" onClick={clear}>✕</button>
        <span className="penbar-keys">双击画面或 F 全屏 · P 画笔 · E 橡皮 · V 指针</span>
      </div>
    </div>
  );
};
