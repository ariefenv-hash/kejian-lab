import { useEffect, useRef } from 'react';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { riverState, ropeState, rodState, waxState, type LinkParams, type RiverParams, type WaxParams } from '../physics';
import {
  angleArc, arrow, axes, boat, cart, formula, halo, LabelQueue, para, palette,
  pulley, rodRig, strobe, vectorCircle, type Ctx,
} from '../blackboard/draw';
import { enterProgress, MOTION } from '../blackboard/motion';

/** 2D 示意场景：蜡块 / 渡河 / 绳关联 / 杆关联。 */
export type Scene = 'wax' | 'river' | 'rope' | 'rod';

/** 显示选项：频闪位置 / 分运动 / 速度合成 / 数值 / 先预测。 */
export interface DisplayFlags { strobe: boolean; proj: boolean; vec: boolean; num: boolean; pred: boolean }
export const DEFAULT_DISPLAY: DisplayFlags = { strobe: true, proj: true, vec: true, num: false, pred: false };

interface Props {
  scene: Scene;
  wax: WaxParams;
  river: RiverParams;
  link?: LinkParams;
  theme: M3ThemeTokens;
  display?: DisplayFlags;
  /** 一键临界构型：渡河显示矢量圆与切线、绳/杆显示关键角 */
  critical?: boolean;
  /** 分层练习的题图提示（在画布角落绘制小题图） */
  figure?: string;
}

