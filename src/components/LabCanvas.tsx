import { useEffect, useRef } from 'react';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { riverState, ropeState, rodState, waxState, type LinkParams, type RiverParams, type WaxParams } from '../physics';
import {
  angleArc, arrow, axes, boat, cart, DockLabels, formula, halo, infoBand, LabelQueue,
  makeBand, noteBand, para, palette, pulley, rodRig, strobe, vectorCircle, type Ctx,
} from '../blackboard/draw';
import { enterProgress, MOTION } from '../blackboard/motion';

/** 2D 示意场景：蜡块 / 渡河 / 绳关联 / 杆关联。 */
export type Scene = 'wax' | 'river' | 'rope' | 'rod';

/** 显示选项：频闪位置 / 分运动 / 速度合成 / 数值 / 先预测。 */
export interface DisplayFlags { strobe: boolean; proj: boolean; vec: boolean; num: boolean; pred: boolean }
/** 默认只开两层，避免公式、投影、编号、矢量标签同时铺满画面；五个开关仍可手动全开。 */
export const DEFAULT_DISPLAY: DisplayFlags = { strobe: true, proj: false, vec: true, num: false, pred: false };

interface Props {
  scene: Scene;
  wax: WaxParams;
  river: RiverParams;
  link?: LinkParams;
  theme: M3ThemeTokens;
  display?: DisplayFlags;
  /** 一键临界构型：渡河显示矢量圆与切线、绳/杆显示关键角 */
  critical?: boolean;
  /** 分层练习的题图提示（在停靠标签列底部绘制角标） */
  figure?: string;
}

/**
 * 2D 黑板 / 示意模式
 * 分区：顶部信息条（公式与摘要）｜主体几何区（只画关系，右侧停靠标签列）｜底部提示条。
 * 矢量标签不再贴箭头端，改走 DockLabels 的引导线泊位；与 3D 视图共用 physics.ts。
 */
