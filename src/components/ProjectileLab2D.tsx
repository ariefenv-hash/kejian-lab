import { useMemo, useRef, useState } from 'react';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import {
  BOARD_H,
  BOARD_W,
  projectileState,
  type ProjectileParams,
  type RecordedMark,
} from '../experiment/projectile';
import { MathText } from './MathText';

interface Props {
  params: ProjectileParams;
  theme: M3ThemeTokens;
  recordedMarks?: RecordedMark[];
  /** 斜槽滚下阶段进度 0..1；1 表示球已到达槽口、进入平抛飞行 */
  rollProgress?: number;
  onPatch?: (patch: Partial<ProjectileParams>) => void;
  onDropTrial?: () => void;
}

const VB_W = 880;
const VB_H = 540;
// 坐标纸区域在 SVG 中的精确视口映射
const PAPER_X0 = 230;
const PAPER_Y0 = 150;
const PAPER_W = 540;
const PAPER_H = 350;

const sx = PAPER_W / BOARD_W;
const sy = PAPER_H / BOARD_H;
const toX = (x: number) => PAPER_X0 + x * sx;
const toY = (y: number) => PAPER_Y0 + y * sy;

// 斜槽球心轨迹：从画布内左上方的释放区弯到槽口，终点与原点 O(球心投影) 重合。
// 二次贝塞尔的终点切线水平（控制点与终点同 y），对应「末端切线水平」的安装要求。
const CHUTE_P0 = { x: PAPER_X0 - 165, y: 24 };
const CHUTE_P1 = { x: PAPER_X0 - 110, y: PAPER_Y0 };
const CHUTE_P2 = { x: PAPER_X0, y: PAPER_Y0 };
const chutePoint = (u: number) => {
  const v = Math.max(0, Math.min(1, u)), w = 1 - v;
  return {
    x: w * w * CHUTE_P0.x + 2 * w * v * CHUTE_P1.x + v * v * CHUTE_P2.x,
    y: w * w * CHUTE_P0.y + 2 * w * v * CHUTE_P1.y + v * v * CHUTE_P2.y,
  };
};
const CHUTE_D = `M ${CHUTE_P0.x} ${CHUTE_P0.y} Q ${CHUTE_P1.x} ${CHUTE_P1.y} ${CHUTE_P2.x} ${CHUTE_P2.y}`;
// 斜槽滚下进度由课时层传入（见 ProjectileExperiment 的 ROLL_SEC），本组件只做几何呈现。

/**
 * 高精 2D 矢量实验室舞台（SVG 矢量装置 + 实时动力学分解 + 线性拟合验证图）
 * 支持：
 * - 直接拖拽倾斜挡板 N 高度（chute 模式）
 * - 点击/悬停频闪曝光帧查看 Δx, Δy, Δ²y 与瞬时速度矢量平行四边形
 * - 背板倾斜、原点偏置、多试次抛物线族、纸面阻尼的真实可视化
 */
