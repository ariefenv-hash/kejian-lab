import { useEffect, useRef, useState } from 'react';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { LabIcon, type IconName } from './LabIcons';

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
  const penFloat = useRef<HTMLDivElement>(null);
  const st = useRef<{ strokes: Stroke[]; cur: Stroke | null; undo: { t: string; items?: Stroke[]; s?: Stroke }[]; color: string; w: number }>(
    { strokes: [], cur: null, undo: [], color: 'auto', w: 4 });
  const [mode, setMode] = useState<Mode>('pointer');
  const [color, setColor] = useState('auto');
  const [w, setW] = useState(4);
  const [open, setOpen] = useState(false);
  const [leftSide, setLeftSide] = useState(() => {
    try { return localStorage.getItem('kj-pen-side') === 'left'; } catch { return false; }
  });
  useEffect(() => { try { localStorage.setItem('kj-pen-side', leftSide ? 'left' : 'right'); } catch { /* 忽略 */ } }, [leftSide]);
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
      // 以画布自身为准：全屏时 overlay 变 fixed 覆盖视口，宿主尺寸不再等于画布尺寸
      const r = el.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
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
      const r = el.getBoundingClientRect();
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
    // 批注画布 fixed 覆盖整个视口：宿主尺寸不变时视口变化也要重设位图
    window.addEventListener('resize', resize);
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
    (el as HTMLCanvasElement & { __clear?: () => void; __undo?: () => void }).__clear = () => {
      st.current.strokes = []; st.current.undo = []; st.current.cur = null; redraw();
    };
    (el as HTMLCanvasElement & { __undo?: () => void }).__undo = () => {
      const u = st.current.undo.pop();
      if (u?.t === 'add' && u.s) st.current.strokes = st.current.strokes.filter(s => s !== u.s);
      if (u?.t === 'erase' && u.s) st.current.strokes.push(u.s!);
      redraw();
    };
    return () => {
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', key); window.removeEventListener('resize', resize); ro.disconnect();
      window.clearTimeout(straightenTimer.current);
    };
  }, [onFullscreen]);

  /**
   * 窄屏避让：胶囊固定在视口右下，但页面流里的播放器会随字体/画布高度、
   * 滚动位置进出它所占据的视口带。静态 bottom 在一台机器上不压、换台机器就压，
   * 因此按「基准位置的矩形」实时计算与 .lab-player 的交叠，必要时把胶囊再上抬一档。
   * 用基准而非当前位置计算，避免抬起→不再相交→落回的抖动。
   */
  useEffect(() => {
    const el = penFloat.current;
    if (!el) return;
    const BASE = 212, GAP = 14, CAP = () => innerHeight * 0.45;
    let raf = 0, frame = 0, last = -1;
    const fit = () => {
      if (!matchMedia('(max-width: 960px)').matches) {
        if (el.style.bottom) { el.style.bottom = ''; delete el.dataset.penAvoid; last = -1; }
        return;
      }
      const r = el.getBoundingClientRect();
      const capRight = innerWidth - 12, capLeft = capRight - (r.width || 92);
      const baseBottom = innerHeight - BASE, capH = r.height || 34, baseTop = baseBottom - capH;
      const pr = document.querySelector('.lab-player')?.getBoundingClientRect();
      // 与播放器当前矩形的交叠（决定要不要继续上抬），以及基准位置的交叠（决定能不能回落）
      const ov = (top: number, bottom: number) => pr && capLeft < pr.right && capRight > pr.left
        ? Math.max(0, Math.min(bottom, pr.bottom) - Math.max(top, pr.top)) : 0;
      const ovNow = ov(r.top, r.bottom), ovBase = ov(baseTop, baseBottom);
      const cur = last < 0 ? BASE : last;
      let need = BASE;
      if (ovNow > 0) need = Math.min(CAP(), cur + ovNow + GAP);   // 收敛式上抬，直到不再相交
      else if (ovBase > 0) need = cur;                             // 已抬升且基准仍相交，保持
      if (Math.abs(need - last) > 3) {
        el.style.bottom = `calc(${need}px + env(safe-area-inset-bottom, 0px))`;
        el.dataset.penAvoid = String(Math.round(need));
        last = need;
      }
    };
    const loop = () => { if (++frame % 6 === 0) fit(); raf = requestAnimationFrame(loop); };
    fit(); raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); if (el.style.bottom) el.style.bottom = ''; };
  }, []);

  const clear = () => (cv.current as HTMLCanvasElement & { __clear?: () => void })?.__clear?.();
  const undo = () => (cv.current as HTMLCanvasElement & { __undo?: () => void })?.__undo?.();

  const toolBtn = (name: IconName, act: string, title: string, on: boolean, onClick: () => void) => (
    <button type="button" className="pb" data-tool={act} aria-pressed={on} title={title} onClick={onClick}>
      <LabIcon name={name} />
    </button>
  );

  return (
    <div className="ink-wrap" ref={host} data-ink={mode} data-ink-mode={mode}>
      {children}
      <canvas ref={cv} className={`ink-overlay${mode !== 'pointer' ? ' active' : ''}${mode === 'eraser' ? ' erase' : ''}`} aria-hidden="true" />
      {/* 批注栏是全局工具：固定在视口右下角，展开只向上长，不随演示模型位置漂移 */}
      <div ref={penFloat} className={`penbar-float${leftSide ? ' left' : ''}`}
        data-penbar data-pen-side={leftSide ? 'left' : 'right'} data-pen-open={open ? '1' : '0'}>
        <button type="button" className="penbar-toggle" data-act="penbar-toggle"
          aria-expanded={open} title="展开 / 收起批注工具（双击画面或 F 全屏 · P 画笔 · E 橡皮 · V 指针）"
          onClick={() => setOpen(v => !v)}>
          <LabIcon name="pen" /><span>批注</span><LabIcon name="chevron" className="penbar-caret" />
        </button>
        <div className="penbar" role="toolbar" aria-label="黑板画笔工具">
          {toolBtn('pointer', 'pointer', '指针（V）', mode === 'pointer', () => setMode('pointer'))}
          {toolBtn('pen', 'pen', '画笔（P）', mode === 'pen', () => setMode('pen'))}
          {toolBtn('eraser', 'eraser', '橡皮（E）', mode === 'eraser', () => setMode('eraser'))}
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
          {toolBtn('undo', 'undo', '撤销（Ctrl+Z）', false, undo)}
          {toolBtn('clear', 'clear', '清空批注', false, clear)}
          {toolBtn('swap', 'swap', '工具条换到另一侧', false, () => setLeftSide(v => !v))}
          <span className="penbar-keys">双击画面或 F 全屏 · P 画笔 · E 橡皮 · V 指针</span>
        </div>
      </div>
    </div>
  );
};