/** 2D 黑板 / 示意模式：本站自绘的 Canvas 演示层，与 3D 虚拟实验共用 physics.ts 的同一组参数。 */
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
      g.clearRect(0, 0, w, h);
      g.fillStyle = pal.bg; g.fillRect(0, 0, w, h);
      // 下沿阴影，营造黑板/演示板的层次
      const grad = g.createLinearGradient(0, h - 40, 0, h);
      grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,.06)');
      g.fillStyle = grad; g.fillRect(0, h - 40, w, 40);

      const D = display ?? DEFAULT_DISPLAY;
      const q = new LabelQueue();
      const pad = 34;
      // 通用网格底纹
      g.strokeStyle = pal.faint; g.lineWidth = 1; g.globalAlpha = .32;
      for (let x = pad; x < w; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = pad; y < h; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      g.globalAlpha = 1;

      const A = (x0: number, y0: number, x1: number, y1: number, col: string, label?: string, o: { dash?: number[]; w?: number; size?: number } = {}) =>
        arrow(g, x0, y0, x1, y1, col, { label, q, size: o.size, dash: o.dash, w: o.w });

      if (scene === 'wax') {
        const s = waxState(wax);
        const L = wax.length;
        const ox = pad + 44, oy = h - pad - 36;
        const sc = Math.min((w - 2 * pad - 150) / Math.max(L * 1.8, 1), (h - 2 * pad - 90) / Math.max(L, 1));
        const X = (v: number) => ox + v * sc, Y = (v: number) => oy - v * sc;
        axes(g, { x: ox, y: oy, w: (w - ox - pad), h: oy - 58, x1: Math.round((w - ox - pad) / sc), y1: Math.round((oy - 58) / sc), xt: 2, yt: 2, xl: 'x / cm', yl: 'y / cm', pal });
        // 玻璃管（起始位置与当前位置）
        g.strokeStyle = pal.faint; g.lineWidth = 3;
        g.strokeRect(ox - 13, Y(L) - 12, 26, (L) * sc + 24);
        const tubeX = X(s.x);
        g.strokeStyle = pal.blue; g.globalAlpha = .55; g.lineWidth = 2.5;
        g.strokeRect(tubeX - 13, Y(L) - 12, 26, L * sc + 24); g.globalAlpha = 1;
        g.fillStyle = pal.plate; g.fillRect(ox - 30, oy + 2, w - ox - pad + 30, 8);
        // 轨迹
        g.setLineDash([6, 6]); g.strokeStyle = pal.red; g.lineWidth = 2.6;
        g.beginPath(); g.moveTo(ox, oy); g.lineTo(X(s.x), Y(s.y)); g.stroke(); g.setLineDash([]);
        // 分位移平行四边形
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
          q.push('水平：匀速', X(s.x), oy, pal.orange, [0, 1], 13);
          q.push('竖直：匀速', ox, Y(s.y), pal.purple, [1, -1], 13);
        }
        // 分速度 / 合速度
        if (D.vec) {
          const k = 30;
          A(tubeX, Y(s.y), tubeX + wax.vx * k, Y(s.y), pal.blue, 'vₓ');
          A(tubeX, Y(s.y), tubeX, Y(s.y) - wax.vy * k, pal.cyan, 'vᵧ');
          A(tubeX, Y(s.y), tubeX + wax.vx * k, Y(s.y) - wax.vy * k, pal.green, 'v 合', { w: 3.6 });
          para(g, tubeX, Y(s.y), [wax.vx * k, 0], [0, -wax.vy * k], pal.faint);
        }
        g.fillStyle = pal.red; g.strokeStyle = pal.surface; g.lineWidth = 2;
        g.beginPath(); g.arc(tubeX, Y(s.y), 9, 0, Math.PI * 2); g.fill(); g.stroke();
        halo(g, '蜡块', tubeX + 14, Y(s.y) - 12, 12, pal.fg, 'left', pal.plate);
        if (D.num) {
          formula(g, 'v合 = @s{vₓ²+vᵧ²} = ' + s.speed.toFixed(2) + ' m/s', pad, 24, 17, pal.fg);
          formula(g, 'tanθ = @f{vᵧ}{vₓ}  ⇒  θ = ' + s.angleDeg.toFixed(0) + '°', pad, 48, 17, pal.fg);
        } else {
          halo(g, `合速度 ${s.speed.toFixed(2)} m/s · 夹角 ${s.angleDeg.toFixed(0)}°`, pad, 22, 14, pal.fg, 'left', pal.plate);
        }
        halo(g, `t = ${s.now.toFixed(2)} s / ${s.totalTime.toFixed(2)} s`, pad, 44, 13, pal.muted, 'left', pal.plate);
        if (D.pred) halo(g, '先预测：合运动是直线还是曲线？', pad, h - 18, 13, pal.gold, 'left', pal.plate);

      } else if (scene === 'river') {
        const s = riverState(river);
        const top = 62, bottom = h - pad - 30;
        const scale = (bottom - top) / Math.max(river.width, 1);
        const ox = w * .30;
        // 河水 + 水流纹
        g.fillStyle = pal.blue; g.globalAlpha = .14; g.fillRect(0, top, w, bottom - top); g.globalAlpha = 1;
        g.strokeStyle = pal.blue; g.lineWidth = 2;
        for (const y of [top, bottom]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
        g.globalAlpha = .3; g.lineWidth = 1.5;
        for (let y = top + 24; y < bottom; y += 34) {
          g.beginPath(); g.moveTo(0, y);
          for (let x = 0; x < w; x += 22) g.lineTo(x, y + ((x / 22) % 2 ? 3 : -3));
          g.stroke();
        }
        g.globalAlpha = 1;
        // 两岸刻度
        g.strokeStyle = pal.fg; g.lineWidth = 1.2;
        for (let x = 20; x < w; x += 40) {
          g.beginPath(); g.moveTo(x, top - 6); g.lineTo(x, top); g.moveTo(x, bottom); g.lineTo(x, bottom + 6); g.stroke();
        }
        halo(g, '河宽 d = ' + river.width + ' m', w - pad, top - 16, 12, pal.muted, 'right', pal.plate);
        // 频闪 + 轨迹
        g.setLineDash([6, 6]); g.strokeStyle = pal.red; g.lineWidth = 2.4;
        g.beginPath(); g.moveTo(ox, bottom); g.lineTo(ox + s.px * scale, bottom - s.py * scale); g.stroke(); g.setLineDash([]);
        const pts = [];
        for (let k = 1; k <= 6; k++) {
          const f = k / 6;
          pts.push({ x: ox + s.px * scale * f, y: bottom - s.py * scale * f, ox, oy: bottom });
        }
        if (D.strobe) strobe(g, pts, pal, { proj: false, num: D.num });
        const bx = ox + s.px * scale, by = bottom - s.py * scale;
        boat(g, bx, by, Math.atan2(s.bx, s.by) * .35, Math.min(1.1, scale * 2.4), pal);
        // 矢量合成（平行四边形）
        if (D.vec) {
          const k = scale * 3.0;
          if (D.proj) para(g, bx, by, [s.bx * k, -s.by * k], [river.current * k, 0], pal.faint);
          A(bx, by, bx + s.vx * k, by - s.vy * k, pal.green, 'v 合', { w: 3.6 });
          A(bx, by, bx + s.bx * k, by - s.by * k, pal.blue, 'v 船', { dash: [7, 5] });
          A(bx, by, bx + river.current * k, by, pal.cyan, 'v 水');
          angleArc(g, bx, by, Math.PI / 2, Math.PI / 2 - river.headingDeg * Math.PI / 180, 34, pal.purple, `θ = ${Math.abs(river.headingDeg)}°`);
        }
        // 矢量圆 + 切线（v船 < v水 的最短位移判据）
        if (critical || (!s.canGoStraight && D.num)) {
          const r = Math.min(56, (bottom - top) * .3);
          vectorCircle(g, w - pad - r - 24, top + r + 34, r, pal, { tangent: true, label: 'v船 ⊥ v合' });
        }
        if (D.num) {
          formula(g, 't = @f{d}{v船·cosθ} = ' + s.time.toFixed(1) + ' s', pad, 20, 16, pal.fg);
          formula(g, 'x = v合·t = ' + s.drift.toFixed(1) + ' m', pad, 42, 16, pal.fg);
        } else {
          halo(g, `渡河 ${s.time.toFixed(1)} s · 漂移 ${s.drift.toFixed(1)} m · 航程 ${s.distance.toFixed(1)} m`, pad, 20, 14, pal.fg, 'left', pal.plate);
          halo(g, `最短时间 ${s.minTime.toFixed(1)} s · 最短位移 ${s.minDistance.toFixed(1)} m`, pad, 42, 13, pal.muted, 'left', pal.plate);
        }
        if (D.pred) halo(g, '先预测：船头朝哪里，位移最短？', pad, h - 14, 13, pal.gold, 'left', pal.plate);

      } else {
        // 关联速度示意
        const lp: LinkParams = link ?? { drive: 4, angleDeg: 35, t: 0 };
        const isRope = scene === 'rope';
        const s = isRope ? ropeState(lp) : rodState(lp);
        const ox = w * (isRope ? .34 : .40), oy = h * .62;
        const L = Math.min(w * .42, h * .56);
        halo(g, isRope ? '绳关联：分解物体的实际速度' : '杆关联：两端沿杆分量相等', pad, 22, 14, pal.fg, 'left', pal.plate);
        halo(g, isRope
          ? `v绳 = ${lp.drive.toFixed(1)} m/s · θ = ${lp.angleDeg}° ⇒ v物 = ${s.actual.toFixed(2)} m/s`
          : `vB = ${lp.drive.toFixed(1)} m/s · θ = ${lp.angleDeg}° ⇒ vA = ${s.actual.toFixed(2)} m/s`, pad, 44, 13, pal.muted, 'left', pal.plate);

        if (isRope) {
          const px = ox + L * Math.cos(s.rad), py = oy - L * Math.sin(s.rad);
          g.strokeStyle = pal.fg; g.lineWidth = 2;
          g.beginPath(); g.moveTo(0, oy); g.lineTo(w, oy); g.stroke();
          g.strokeStyle = pal.surface; g.lineWidth = 7;
          g.beginPath(); g.moveTo(ox, oy); g.lineTo(px, py); g.stroke();
          g.strokeStyle = pal.muted; g.lineWidth = 3;
          g.beginPath(); g.moveTo(ox, oy); g.lineTo(px, py); g.stroke();
          pulley(g, px, py, 13, pal);
          cart(g, ox - 14, oy - 2, .9, pal);
          angleArc(g, ox, oy, 0, s.rad, 48, pal.purple, `θ = ${lp.angleDeg}°`);
          q.push('绳（不可伸长）', (ox + px) / 2, (oy + py) / 2 - 14, pal.muted, [0, -1], 12);
          if (D.vec) {
            const k = 26;
            A(ox, oy, ox - s.actual * k, oy, pal.green, 'v 物（实际）', { w: 3.6 });
            A(ox, oy, ox - s.along * k * s.cos, oy - s.along * k * s.sin, pal.blue, 'v 沿 ＝ v 绳');
            A(ox, oy, ox - s.perp * k * s.sin, oy + s.perp * k * s.cos, pal.cyan, 'v ⊥（转动）', { dash: [6, 4] });
            para(g, ox, oy, [-s.along * k * s.cos, -s.along * k * s.sin], [-s.perp * k * s.sin, s.perp * k * s.cos], pal.faint);
          }
          if (D.num) formula(g, 'v物 = @f{v绳}{cosθ} = ' + s.actual.toFixed(2) + ' m/s', pad, h - 46, 16, pal.fg);
          else halo(g, 'v沿 = v物·cosθ = v绳', pad, h - 44, 13, pal.fg, 'left', pal.plate);
          if (critical) angleArc(g, ox, oy, 0, Math.PI / 4, 70, pal.gold, '临界 45°');
        } else {
          const ax = ox, ay = oy - L * s.cos;
          const bx = ox + L * s.sin, by = oy;
          rodRig(g, ox, oy, L, pal, [ax, ay], [bx, by]);
          q.push('A', ax - 18, ay - 8, pal.green, [-1, -1], 14);
          q.push('B', bx + 16, by - 8, pal.blue, [1, -1], 14);
          angleArc(g, bx, by, Math.PI, Math.PI - s.rad, 46, pal.purple, `θ = ${lp.angleDeg}°`);
          if (D.vec) {
            const k = 22;
            A(ax, ay, ax, ay + s.actual * k, pal.green, 'vA', { w: 3.6 });
            A(bx, by, bx + lp.drive * k, by, pal.blue, 'vB');
            // 沿杆分量相等
            A(ax, ay, ax + s.along * k * s.sin, ay + s.along * k * s.cos, pal.cyan, 'vA 沿杆', { dash: [6, 4] });
            A(bx, by, bx - s.along * k * s.sin, by - s.along * k * s.cos, pal.cyan, 'vB 沿杆', { dash: [6, 4] });
          }
          if (D.num) formula(g, 'vA·cosθ = vB·sinθ  ⇒  vA = vB·tanθ = ' + s.actual.toFixed(2), pad, h - 46, 16, pal.fg);
          else halo(g, 'vA·cosθ = vB·sinθ  ⇒  vA = vB·tanθ', pad, h - 44, 13, pal.fg, 'left', pal.plate);
          if (critical) angleArc(g, bx, by, Math.PI, Math.PI - Math.PI / 4, 74, pal.gold, '临界 45°');
        }
        if (D.pred) halo(g, '先预测：哪个速度才是「合速度」？', pad, h - 18, 13, pal.gold, 'left', pal.plate);
      }

      q.flush(g, w, h);
      // 题图角标（分层练习时画布跟随题目）
      if (figure) {
        const e = reduce ? 1 : enterProgress(now - anim.figureAt, MOTION.medium);
        g.save();
        g.globalAlpha = e;
        g.fillStyle = pal.plate; g.strokeStyle = pal.faint; g.lineWidth = 1;
        g.beginPath(); g.roundRect(w - 172, h - 46 + (1 - e) * 10, 160, 34, 10); g.fill(); g.stroke();
        g.fillStyle = pal.fg; g.font = '600 12px "WenQuanYi Micro Hei", system-ui, sans-serif';
        g.textAlign = 'center'; g.fillText('题图：' + figure.slice(0, 12), w - 92, h - 24 + (1 - e) * 10);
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