export const ProjectileLab2D: React.FC<Props> = ({
  params,
  theme,
  recordedMarks = [],
  rollProgress = 1,
  onPatch,
  onDropTrial,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [draggingStop, setDraggingStop] = useState(false);
  const [showVectors, setShowVectors] = useState(true);
  const [showCharts, setShowCharts] = useState(true);

  const a = params.apparatus;
  const c = params.checks;
  // params.t 已是飞行段进度（课时层把总演示时间拆成滚下段 + 飞行段）
  const S = useMemo(() => projectileState(params), [params]);
  const k = S.kinematics;
  const rollP = Math.max(0, Math.min(1, rollProgress));
  const rolling = a === 'chute' && rollP < 1;
  // 释放高度越大，释放点越靠斜槽上方；由静止释放 ⇒ 沿槽位移 ∝ 时间²（越滚越快）。
  const releaseU = 0.75 - 0.7 * Math.max(0, Math.min(1, (params.release - 0.05) / 0.5));
  const chuteU = releaseU + (1 - releaseU) * rollP * rollP;
  const releasePt = chutePoint(releaseU);
  const ballPt = rolling ? chutePoint(chuteU) : { x: toX(S.px), y: toY(S.py) };

  const isDark = theme.isDark;
  const errCol = isDark ? '#F87171' : '#DC2626';
  const okCol = isDark ? '#34D399' : '#059669';
  const vxCol = isDark ? '#38BDF8' : '#0284C7';
  const vyCol = isDark ? '#FBBF24' : '#D97706';
  const paperBg = isDark ? '#131C2B' : '#FCFDFB';
  const gridMajor = isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(15, 23, 42, 0.12)';
  const gridMinor = isDark ? 'rgba(148, 163, 184, 0.08)' : 'rgba(15, 23, 42, 0.045)';
  const ink = theme.onSurface;
  const muted = theme.onSurfaceVariant;
  const prim = theme.primary;

  // 拖拽挡板 N 高度（在 SVG 坐标纸内部平滑映射到 stopY ∈ [0.2, 1.55]）
  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingStop || !onPatch || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const svgY = ((e.clientY - rect.top) / rect.height) * VB_H;
    const metersY = (svgY - PAPER_Y0) / sy;
    const clamped = Math.max(0.2, Math.min(1.55, Math.round(metersY * 20) / 20));
    onPatch({ stopY: clamped });
  };

  // 速度矢量像素缩放
  const vecScale = 46;
  const curPx = toX(S.px);
  const curPy = toY(S.py);
  const vxLen = k.vx * vecScale;
  const vyLen = k.vy * vecScale;

  // 轨迹 SVG 路径字符串
  const mainPathD = useMemo(() => {
    if (!S.path.length) return '';
    return S.path
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.x).toFixed(2)} ${toY(pt.y).toFixed(2)}`)
      .join(' ');
  }, [S.path]);

  // 背板倾角（当 vertical = false 时绕原点逆时针偏斜 6°）
  const boardAngleDeg = c.vertical ? 0 : -6;
  // 小锤旋转角（compare 模式下在 t ≈ 0 瞬间挥动击打弹簧片）
  const hammerSwingDeg = params.t < 0.03 ? -26 + (params.t / 0.03) * 26 : 0;
  const springFlex = params.t < 0.06 ? Math.sin((params.t / 0.06) * Math.PI) * 10 : 0;

  // 选中/悬停的频闪点
  const activeIdx = hoverIdx !== null && S.marks[hoverIdx] ? hoverIdx : Math.min(S.marks.length - 1, 2);
  const activeMark = S.marks[activeIdx];
  const prevMark = activeIdx > 0 ? S.marks[activeIdx - 1] : null;

  // y - x² 线性验证迷你图路径
  const maxX2 = Math.max(0.25, ...S.marks.map((m) => m.x * m.x));
  const maxY = Math.max(0.5, ...S.marks.map((m) => m.y));

  return (
    <div className="exp-canvas-wrap">
      <div className="exp-stage-toolbar">
        <div className="exp-stage-badges">
          <span className="exp-stage-title">
            {a === 'chute' ? '斜槽描迹高精度矢量实验台' : a === 'flash' ? '频闪曝光与逐差拟合台' : '平抛与自由落体同步对比台'}
          </span>
          <span className={`exp-valid-tag ${S.valid ? 'ok' : 'bad'}`}>
            {S.valid ? '● 规范安装' : `▲ ${S.faults.length} 项安装偏差`}
          </span>
        </div>
        <div className="exp-stage-actions">
          {a === 'chute' && onDropTrial && (
            <button type="button" className="stage-mini-btn primary" onClick={onDropTrial}>
              放球留痕
            </button>
          )}
          <button
            type="button"
            className={`stage-mini-btn${showVectors ? ' on' : ''}`}
            onClick={() => setShowVectors((v) => !v)}
          >
            速度矢量
          </button>
          <button
            type="button"
            className={`stage-mini-btn${showCharts ? ' on' : ''}`}
            onClick={() => setShowCharts((v) => !v)}
          >
            拟合图线
          </button>
        </div>
      </div>

      <div className="exp-svg-shell">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          className="exp-svg-stage"
          role="img"
          aria-label="平抛实验高精度 2D 矢量交互舞台"
          data-scene={a}
          onPointerMove={handlePointerMove}
          onPointerUp={() => setDraggingStop(false)}
          onPointerLeave={() => setDraggingStop(false)}
        >
          <defs>
            {/* 镀铬钢球径向渐变 */}
            <radialGradient id="chromeBallGrad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="32%" stopColor="#CBD5E1" />
              <stop offset="75%" stopColor="#475569" />
              <stop offset="100%" stopColor="#1E293B" />
            </radialGradient>

            {/* 对比用 B 球（钛金/琥珀高光） */}
            <radialGradient id="amberBallGrad" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="38%" stopColor="#F59E0B" />
              <stop offset="85%" stopColor="#92400E" />
              <stop offset="100%" stopColor="#451A03" />
            </radialGradient>

            {/* 拉丝金属斜槽渐变 */}
            <linearGradient id="brushedMetal" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={isDark ? '#94A3B8' : '#E2E8F0'} />
              <stop offset="50%" stopColor={isDark ? '#475569' : '#94A3B8'} />
              <stop offset="100%" stopColor={isDark ? '#64748B' : '#CBD5E1'} />
            </linearGradient>

            {/* 桦木背板边框渐变 */}
            <linearGradient id="woodBoard" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={isDark ? '#4A3828' : '#D9B99B'} />
              <stop offset="100%" stopColor={isDark ? '#34261B' : '#C29B75'} />
            </linearGradient>

            {/* 黄铜铅锤渐变 */}
            <linearGradient id="brassGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#B45309" />
              <stop offset="40%" stopColor="#FDE68A" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>

            {/* 坐标纸背景网格图案 */}
            <pattern id="minorGrid" width={sx * 0.05} height={sy * 0.05} patternUnits="userSpaceOnUse">
              <path
                d={`M ${sx * 0.05} 0 L 0 0 0 ${sy * 0.05}`}
                fill="none"
                stroke={gridMinor}
                strokeWidth="0.7"
              />
            </pattern>
            <pattern id="majorGrid" width={sx * 0.2} height={sy * 0.2} patternUnits="userSpaceOnUse">
              <rect width={sx * 0.2} height={sy * 0.2} fill="url(#minorGrid)" />
              <path
                d={`M ${sx * 0.2} 0 L 0 0 0 ${sy * 0.2}`}
                fill="none"
                stroke={gridMajor}
                strokeWidth="1.05"
              />
            </pattern>

            {/* 矢量箭头 Marker */}
            <marker id="arrowPrim" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={prim} />
            </marker>
            <marker id="arrowVx" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={vxCol} />
            </marker>
            <marker id="arrowVy" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={vyCol} />
            </marker>
            <marker id="arrowErr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill={errCol} />
            </marker>

            {/* 柔和阴影滤镜 */}
            <filter id="ballShadow" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="1.5" dy="3" stdDeviation="2.2" floodColor="#000" floodOpacity="0.28" />
            </filter>
          </defs>

          {/* 实验室背景基底 */}
          <rect x="0" y="0" width={VB_W} height={VB_H} fill={isDark ? '#0B111A' : '#F1F5F9'} />

          {/* 铁架台底座与立柱（右侧/左侧支撑结构） */}
          <g className="retort-stand">
            {/* 实验台面 */}
            <rect x="18" y={VB_H - 28} width={VB_W - 36} height="16" rx="4" fill={isDark ? '#1E293B' : '#CBD5E1'} />
            <line x1="18" y1={VB_H - 28} x2={VB_W - 18} y2={VB_H - 28} stroke={isDark ? '#334155' : '#94A3B8'} strokeWidth="1.5" />

            {/* 左侧立柱（支撑斜槽或对比装置） */}
            <rect x="74" y="42" width="12" height={VB_H - 70} rx="3" fill="url(#brushedMetal)" stroke={isDark ? '#334155' : '#64748B'} strokeWidth="1" />
            <rect x="46" y={VB_H - 36} width="72" height="10" rx="3" fill={isDark ? '#334155' : '#475569'} />
          </g>

          {/* 背板与坐标纸：当 vertical=false 时，整块背板绕原点 (PAPER_X0, PAPER_Y0) 真实偏斜 6° */}
          <g transform={`rotate(${boardAngleDeg}, ${PAPER_X0}, ${PAPER_Y0})`}>
            {/* 桦木外框 */}
            <rect
              x={PAPER_X0 - 14}
              y={PAPER_Y0 - 14}
              width={PAPER_W + 28}
              height={PAPER_H + 28}
              rx="6"
              fill="url(#woodBoard)"
              stroke={isDark ? '#5C4430' : '#A67C52'}
              strokeWidth="1.5"
            />

            {/* 坐标纸 */}
            <rect
              x={PAPER_X0}
              y={PAPER_Y0}
              width={PAPER_W}
              height={PAPER_H}
              fill={paperBg}
              stroke={isDark ? '#334155' : '#CBD5E1'}
              strokeWidth="1"
            />
            <rect x={PAPER_X0} y={PAPER_Y0} width={PAPER_W} height={PAPER_H} fill="url(#majorGrid)" />

            {/* 坐标轴 x & y（y 向下为正） */}
            <line x1={PAPER_X0} y1={PAPER_Y0} x2={PAPER_X0 + PAPER_W + 10} y2={PAPER_Y0} stroke={prim} strokeWidth="2" markerEnd="url(#arrowPrim)" />
            <line x1={PAPER_X0} y1={PAPER_Y0} x2={PAPER_X0} y2={PAPER_Y0 + PAPER_H + 10} stroke={prim} strokeWidth="2" markerEnd="url(#arrowPrim)" />

            {/* x 轴刻度 */}
            {[0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4].map((xv) => (
              <g key={`xt-${xv}`} transform={`translate(${toX(xv)}, ${PAPER_Y0})`}>
                <line y1="-4" y2="4" stroke={prim} strokeWidth="1.2" />
                <text y="-8" textAnchor="middle" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill={muted}>
                  {xv.toFixed(1)}
                </text>
              </g>
            ))}
            <text x={PAPER_X0 + PAPER_W + 16} y={PAPER_Y0 + 4} fontSize="12" fontWeight="600" fill={prim}>
              x / m
            </text>

            {/* y 轴刻度 */}
            {[0.2, 0.4, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 1.8].map((yv) => (
              <g key={`yt-${yv}`} transform={`translate(${PAPER_X0}, ${toY(yv)})`}>
                <line x1="-4" x2="4" stroke={prim} strokeWidth="1.2" />
                <text x="-8" y="3.5" textAnchor="end" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill={muted}>
                  {yv.toFixed(1)}
                </text>
              </g>
            ))}
            <text x={PAPER_X0 - 8} y={PAPER_Y0 + PAPER_H + 22} textAnchor="end" fontSize="12" fontWeight="600" fill={prim}>
              y / m
            </text>

            {/* 原点球心投影 O 与槽口端点 O' 示差 */}
            <g transform={`translate(${PAPER_X0}, ${PAPER_Y0})`}>
              <circle cx="0" cy="0" r={c.centerOrigin ? 5 : 4} fill="none" stroke={c.centerOrigin ? prim : errCol} strokeWidth="1.4" strokeDasharray="2 2" />
              <text x="-10" y="-8" textAnchor="end" fontSize="11.5" fontWeight="700" fill={c.centerOrigin ? prim : errCol}>
                {c.centerOrigin ? 'O (球心投影)' : "O' (槽口端点 · 偏置)"}
              </text>
              {!c.centerOrigin && (
                <g>
                  <circle cx={toX(0.042) - PAPER_X0} cy={toY(0.042) - PAPER_Y0} r="4.5" fill="none" stroke={okCol} strokeWidth="1.3" />
                  <line x1="0" y1="0" x2={toX(0.042) - PAPER_X0} y2={toY(0.042) - PAPER_Y0} stroke={errCol} strokeWidth="1.3" />
                </g>
              )}
            </g>

            {/* 若 sameSpot=false：绘制多试次不同初速度对应的抛物线族，直观解释散点来源 */}
            {!c.sameSpot &&
              S.trialPaths.map((tp, idx) => (
                <path
                  key={`tp-${idx}`}
                  d={tp.map((q, j) => `${j === 0 ? 'M' : 'L'} ${toX(q.x).toFixed(1)} ${toY(q.y).toFixed(1)}`).join(' ')}
                  fill="none"
                  stroke={errCol}
                  strokeWidth="1"
                  strokeDasharray="3 4"
                  opacity="0.32"
                />
              ))}

            {/* 主轨迹平滑曲线 */}
            {/* 球还在斜槽上时先不把整条抛物线描出来，随飞出过程渐显 */}
            <path
              d={mainPathD}
              fill="none"
              stroke={S.valid ? prim : errCol}
              strokeWidth="2.6"
              strokeLinecap="round"
              opacity={rolling ? 0.28 : 1}
            />

            {/* 上仰斜抛最高点标记 */}
            {S.apex && S.apex.y < 0.05 && (
              <g transform={`translate(${toX(S.apex.x)}, ${toY(S.apex.y)})`}>
                <circle r="4" fill={errCol} />
                <text y="-9" textAnchor="middle" fontSize="10.5" fontWeight="600" fill={errCol}>
                  斜抛最高点
                </text>
              </g>
            )}

            {/* 对比法基准落地面（高度 H = S.boardHeight） */}
            {a === 'compare' && (
              <g>
                <line
                  x1={PAPER_X0 - 70}
                  y1={toY(S.boardHeight)}
                  x2={PAPER_X0 + PAPER_W}
                  y2={toY(S.boardHeight)}
                  stroke={isDark ? '#64748B' : '#475569'}
                  strokeWidth="2.5"
                />
                {/* 高度 H 双向标尺 */}
                <line
                  x1={PAPER_X0 + PAPER_W - 26}
                  y1={PAPER_Y0}
                  x2={PAPER_X0 + PAPER_W - 26}
                  y2={toY(S.boardHeight)}
                  stroke={prim}
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
                <text
                  x={PAPER_X0 + PAPER_W - 32}
                  y={(PAPER_Y0 + toY(S.boardHeight)) / 2}
                  textAnchor="end"
                  fontSize="11"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                  fill={prim}
                >
                  H = {S.boardHeight.toFixed(2)} m
                </text>
              </g>
            )}

            {/* 等时间间隔 y, 4y, 9y 投影线（chute 模式） */}
            {a === 'chute' &&
              !rolling &&
              S.valid &&
              S.equal.slice(0, 3).map((ep) => (
                <g key={`eq-${ep.n}`}>
                  <line
                    x1={PAPER_X0}
                    y1={toY(ep.y)}
                    x2={toX(ep.x)}
                    y2={toY(ep.y)}
                    stroke={okCol}
                    strokeWidth="1.1"
                    strokeDasharray="3 3"
                    opacity="0.7"
                  />
                  <line
                    x1={toX(ep.x)}
                    y1={PAPER_Y0}
                    x2={toX(ep.x)}
                    y2={toY(ep.y)}
                    stroke={vxCol}
                    strokeWidth="1"
                    strokeDasharray="2 3"
                    opacity="0.5"
                  />
                  <circle cx={toX(ep.x)} cy={toY(ep.y)} r="3.8" fill={okCol} stroke={paperBg} strokeWidth="1.2" />
                  <text
                    x={PAPER_X0 + 8}
                    y={toY(ep.y) - 4}
                    fontSize="10"
                    fontFamily="IBM Plex Mono, monospace"
                    fill={okCol}
                    fontWeight="600"
                  >
                    t={ep.n}T ({ep.ratioY}y₁)
                  </text>
                </g>
              ))}

            {/* 倾斜挡板 N 与碳粉印迹（chute 模式） */}
            {a === 'chute' && (
              <g>
                {/* 手动放球记录的复写印迹点 */}
                {recordedMarks.map((rm) => (
                  <g key={`rm-${rm.id}`} transform={`translate(${toX(rm.x)}, ${toY(rm.y)})`}>
                    <circle r="4.8" fill={rm.valid ? '#1D4ED8' : errCol} opacity="0.88" />
                    <circle r="2" fill="#FFFFFF" />
                  </g>
                ))}

                {/* 可拖拽的倾斜挡板 N 机械组件 */}
                {(() => {
                  const plateX1 = S.stopHit ? Math.max(0.15, S.stopHit.x - 0.16) : 0.45;
                  const plateX2 = plateX1 + 0.34;
                  const y1 = params.stopY + 0.18 * (plateX1 - 0.65);
                  const y2 = params.stopY + 0.18 * (plateX2 - 0.65);
                  const px1 = toX(plateX1);
                  const py1 = toY(y1);
                  const px2 = toX(plateX2);
                  const py2 = toY(y2);
                  return (
                    <g
                      style={{ cursor: 'ns-resize' }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        (e.target as Element).setPointerCapture?.(e.pointerId);
                        setDraggingStop(true);
                      }}
                    >
                      {/* 挡板 N 本体与蓝色复写纸面 */}
                      <line x1={px1} y1={py1} x2={px2} y2={py2} stroke="#1D4ED8" strokeWidth="6" strokeLinecap="round" opacity="0.85" />
                      <line x1={px1} y1={py1 + 4} x2={px2} y2={py2 + 4} stroke={isDark ? '#94A3B8' : '#475569'} strokeWidth="4" strokeLinecap="round" />
                      {/* 预测落点圆环 */}
                      {S.stopHit && S.stopHit.valid && (
                        <circle
                          cx={toX(S.stopHit.x)}
                          cy={toY(S.stopHit.y)}
                          r="6.5"
                          fill="none"
                          stroke="#2563EB"
                          strokeWidth="1.6"
                          strokeDasharray="2 2"
                        />
                      )}
                      {/* 拖拽手柄标签 */}
                      <rect x={px2 + 6} y={py2 - 11} width="84" height="20" rx="4" fill={isDark ? '#1E293B' : '#FFFFFF'} stroke={prim} strokeWidth="1" />
                      <text x={px2 + 48} y={py2 + 2.5} textAnchor="middle" fontSize="10" fontWeight="600" fill={prim}>
                        挡板 N (上下拖)
                      </text>
                    </g>
                  );
                })()}
              </g>
            )}

            {/* 频闪曝光帧与交互标尺（flash 模式及通用等时点） */}
            {(a === 'flash' || (a === 'chute' && !rolling)) &&
              S.marks.map((m, idx) => {
                const mx = toX(m.x);
                const my = toY(m.y);
                const isSel = a === 'flash' && idx === activeIdx;
                return (
                  <g
                    key={`mk-${m.i}`}
                    style={{ cursor: a === 'flash' ? 'pointer' : 'default' }}
                    onMouseEnter={() => a === 'flash' && setHoverIdx(idx)}
                    onClick={() => a === 'flash' && setHoverIdx(idx)}
                  >
                    {a === 'flash' && (
                      <circle
                        cx={mx}
                        cy={my}
                        r={isSel ? 12 : 8.5}
                        fill={isSel ? 'rgba(2, 132, 199, 0.18)' : 'rgba(148, 163, 184, 0.12)'}
                        stroke={isSel ? prim : 'none'}
                        strokeWidth="1.4"
                      />
                    )}
                    <circle
                      cx={mx}
                      cy={my}
                      r={a === 'flash' ? 4.8 : 3.2}
                      fill={c.sameSpot && c.noFriction ? (a === 'flash' ? 'url(#chromeBallGrad)' : '#2563EB') : errCol}
                      stroke={paperBg}
                      strokeWidth="1"
                    />
                    {a === 'flash' && idx > 0 && idx <= 8 && (
                      <text x={mx + 8} y={my - 6} fontSize="9.5" fontFamily="IBM Plex Mono, monospace" fill={muted}>
                        P{idx}
                      </text>
                    )}
                  </g>
                );
              })}

            {/* 频闪选中点 Δx / Δy 卡尺标注 */}
            {a === 'flash' && activeMark && prevMark && (
              <g>
                {/* Δx 水平标尺 */}
                <line
                  x1={toX(prevMark.x)}
                  y1={toY(prevMark.y)}
                  x2={toX(activeMark.x)}
                  y2={toY(prevMark.y)}
                  stroke={vxCol}
                  strokeWidth="1.6"
                  strokeDasharray="3 2"
                />
                <text
                  x={(toX(prevMark.x) + toX(activeMark.x)) / 2}
                  y={toY(prevMark.y) - 6}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                  fill={vxCol}
                >
                  Δx={activeMark.dx.toFixed(3)}m
                </text>
                {/* Δy 竖直标尺 */}
                <line
                  x1={toX(activeMark.x)}
                  y1={toY(prevMark.y)}
                  x2={toX(activeMark.x)}
                  y2={toY(activeMark.y)}
                  stroke={vyCol}
                  strokeWidth="1.6"
                  strokeDasharray="3 2"
                />
                <text
                  x={toX(activeMark.x) + 8}
                  y={(toY(prevMark.y) + toY(activeMark.y)) / 2 + 3}
                  fontSize="10.5"
                  fontFamily="IBM Plex Mono, monospace"
                  fontWeight="600"
                  fill={vyCol}
                >
                  Δy={activeMark.dy.toFixed(3)}m
                </text>
              </g>
            )}
          </g>

          {/* 铅垂线（始终保持真实竖直！当背板倾斜时，铅垂线与背板边缘明显分离，直观示错） */}
          <g>
            <line
              x1={PAPER_X0 + PAPER_W + 28}
              y1={PAPER_Y0 - 8}
              x2={PAPER_X0 + PAPER_W + 28}
              y2={PAPER_Y0 + PAPER_H - 18}
              stroke={isDark ? '#FDE68A' : '#92400E'}
              strokeWidth="1.4"
            />
            <polygon
              points={`${PAPER_X0 + PAPER_W + 20},${PAPER_Y0 + PAPER_H - 18} ${PAPER_X0 + PAPER_W + 36},${PAPER_Y0 + PAPER_H - 18} ${PAPER_X0 + PAPER_W + 28},${PAPER_Y0 + PAPER_H + 2}`}
              fill="url(#brassGrad)"
              stroke="#78350F"
              strokeWidth="0.8"
            />
            <text x={PAPER_X0 + PAPER_W + 28} y={PAPER_Y0 - 14} textAnchor="middle" fontSize="10.5" fontWeight="600" fill={c.vertical ? muted : errCol}>
              {c.vertical ? '铅垂线 (已校准)' : '偏离 6°!'}
            </text>
          </g>

          {/* 装置 1：高精度矢量斜槽 M + 释放点 + 水平气泡仪 */}
          {a === 'chute' && (
            <g>
              {/* 斜槽固定夹具 */}
              <rect x="70" y={PAPER_Y0 - 10} width="54" height="10" rx="2" fill={isDark ? '#475569' : '#64748B'} />
              <rect x="195" y={PAPER_Y0 - 4} width="26" height="10" rx="2" fill={isDark ? '#475569' : '#64748B'} />

              {/* 斜槽外轨与内槽（含随 tiltDeg 动态偏转的末端直线段） */}
              <path
                d={CHUTE_D}
                fill="none"
                stroke="url(#brushedMetal)"
                strokeWidth="14"
                strokeLinecap="round"
              />
              <path
                d={CHUTE_D}
                fill="none"
                stroke={isDark ? '#1E293B' : '#475569'}
                strokeWidth="6"
                strokeLinecap="round"
              />

              {/* 末端调平段（随 S.tilt 绕槽口左侧枢纽转动） */}
              <g transform={`rotate(${-S.tilt}, ${PAPER_X0 - 38}, ${PAPER_Y0})`}>
                <rect x={PAPER_X0 - 38} y={PAPER_Y0 - 7} width="38" height="14" rx="2" fill="url(#brushedMetal)" stroke={c.level ? prim : errCol} strokeWidth="1.2" />
                <line x1={PAPER_X0 - 38} y1={PAPER_Y0} x2={PAPER_X0} y2={PAPER_Y0} stroke={isDark ? '#0F172A' : '#334155'} strokeWidth="2" />
              </g>

              {/* 释放高度指示标尺：释放点严格落在斜槽球心轨迹上 */}
              <line x1={releasePt.x} y1={releasePt.y} x2={PAPER_X0 - 38} y2={releasePt.y} stroke={prim} strokeWidth="1" strokeDasharray="3 3" opacity="0.65" />
              <line x1={PAPER_X0 - 38} y1={releasePt.y} x2={PAPER_X0 - 38} y2={PAPER_Y0} stroke={prim} strokeWidth="1.2" />
              <text x={PAPER_X0 - 72} y={(releasePt.y + PAPER_Y0) / 2} textAnchor="end" fontSize="10" fontFamily="IBM Plex Mono, monospace" fill={prim} fontWeight="600">
                h={params.release.toFixed(2)}m
              </text>
              <circle cx={releasePt.x} cy={releasePt.y} r="3" fill={prim} opacity="0.8" />
              {rolling && (
                <g>
                  <text x={CHUTE_P0.x + 6} y={CHUTE_P0.y - 10} fontSize="11" fontWeight="700" fill={prim}>
                    沿斜槽由静止滚下
                  </text>
                </g>
              )}

              {/* 末端倾角指示器 */}
              <g transform={`translate(${PAPER_X0 - 52}, ${PAPER_Y0 + 70})`}>
                <rect x="-56" y="-12" width="112" height="22" rx="4" fill={isDark ? '#1E293B' : '#FFFFFF'} stroke={c.level ? okCol : errCol} strokeWidth="1.2" />
                <text x="0" y="3" textAnchor="middle" fontSize="10.5" fontWeight="600" fill={c.level ? okCol : errCol}>
                  {c.level ? '末端水平 θ = 0°' : `末端倾角 θ = ${S.tilt > 0 ? '+' : ''}${S.tilt}°`}
                </text>
              </g>
            </g>
          )}

          {/* 装置 2：三脚架频闪照相机与同步脉冲光环 */}
          {a === 'flash' && (
            <g transform={`translate(115, ${PAPER_Y0 + 130})`}>
              {/* 相机机身与多环光学镜头 */}
              <rect x="-32" y="-22" width="54" height="38" rx="6" fill={isDark ? '#334155' : '#1E293B'} stroke="#64748B" strokeWidth="1.2" />
              <rect x="22" y="-14" width="16" height="22" rx="2" fill="url(#brushedMetal)" />
              <ellipse cx="38" cy="-3" rx="4" ry="10" fill="#38BDF8" opacity="0.65" />
              {/* 顶部氙灯频闪管 */}
              <rect x="-18" y="-34" width="26" height="10" rx="3" fill={isDark ? '#475569' : '#334155'} />
              <rect x="-13" y="-32" width="16" height="6" rx="2" fill="#FDE047" opacity={0.45 + 0.55 * Math.abs(Math.sin((S.kinematics.t / params.T) * Math.PI))} />
              {/* 闪光视锥 */}
              <polygon points="40,-3 115,-85 115,105" fill="#38BDF8" opacity="0.06" />
              <text x="-5" y="34" textAnchor="middle" fontSize="10.5" fontWeight="600" fill={ink}>
                频闪相机 (T={params.T.toFixed(2)}s)
              </text>
            </g>
          )}

          {/* 装置 3：弹性金属片 + 转动木柄小锤 + 自由落体 B 球 */}
          {a === 'compare' && (
            <g>
              {/* 金属支架座 */}
              <rect x={PAPER_X0 - 95} y={PAPER_Y0 - 16} width="95" height="14" rx="2" fill="url(#brushedMetal)" />
              {/* 弹性金属片（受击产生弹性形变） */}
              <path
                d={`M ${PAPER_X0 - 38} ${PAPER_Y0 - 52} Q ${PAPER_X0 - 38 + springFlex} ${PAPER_Y0 - 24} ${PAPER_X0 - 38} ${PAPER_Y0 + 6}`}
                fill="none"
                stroke="#94A3B8"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              {/* 转动木柄小锤 */}
              <g transform={`rotate(${hammerSwingDeg}, ${PAPER_X0 - 82}, ${PAPER_Y0 - 8})`}>
                <line x1={PAPER_X0 - 82} y1={PAPER_Y0 - 8} x2={PAPER_X0 - 48} y2={PAPER_Y0 - 42} stroke="#B45309" strokeWidth="5" strokeLinecap="round" />
                <rect x={PAPER_X0 - 56} y={PAPER_Y0 - 52} width="22" height="14" rx="2" transform={`rotate(-45, ${PAPER_X0 - 45}, ${PAPER_Y0 - 45})`} fill="#475569" />
              </g>

              {/* B 球自由落体导轨与等时同步水平连线 */}
              <line x1={PAPER_X0 - 56} y1={PAPER_Y0} x2={PAPER_X0 - 56} y2={toY(S.boardHeight)} stroke={vyCol} strokeWidth="1.4" strokeDasharray="4 3" />
              {S.marks.slice(1, 5).map((m) => (
                <line
                  key={`sync-${m.i}`}
                  x1={PAPER_X0 - 56}
                  y1={toY(m.y)}
                  x2={toX(m.x)}
                  y2={toY(m.y)}
                  stroke={okCol}
                  strokeWidth="1"
                  strokeDasharray="2 3"
                  opacity="0.45"
                />
              ))}
              {/* 当前时刻 A-B 同步水平连线 */}
              <line x1={PAPER_X0 - 56} y1={curPy} x2={curPx} y2={curPy} stroke={okCol} strokeWidth="1.8" strokeDasharray="4 3" />
              {/* B 球本体 */}
              <circle cx={PAPER_X0 - 56} cy={curPy} r="7.5" fill="url(#amberBallGrad)" filter="url(#ballShadow)" />
              <text x={PAPER_X0 - 70} y={curPy + 4} textAnchor="end" fontSize="11" fontWeight="700" fill={vyCol}>
                B
              </text>
              {/* 落地冲击波圆环 */}
              {params.t > 0.96 && (
                <>
                  <ellipse cx={PAPER_X0 - 56} cy={toY(S.boardHeight)} rx="16" ry="4" fill="none" stroke={vyCol} strokeWidth="1.8" />
                  <ellipse cx={curPx} cy={toY(S.boardHeight)} rx="16" ry="4" fill="none" stroke={prim} strokeWidth="1.8" />
                </>
              )}
            </g>
          )}

          {/* 主运动钢球 A：先在斜槽上滚下，再从槽口飞出，之后才显示速度矢量分解 */}
          <g transform={`translate(${ballPt.x}, ${ballPt.y})`} data-ball-phase={rolling ? 'rolling' : 'flight'}>
            {showVectors && !rolling && (
              <g>
                {/* 速度合成虚线框 */}
                <line x1={vxLen} y1="0" x2={vxLen} y2={vyLen} stroke={muted} strokeWidth="1" strokeDasharray="3 2" opacity="0.65" />
                <line x1="0" y1={vyLen} x2={vxLen} y2={vyLen} stroke={muted} strokeWidth="1" strokeDasharray="3 2" opacity="0.65" />
                {/* vx 分量 */}
                <line x1="0" y1="0" x2={vxLen} y2="0" stroke={vxCol} strokeWidth="2.2" markerEnd="url(#arrowVx)" />
                <text x={vxLen + 6} y="-4" fontSize="10.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600" fill={vxCol}>
                  vₓ={k.vx.toFixed(2)}
                </text>
                {/* vy 分量 */}
                {Math.abs(vyLen) > 4 && (
                  <>
                    <line x1="0" y1="0" x2="0" y2={vyLen} stroke={vyCol} strokeWidth="2.2" markerEnd="url(#arrowVy)" />
                    <text x="6" y={vyLen + (vyLen >= 0 ? 11 : -5)} fontSize="10.5" fontFamily="IBM Plex Mono, monospace" fontWeight="600" fill={vyCol}>
                      vᵧ={k.vy.toFixed(2)}
                    </text>
                  </>
                )}
                {/* 合速度 v */}
                <line x1="0" y1="0" x2={vxLen} y2={vyLen} stroke={prim} strokeWidth="2.5" markerEnd="url(#arrowPrim)" />
              </g>
            )}
            <circle r="7.8" fill="url(#chromeBallGrad)" stroke={prim} strokeWidth="1.2" filter="url(#ballShadow)" />
            {a === 'compare' && (
              <text x="-12" y="-10" fontSize="11" fontWeight="700" fill={prim}>
                A
              </text>
            )}
          </g>
        </svg>
      </div>

      {/* 实时物理学公式与精度遥测条 */}
      <div className="exp-formula" data-exp-formula>
        <MathText text={`$t = ${k.t.toFixed(3)}\\,\\mathrm{s}$`} />
        <MathText text={`$x = ${k.px.toFixed(3)}\\,\\mathrm{m}$`} />
        <MathText text={`$y = ${k.py.toFixed(3)}\\,\\mathrm{m}$`} />
        <MathText text={`$v_x = ${k.vx.toFixed(2)}\\,\\mathrm{m/s}$`} />
        <MathText text={`$v_y = ${k.vy.toFixed(2)}\\,\\mathrm{m/s}$`} />
        <MathText text={`$\\Delta y_{\\text{实测}} = ${S.measuredDeltaY.toFixed(4)}\\,\\mathrm{m}$`} />
        <MathText text={`$g_{\\text{反演}} = ${S.gMeasured.toFixed(2)}\\,\\mathrm{m/s^2}$`} />
        <MathText text={`$R^2 = ${S.regression.rSquared.toFixed(4)}$`} />
      </div>

      {/* 同步动力学验证曲线图：v_x(t), v_y(t) 与 y - x² 线性回归 */}
      {showCharts && (
        <div className="exp-mini-charts">
          <div className="exp-mini-card">
            <div className="exp-mini-head">
              <span>分速度随时间变化</span>
              <span className="mono-num">
                vₓ={k.vx.toFixed(2)} · vᵧ={k.vy.toFixed(2)} m/s
              </span>
            </div>
            <svg viewBox="0 0 280 96" className="exp-mini-svg" aria-label="分速度与时间关系图">
              <line x1="32" y1="78" x2="266" y2="78" stroke={gridMajor} strokeWidth="1.2" />
              <line x1="32" y1="10" x2="32" y2="78" stroke={gridMajor} strokeWidth="1.2" />
              {/* vx 线 */}
              <polyline
                fill="none"
                stroke={vxCol}
                strokeWidth="2"
                points={S.marks
                  .map((m) => {
                    const px = 32 + (m.t / Math.max(S.duration, 0.01)) * 226;
                    const py = 78 - Math.min(62, (m.vx / 6.5) * 62);
                    return `${px.toFixed(1)},${py.toFixed(1)}`;
                  })
                  .join(' ')}
              />
              {/* vy 线 */}
              <polyline
                fill="none"
                stroke={vyCol}
                strokeWidth="2"
                points={S.marks
                  .map((m) => {
                    const px = 32 + (m.t / Math.max(S.duration, 0.01)) * 226;
                    const py = 78 - Math.max(0, Math.min(62, (m.vy / 6.5) * 62));
                    return `${px.toFixed(1)},${py.toFixed(1)}`;
                  })
                  .join(' ')}
              />
              {/* 当前时间游标 */}
              <line
                x1={32 + params.t * 226}
                y1="10"
                x2={32 + params.t * 226}
                y2="78"
                stroke={prim}
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <text x="38" y="20" fontSize="9.5" fill={vxCol} fontWeight="600">
                vₓ(t)
              </text>
              <text x="74" y="20" fontSize="9.5" fill={vyCol} fontWeight="600">
                vᵧ(t)
              </text>
              <text x="266" y="90" textAnchor="end" fontSize="9" fill={muted} fontFamily="IBM Plex Mono, monospace">
                t ({S.duration.toFixed(2)}s)
              </text>
            </svg>
          </div>

          <div className="exp-mini-card">
            <div className="exp-mini-head">
              <span>轨迹线性验证 (y - x²)</span>
              <span className="mono-num">
                v₀ 拟合={S.regression.fittedV0.toFixed(2)} m/s · R²={S.regression.rSquared.toFixed(3)}
              </span>
            </div>
            <svg viewBox="0 0 280 96" className="exp-mini-svg" aria-label="y 与 x 平方线性关系图">
              <line x1="32" y1="78" x2="266" y2="78" stroke={gridMajor} strokeWidth="1.2" />
              <line x1="32" y1="10" x2="32" y2="78" stroke={gridMajor} strokeWidth="1.2" />
              {/* 理想直线 */}
              <line
                x1="32"
                y1="78"
                x2="258"
                y2={Math.max(12, 78 - ((S.regression.slopeYX2 * maxX2) / maxY) * 62)}
                stroke={prim}
                strokeWidth="1.6"
                strokeDasharray="4 3"
              />
              {/* 实测数据点 */}
              {S.marks.map((m) => {
                const px = 32 + ((m.x * m.x) / maxX2) * 226;
                const py = 78 - Math.max(0, Math.min(64, (m.y / maxY) * 62));
                return (
                  <circle
                    key={`reg-${m.i}`}
                    cx={px}
                    cy={py}
                    r="3.2"
                    fill={S.valid ? okCol : errCol}
                  />
                );
              })}
              <text x="38" y="20" fontSize="9.5" fill={prim} fontWeight="600">
                y = (g/2v₀²)x²
              </text>
              <text x="266" y="90" textAnchor="end" fontSize="9" fill={muted} fontFamily="IBM Plex Mono, monospace">
                x² (m²)
              </text>
            </svg>
          </div>
        </div>
      )}
    </div>
  );
};