export const LabCanvas: React.FC<Props> = ({ scene, wax, river, link, theme, display, critical, figure }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const data = useRef({ scene, wax, river, link, theme, display, critical, figure });
  data.current = { scene, wax, river, link, theme, display, critical, figure };

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const anim = { scene: '', sceneAt: -1e9, figure: '', figureAt: -1e9 };
    const draw = () => {
      const { scene, wax, river, link, theme, display, critical, figure } = data.current;
      const now = performance.now();
      const fig = figure || '';
      if (scene !== anim.scene) { anim.scene = scene; anim.sceneAt = now; }
      if (fig !== anim.figure) { anim.figure = fig; anim.figureAt = now; }
      const box = cv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, box.width), h = Math.max(260, box.height);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      }
      const g: Ctx = ctx;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const pal = palette(theme);
      const band = makeBand(w, h);
      const D = display ?? DEFAULT_DISPLAY;
      const q = new LabelQueue(), dock = new DockLabels();
      g.clearRect(0, 0, w, h);
      g.fillStyle = pal.bg; g.fillRect(0, 0, w, h);

      // 主体区网格（信息条与提示条不再压网格）
      g.strokeStyle = pal.faint; g.lineWidth = 1; g.globalAlpha = .26;
      for (let x = 34; x < w; x += 40) { g.beginPath(); g.moveTo(x, band.top); g.lineTo(x, band.bottom); g.stroke(); }
      for (let y = band.top; y < band.bottom; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      g.globalAlpha = 1;
      infoBand(g, w, pal, band);

      const pad = 30;
      const A = (x0: number, y0: number, x1: number, y1: number, col: string, label?: string,
        o: { dash?: number[]; w?: number; size?: number } = {}) =>
        arrow(g, x0, y0, x1, y1, col, { w: o.w, dash: o.dash });

      if (scene === 'wax') {
        const s = waxState(wax);
        const L = wax.length;
        const ox = pad + 36, oy = band.bottom - 26;
        const sc = Math.min((band.dockLeft - ox - 90) / Math.max(L * 1.8, 1), (oy - band.top - 46) / Math.max(L, 1));
        const X = (v: number) => ox + v * sc, Y = (v: number) => oy - v * sc;
        axes(g, { x: ox, y: oy, w: band.dockLeft - ox - 26, h: oy - band.top - 34,
          x1: Math.round((band.dockLeft - ox - 26) / sc), y1: Math.round((oy - band.top - 34) / sc),
          xt: 2, yt: 2, xl: 'x / cm', yl: 'y / cm', pal });
        g.strokeStyle = pal.faint; g.lineWidth = 3;
        g.strokeRect(ox - 13, Y(L) - 12, 26, L * sc + 24);
        const tubeX = X(s.x);
        g.strokeStyle = pal.blue; g.globalAlpha = .55; g.lineWidth = 2.5;
        g.strokeRect(tubeX - 13, Y(L) - 12, 26, L * sc + 24); g.globalAlpha = 1;
        g.fillStyle = pal.plate; g.fillRect(ox - 30, oy + 2, band.dockLeft - ox + 30, 8);
        // 轨迹
        g.setLineDash([6, 6]); g.strokeStyle = pal.red; g.lineWidth = 2.6;
        g.beginPath(); g.moveTo(ox, oy); g.lineTo(X(s.x), Y(s.y)); g.stroke(); g.setLineDash([]);
        para(g, ox, oy, [s.x * sc, 0], [0, -s.y * sc], pal.faint);
        // 频闪点与分运动投影
        const pts = [];
        const total = Math.max(1, Math.floor(s.totalTime));
        for (let k = 1; k <= Math.min(total, 10); k++) {
          const tt = Math.min(k, s.totalTime);
          pts.push({ x: X(wax.vx * tt), y: Y(wax.vy * tt), ox, oy });
        }
        if (D.strobe) strobe(g, pts, pal, { proj: D.proj, num: D.num });
        if (D.proj) {
          g.setLineDash([4, 5]); g.strokeStyle = pal.orange; g.lineWidth = 1.5;
          g.beginPath(); g.moveTo(X(s.x), Y(s.y)); g.lineTo(X(s.x), oy); g.stroke();
          g.strokeStyle = pal.purple;
          g.beginPath(); g.moveTo(X(s.x), Y(s.y)); g.lineTo(ox, Y(s.y)); g.stroke(); g.setLineDash([]);
          dock.push('水平：匀速', X(s.x), oy, pal.orange);
          dock.push('竖直：匀速', ox, Y(s.y), pal.purple);
        }
        // 分速度 / 合速度：按主体区尺度舒展，不再挤在一点附近
        if (D.vec) {
          const k = Math.min(52, (oy - band.top) * .30 / Math.max(s.speed, 1));
          const ex = Math.min(band.dockLeft - 16, tubeX + wax.vx * k), ey = Y(s.y) - wax.vy * k;
          A(tubeX, Y(s.y), ex, Y(s.y), pal.blue);
          A(tubeX, Y(s.y), tubeX, ey, pal.cyan);
          A(tubeX, Y(s.y), ex, ey, pal.green, undefined, { w: 3.6 });
          para(g, tubeX, Y(s.y), [ex - tubeX, 0], [0, ey - Y(s.y)], pal.faint);
          dock.push('vₓ 水平分速度', ex, Y(s.y), pal.blue);
          dock.push('vᵧ 竖直分速度', tubeX, ey, pal.cyan);
          dock.push('v 合速度', ex, ey, pal.green);
        }
        g.fillStyle = pal.red; g.strokeStyle = pal.surface; g.lineWidth = 2;
        g.beginPath(); g.arc(tubeX, Y(s.y), 8, 0, Math.PI * 2); g.fill(); g.stroke();
        q.push('蜡块', tubeX + 12, Y(s.y) - 12, pal.fg, [1, -1], 12);
        if (D.num) {
          formula(g, 'v合 = @s{vₓ²+vᵧ²} = ' + s.speed.toFixed(2) + ' m/s', pad, 19, 16, pal.fg);
          formula(g, 'tanθ = @f{vᵧ}{vₓ}  ⇒  θ = ' + s.angleDeg.toFixed(0) + '°', pad, 42, 16, pal.fg);
        } else {
          halo(g, `合速度 ${s.speed.toFixed(2)} m/s · 夹角 ${s.angleDeg.toFixed(0)}°`, pad, 19, 13, pal.fg, 'left', pal.plate);
          halo(g, `t = ${s.now.toFixed(2)} s / ${s.totalTime.toFixed(2)} s`, pad, 42, 12.5, pal.muted, 'left', pal.plate);
        }
        noteBand(g, D.pred ? '先预测：合运动是直线还是曲线？' : '拖动滑块改变量 · 双击画面全屏',
          w, h, pal, band);

      } else if (scene === 'river') {
        const s = riverState(river);
        const top = band.top + 12, bottom = band.bottom - 16;
        const scale = (bottom - top) / Math.max(river.width, 1);
        const ox = Math.max(pad + 14, (band.dockLeft - pad) * .26);
        // 河水 + 水流纹（只在主体区）
        g.fillStyle = pal.blue; g.globalAlpha = .13; g.fillRect(0, top, w, bottom - top); g.globalAlpha = 1;
        g.strokeStyle = pal.blue; g.lineWidth = 2;
        for (const y of [top, bottom]) { g.beginPath(); g.moveTo(0, y); g.lineTo(band.dockLeft, y); g.stroke(); }
        g.globalAlpha = .26; g.lineWidth = 1.5;
        for (let y = top + 24; y < bottom; y += 34) {
          g.beginPath(); g.moveTo(0, y);
          for (let x = 0; x < band.dockLeft; x += 22) g.lineTo(x, y + ((x / 22) % 2 ? 3 : -3));
          g.stroke();
        }
        g.globalAlpha = 1;
        g.strokeStyle = pal.fg; g.lineWidth = 1.2;
        for (let x = 20; x < band.dockLeft; x += 40) {
          g.beginPath(); g.moveTo(x, top - 6); g.lineTo(x, top); g.moveTo(x, bottom); g.lineTo(x, bottom + 6); g.stroke();
        }
        if (w > 520) halo(g, 'd = ' + river.width + ' m', w - 12, 19, 12, pal.muted, 'right', pal.plate);
        // 轨迹、频闪：x 方向单独限幅，终点不进入停靠标签列
        const sx = scale * Math.min(1, (band.dockLeft - ox - 26) / Math.max(Math.abs(s.drift), 1));
        g.setLineDash([6, 6]); g.strokeStyle = pal.red; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(ox, bottom); g.lineTo(ox + s.px * sx, bottom - s.py * scale); g.stroke(); g.setLineDash([]);
        const pts = [];
        for (let k = 1; k <= 6; k++) {
          const f = k / 6;
          pts.push({ x: ox + s.px * sx * f, y: bottom - s.py * scale * f, ox, oy: bottom });
        }
        if (D.strobe) strobe(g, pts, pal, { proj: false, num: D.num });
        const bx = ox + s.px * sx, by = bottom - s.py * scale;
        boat(g, bx, by, Math.atan2(s.bx, s.by) * .35, Math.min(1, scale * 2.2), pal);
        // 矢量合成：长度按主体区高度缩放，标签全部停靠
        if (D.vec) {
          const vmax = Math.max(Math.abs(s.vx), Math.abs(s.vy), river.boatSpeed, river.current, 1);
          const k = Math.min(54, (bottom - top) * .32 / vmax);
          const ex = Math.min(band.dockLeft - 18, bx + s.vx * k), ey = by - s.vy * k;
          const e2x = Math.min(band.dockLeft - 18, bx + s.bx * k), e2y = by - s.by * k;
          const e3x = Math.min(band.dockLeft - 18, bx + river.current * k);
          if (D.proj) para(g, bx, by, [e2x - bx, e2y - by], [e3x - bx, 0], pal.faint);
          A(bx, by, ex, ey, pal.green, undefined, { w: 3.6 });
          A(bx, by, e2x, e2y, pal.blue, undefined, { dash: [7, 5] });
          A(bx, by, e3x, by, pal.cyan);
          dock.push('v 合（对地）', ex, ey, pal.green);
          dock.push('v 船（相对水）', e2x, e2y, pal.blue);
          dock.push('v 水（漂流）', e3x, by, pal.cyan);
          if (Math.abs(river.headingDeg) > 1) {
            angleArc(g, bx, by, Math.PI / 2, Math.PI / 2 - river.headingDeg * Math.PI / 180, 36, pal.purple);
            dock.push(`θ = ${Math.abs(river.headingDeg)}°`, bx + 30, by - 36, pal.purple);
          }
        }
        // 矢量圆 + 切线：放在主体右上空白，避开船与停靠列
        if (critical || (!s.canGoStraight && D.num)) {
          const r = Math.min(44, (bottom - top) * .24);
          const cx = Math.max(pad + r + 16, band.dockLeft - r - 34), cy = top + r + 22;
          vectorCircle(g, cx, cy, r, pal, { tangent: true });
          dock.push('v船 ⊥ v合（相切）', cx, cy - r, pal.cyan);
        }
        if (D.num) {
          formula(g, 't = @f{d}{v船·cosθ} = ' + s.time.toFixed(1) + ' s', pad, 19, 16, pal.fg);
          formula(g, 'x = v合·t = ' + s.drift.toFixed(1) + ' m', pad, 42, 16, pal.fg);
        } else {
          halo(g, `渡河 ${s.time.toFixed(1)} s · 漂移 ${s.drift.toFixed(1)} m`, pad, 19, 13, pal.fg, 'left', pal.plate);
          halo(g, `最短时间 ${s.minTime.toFixed(1)} s · 最短位移 ${s.minDistance.toFixed(1)} m`, pad, 42, 12.5, pal.muted, 'left', pal.plate);
        }
        noteBand(g, D.pred ? '先预测：船头朝哪里，位移最短？' : '矢量关系看停靠标签 · 双击画面全屏',
          w, h, pal, band);

      } else {
        // 关联速度示意
        const lp: LinkParams = link ?? { drive: 4, angleDeg: 35, t: 0 };
        const isRope = scene === 'rope';
        const s = isRope ? ropeState(lp) : rodState(lp);
        const ox = pad + (band.dockLeft - pad) * (isRope ? .30 : .36), oy = band.bottom - 32;
        const L = Math.min((band.dockLeft - pad) * .44, (band.bottom - band.top) * .48);
        halo(g, isRope ? '绳关联：分解物体的实际速度' : '杆关联：两端沿杆分量相等', pad, 19, 13, pal.fg, 'left', pal.plate);
        halo(g, isRope
          ? `v绳 = ${lp.drive.toFixed(1)} m/s · θ = ${lp.angleDeg}° ⇒ v物 = ${s.actual.toFixed(2)} m/s`
          : `vB = ${lp.drive.toFixed(1)} m/s · θ = ${lp.angleDeg}° ⇒ vA = ${s.actual.toFixed(2)} m/s`,
          pad, 42, 12.5, pal.muted, 'left', pal.plate);

        if (isRope) {
          const px = ox + L * Math.cos(s.rad), py = oy - L * Math.sin(s.rad);
          g.strokeStyle = pal.fg; g.lineWidth = 2;
          g.beginPath(); g.moveTo(0, oy); g.lineTo(band.dockLeft, oy); g.stroke();
          g.strokeStyle = pal.surface; g.lineWidth = 7;
          g.beginPath(); g.moveTo(ox, oy); g.lineTo(px, py); g.stroke();
          g.strokeStyle = pal.muted; g.lineWidth = 3;
          g.beginPath(); g.moveTo(ox, oy); g.lineTo(px, py); g.stroke();
          pulley(g, px, py, 13, pal);
          cart(g, ox - 14, oy - 2, .9, pal);
          angleArc(g, ox, oy, 0, s.rad, 48, pal.purple);
          dock.push(`θ = ${lp.angleDeg}°`, ox + 48, oy - 48, pal.purple);
          dock.push('绳（不可伸长）', (ox + px) / 2, (oy + py) / 2, pal.muted);
          if (D.vec) {
            const k = Math.min(40, L * .34 / Math.max(s.actual, 1));
            const ex = Math.max(pad + 8, ox - s.actual * k), ey = oy - s.along * k * s.sin;
            A(ox, oy, ex, oy, pal.green, undefined, { w: 3.6 });
            A(ox, oy, ox - s.along * k * s.cos, ey, pal.blue);
            A(ox, oy, ox - s.perp * k * s.sin, oy + s.perp * k * s.cos, pal.cyan, undefined, { dash: [6, 4] });
            para(g, ox, oy, [-s.along * k * s.cos, -s.along * k * s.sin], [-s.perp * k * s.sin, s.perp * k * s.cos], pal.faint);
            dock.push('v 物（实际）', ex, oy, pal.green);
            dock.push('v 沿 ＝ v 绳', ox - s.along * k * s.cos, ey, pal.blue);
            dock.push('v ⊥（转动）', ox - s.perp * k * s.sin, oy + s.perp * k * s.cos, pal.cyan);
          }
          if (D.num) formula(g, 'v物 = @f{v绳}{cosθ} = ' + s.actual.toFixed(2) + ' m/s', pad, 42, 15, pal.fg);
          if (critical) angleArc(g, ox, oy, 0, Math.PI / 4, 70, pal.gold);
        } else {
          const ax = ox, ay = oy - L * s.cos;
          const bx = ox + L * s.sin, by = oy;
          rodRig(g, ox, oy, L, pal, [ax, ay], [bx, by]);
          dock.push('A 球', ax, ay, pal.green);
          dock.push('B 球', bx, by, pal.blue);
          angleArc(g, bx, by, Math.PI, Math.PI - s.rad, 46, pal.purple);
          dock.push(`θ = ${lp.angleDeg}°`, bx - 46, by - 24, pal.purple);
          if (D.vec) {
            const k = Math.min(38, L * .30 / Math.max(s.actual, lp.drive, 1));
            const e1y = Math.min(band.bottom - 10, ay + s.actual * k);
            const e2x = Math.min(band.dockLeft - 18, bx + lp.drive * k);
            A(ax, ay, ax, e1y, pal.green, undefined, { w: 3.6 });
            A(bx, by, e2x, by, pal.blue);
            A(ax, ay, ax + s.along * k * s.sin, ay + s.along * k * s.cos, pal.cyan, undefined, { dash: [6, 4] });
            A(bx, by, bx - s.along * k * s.sin, by - s.along * k * s.cos, pal.cyan, undefined, { dash: [6, 4] });
            dock.push('vA', ax, e1y, pal.green);
            dock.push('vB', e2x, by, pal.blue);
            dock.push('沿杆分量相等', ax + s.along * k * s.sin, ay + s.along * k * s.cos, pal.cyan);
          }
          if (D.num) formula(g, 'vA = vB·tanθ = ' + s.actual.toFixed(2) + ' m/s', pad, 42, 15, pal.fg);
          if (critical) angleArc(g, bx, by, Math.PI, Math.PI - Math.PI / 4, 74, pal.gold);
        }
        noteBand(g, D.pred ? '先预测：哪个速度才是「合速度」？' : '沿绳（杆）分量相等 · 双击画面全屏',
          w, h, pal, band);
      }

      q.flush(g, w, h, band);
      dock.flush(g, w, pal, band);
      // 题图角标：停靠列底部，不压几何与提示条
      if (figure) {
        const e = reduce ? 1 : enterProgress(now - anim.figureAt, MOTION.medium);
        g.save(); g.globalAlpha = e;
        g.fillStyle = pal.plate; g.strokeStyle = pal.faint; g.lineWidth = 1;
        g.beginPath(); g.roundRect(band.dockLeft + 4, band.bottom - 34 + (1 - e) * 10, 112, 30, 9); g.fill(); g.stroke();
        g.fillStyle = pal.fg; g.font = '600 11px "WenQuanYi Micro Hei", system-ui, sans-serif';
        g.textAlign = 'center'; g.fillText('题图 · ' + figure.slice(0, 7), band.dockLeft + 60, band.bottom - 19 + (1 - e) * 10);
        g.restore();
      }
      // 场景切换：用底色做 320ms 淡入，节奏与 CSS 过渡同曲线
      const fade = reduce ? 0 : 1 - enterProgress(now - anim.sceneAt, MOTION.medium);
      if (fade > .001) {
        g.save(); g.globalAlpha = fade; g.fillStyle = pal.bg; g.fillRect(0, 0, w, h); g.restore();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="lab-canvas" data-scene={scene} aria-label="运动合成分解黑板演示画布" />;
};
