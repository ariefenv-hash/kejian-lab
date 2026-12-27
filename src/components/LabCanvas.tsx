import { useEffect, useMemo, useRef } from 'react';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { riverState, ropeState, rodState, waxState, type LinkParams, type RiverParams, type WaxParams } from '../physics';
import {
  angleArc, arrow, axes, boat, cart, DockLabels, DockPanel, halo, infoBand, LabelQueue,
  makeBand, noteBand, para, palette, pulley, rodRig, strobe, vectorCircle, type Ctx, type PanelRow,
} from '../blackboard/draw';
import { enterProgress, MOTION } from '../blackboard/motion';
import { latexHtml } from '../blackboard/mathText';
import { headingDeg, orient2D, SCENE_IDS, SCENE_SPECS } from '../sceneContract';

/** 2D 示意场景：蜡块 / 渡河 / 绳关联 / 杆关联。 */
export type Scene = import('../sceneContract').SceneId;

/** 显示选项：频闪位置 / 分运动 / 速度合成 / 数值 / 先预测。 */
export interface DisplayFlags { strobe: boolean; proj: boolean; vec: boolean; num: boolean; pred: boolean }
/** 默认只开「速度合成」一层：轨迹 + 矢量 + 轻量标签列；其余四层按需叠加，避免小画布拥挤。 */
export const DEFAULT_DISPLAY: DisplayFlags = { strobe: false, proj: false, vec: true, num: false, pred: false };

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
      const D = display ?? DEFAULT_DISPLAY;
      const active = Object.values(D).filter(Boolean).length;
      const full = active >= 3;
      const band = makeBand(w, h, active);
      const q = new LabelQueue(), dock = new DockLabels(), panel = new DockPanel();
      let strobePts = 0;
      /** 同一份文字信息：单层走轻量小字列，全开走结构化信息面板。 */
      const tag = (str: string, x: number, y: number, col: string, value?: string, group: PanelRow['group'] = '矢量') => {
        if (full) panel.add(group, str, value, col);
        else dock.push(str, x, y, col);
      };
      g.clearRect(0, 0, w, h);
      g.fillStyle = pal.bg; g.fillRect(0, 0, w, h);

      // 主体区不再铺满网格：原资料的疏朗来自纯色水面 + 稀疏虚线，靠留白而非纹理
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
        if (D.strobe) { strobe(g, pts, pal, { proj: D.proj, num: D.num }); strobePts = pts.length; }
        if (D.proj) {
          g.setLineDash([4, 5]); g.strokeStyle = pal.orange; g.lineWidth = 1.5;
          g.beginPath(); g.moveTo(X(s.x), Y(s.y)); g.lineTo(X(s.x), oy); g.stroke();
          g.strokeStyle = pal.purple;
          g.beginPath(); g.moveTo(X(s.x), Y(s.y)); g.lineTo(ox, Y(s.y)); g.stroke(); g.setLineDash([]);
          tag('水平：匀速', X(s.x), oy, pal.orange);
          tag('竖直：匀速', ox, Y(s.y), pal.purple);
        }
        // 分速度 / 合速度：按主体区尺度舒展，不再挤在一点附近
        if (D.vec) {
          const k = Math.min(52, (oy - band.top) * .30 / Math.max(s.speed, 1));
          const ex = Math.min(band.dockLeft - 16, tubeX + wax.vx * k), ey = Y(s.y) - wax.vy * k;
          A(tubeX, Y(s.y), ex, Y(s.y), pal.blue);
          A(tubeX, Y(s.y), tubeX, ey, pal.cyan);
          A(tubeX, Y(s.y), ex, ey, pal.green, undefined, { w: 3.6 });
          para(g, tubeX, Y(s.y), [ex - tubeX, 0], [0, ey - Y(s.y)], pal.faint);
          tag('$v_x$ 水平分速度', ex, Y(s.y), pal.blue);
          tag('$v_y$ 竖直分速度', tubeX, ey, pal.cyan);
          tag('$v_{\\text{合}}$ 速度', ex, ey, pal.green);
        }
        g.fillStyle = pal.red; g.strokeStyle = pal.surface; g.lineWidth = 2;
        g.beginPath(); g.arc(tubeX, Y(s.y), 8, 0, Math.PI * 2); g.fill(); g.stroke();
        q.push('蜡块', tubeX + 12, Y(s.y) - 12, pal.fg, [1, -1], 12);
        if (D.num) {
        } else {
          halo(g, `$\\text{合速度 } v_{\\text{合}}=${s.speed.toFixed(2)}\\,\\mathrm{m/s}\\quad\\theta=${s.angleDeg.toFixed(0)}^\\circ$`, pad, 19, 13, pal.fg, 'left', pal.plate);
          halo(g, `$t=${s.now.toFixed(2)}\\,\\mathrm{s} / ${s.totalTime.toFixed(2)}\\,\\mathrm{s}$`, pad, 42, 12.5, pal.muted, 'left', pal.plate);
        }
        if (full) {
          panel.add('读数', '水平分速度 $v_x$', `$${wax.vx.toFixed(2)}\\,\\mathrm{m/s}$`);
          panel.add('读数', '竖直分速度 $v_y$', `$${wax.vy.toFixed(2)}\\,\\mathrm{m/s}$`);
          panel.add('读数', '合速度 $v_{\\text{合}}$', `$${s.speed.toFixed(2)}\\,\\mathrm{m/s}$`);
          panel.add('读数', '合速度夹角 $\\theta$', `$${s.angleDeg.toFixed(0)}^\\circ$`);
          panel.add('读数', '运动时间 $t$', `$${s.totalTime.toFixed(2)}\\,\\mathrm{s}$`);
          panel.add('判据', '两个分运动', '等时 · 独立', pal.cyan);
          const vm = Math.max(s.speed, 1);
          panel.mini = { a: [wax.vx / vm, 0], b: [0, wax.vy / vm], c: [wax.vx / vm, wax.vy / vm] };
        }
        if (D.pred && !full) noteBand(g, '先预测：合运动是直线还是曲线？', w, h, pal, band);

      } else if (scene === 'river') {
        const s = riverState(river);
        const ox = Math.max(pad + 14, (band.dockLeft - pad) * .26);
        // 河带占满主体高度；漂移远大于河宽时只对横向做适度压缩，并在信息面板标注比例，
        // 与资料里「时间已压缩：画面 1 s 表示 6 s」同一处理：完整优先、比例诚实。
        const availH = band.bottom - 16 - (band.top + 12);
        const availW = band.dockLeft - ox - 26;
        const scale = availH / Math.max(river.width, 1);
        const sx = Math.min(scale, availW / Math.max(Math.abs(s.drift), 1));
        const xCompress = scale / Math.max(sx, .001);
        const top = band.top + 12, bottom = top + availH;
        // 河水 + 稀疏水平虚线（原资料式：纯色水面，不用满屏锯齿波纹）
        g.fillStyle = pal.blue; g.globalAlpha = .13; g.fillRect(0, top, w, bottom - top); g.globalAlpha = 1;
        g.strokeStyle = pal.blue; g.lineWidth = 2;
        for (const y of [top, bottom]) { g.beginPath(); g.moveTo(0, y); g.lineTo(band.dockLeft, y); g.stroke(); }
        g.globalAlpha = .24; g.lineWidth = 1.2; g.setLineDash([7, 9]);
        const rows = Math.max(3, Math.round((bottom - top) / 70));
        for (let i = 1; i <= rows; i++) {
          const y = top + i * (bottom - top) / (rows + 1);
          g.beginPath(); g.moveTo(0, y); g.lineTo(band.dockLeft, y); g.stroke();
        }
        g.setLineDash([]); g.globalAlpha = 1;
        // 两岸刻度（稀释到 80px 一组，只留短刻）
        g.strokeStyle = pal.fg; g.lineWidth = 1; g.globalAlpha = .6;
        for (let x = 40; x < band.dockLeft; x += 80) {
          g.beginPath(); g.moveTo(x, top - 5); g.lineTo(x, top); g.moveTo(x, bottom); g.lineTo(x, bottom + 5); g.stroke();
        }
        g.globalAlpha = 1;
        if (w > 520) halo(g, 'd = ' + river.width + ' m', w - 12, 19, 12, pal.muted, 'right', pal.plate);
        // 轨迹、频闪：与河带同一把等比尺，终点始终落在主体区
        g.strokeStyle = pal.red; g.lineWidth = 1.8;
        g.beginPath(); g.moveTo(ox, bottom); g.lineTo(ox + s.px * sx, bottom - s.py * scale); g.stroke();
        const pts = [];
        for (let k = 1; k <= 6; k++) {
          const f = k / 6;
          pts.push({ x: ox + s.px * sx * f, y: bottom - s.py * scale * f, ox, oy: bottom });
        }
        if (D.strobe) { strobe(g, pts, pal, { proj: D.proj, num: D.num }); strobePts = pts.length; }
        const bx = ox + s.px * sx, by = bottom - s.py * scale;
        // 船身姿态来自统一映射：正对对岸=竖直，向上游偏多少度就等比左倾多少度
        const boatAng = orient2D('river', s);
        boat(g, bx, by, boatAng, Math.min(1, scale * 2.2), pal);
        // 矢量合成：长度按主体区高度缩放，标签全部停靠
        if (D.vec) {
          const vmax = Math.max(Math.abs(s.vx), Math.abs(s.vy), river.boatSpeed, river.current, 1);
          const k = Math.min(64, (bottom - top) * .38 / vmax);
          const lim = band.dockLeft - 12;
          const ex = Math.min(lim, bx + s.vx * k), ey = by - s.vy * k;
          const e2x = Math.min(lim, bx + s.bx * k), e2y = by - s.by * k;
          const e3x = Math.min(lim, bx + river.current * k);
          if (D.proj) para(g, bx, by, [e2x - bx, e2y - by], [e3x - bx, 0], pal.faint);
          A(bx, by, ex, ey, pal.green, undefined, { w: 3.6 });
          A(bx, by, e2x, e2y, pal.blue, undefined, { dash: [7, 5] });
          A(bx, by, e3x, by, pal.cyan);
          tag('$v_{\\text{合}}$（对地）', ex, ey, pal.green, `$${Math.hypot(s.vx, s.vy).toFixed(2)}\\,\\mathrm{m/s}$`);
          tag('$v_{\\text{船}}$（相对水）', e2x, e2y, pal.blue, `$${river.boatSpeed.toFixed(1)}\\,\\mathrm{m/s}$`);
          tag('$v_{\\text{水}}$（漂流）', e3x, by, pal.cyan, `$${river.current.toFixed(1)}\\,\\mathrm{m/s}$`);
          if (Math.abs(river.headingDeg) > 1) {
            angleArc(g, bx, by, Math.PI / 2, Math.PI / 2 + headingDeg(s, 'river') * Math.PI / 180, 36, pal.purple);
            tag('船头偏角 $\\theta$', bx + 30, by - 36, pal.purple, `$${Math.abs(headingDeg(s, 'river')).toFixed(1)}^\\circ$`, '读数');
          }
        }
        // 矢量圆 + 切线：放在主体右上空白，避开船与停靠列
        if (critical || (!s.canGoStraight && D.num)) {
          const r = Math.min(44, (bottom - top) * .24);
          const cx = Math.min(pad + r + 30, band.dockLeft - r - 20), cy = top + r + 26;
          vectorCircle(g, cx, cy, r, pal, { tangent: true });
          tag('相切判据', cx, cy - r, pal.cyan, '$v_{\\text{船}}\\perp v_{\\text{合}}$', '判据');
        }
        if (D.num) {
          if (full) halo(g, `$\\text{河宽 } d=${river.width}\\,\\mathrm{m}\\quad t_{\\min}=${s.minTime.toFixed(1)}\\,\\mathrm{s}\\quad x_{\\min}=${s.minDistance.toFixed(1)}\\,\\mathrm{m}$`,
            pad, 64, 11.5, pal.muted, 'left', pal.plate);
        } else {
          halo(g, `$\\text{渡河 } t=${s.time.toFixed(1)}\\,\\mathrm{s}\\quad x=${s.drift.toFixed(1)}\\,\\mathrm{m}\\quad x_{\\min}=${s.minDistance.toFixed(1)}\\,\\mathrm{m}$`,
            pad, band.top - 12, 12.5, pal.fg, 'left', pal.plate);
        }
        if (full) {
          panel.add('读数', '河宽 $d$', `$${river.width}\\,\\mathrm{m}$`);
          panel.add('读数', '渡河时间 $t$', `$${s.time.toFixed(1)}\\,\\mathrm{s}$`);
          panel.add('读数', '下游漂移 $x$', `$${s.drift.toFixed(1)}\\,\\mathrm{m}$`);
          panel.add('读数', '最短时间 $t_{\\min}$', `$${s.minTime.toFixed(1)}\\,\\mathrm{s}$`);
          panel.add('读数', '最短位移 $x_{\\min}$', `$${s.minDistance.toFixed(1)}\\,\\mathrm{m}$`);
          panel.add('读数', '当前时刻 $t$', `$${s.now.toFixed(2)}\\,\\mathrm{s}$`);
          panel.add('判据', s.canGoStraight ? '船快于水' : '船慢于水', s.canGoStraight ? '可垂直到岸' : '沿切线取最短', pal.cyan);
          if (xCompress > 1.02) panel.add('判据', '横向压缩显示', `$${xCompress.toFixed(1)}:1$`, pal.muted);
          const vmax = Math.max(Math.hypot(s.vx, s.vy), river.boatSpeed, river.current, 1);
          panel.mini = { a: [s.bx / vmax, 0], b: [river.current / vmax, 0], c: [s.vx / vmax, s.vy / vmax] };
        }
        if (D.pred && !full) noteBand(g, '先预测：船头朝哪里，位移最短？', w, h, pal, band);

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
          tag(`θ = ${lp.angleDeg}°`, ox + 48, oy - 48, pal.purple);
          tag('绳（不可伸长）', (ox + px) / 2, (oy + py) / 2, pal.muted);
          if (D.vec) {
            const k = Math.min(40, L * .34 / Math.max(s.actual, 1));
            const ex = Math.max(pad + 8, ox - s.actual * k), ey = oy - s.along * k * s.sin;
            A(ox, oy, ex, oy, pal.green, undefined, { w: 3.6 });
            A(ox, oy, ox - s.along * k * s.cos, ey, pal.blue);
            A(ox, oy, ox - s.perp * k * s.sin, oy + s.perp * k * s.cos, pal.cyan, undefined, { dash: [6, 4] });
            para(g, ox, oy, [-s.along * k * s.cos, -s.along * k * s.sin], [-s.perp * k * s.sin, s.perp * k * s.cos], pal.faint);
            tag('$v_{\\text{物}}$（实际）', ex, oy, pal.green);
            tag('$v_{\\text{沿}}=v_{\\text{绳}}$', ox - s.along * k * s.cos, ey, pal.blue);
            tag('$v_{\\perp}$（转动）', ox - s.perp * k * s.sin, oy + s.perp * k * s.cos, pal.cyan);
          }
          if (critical) angleArc(g, ox, oy, 0, Math.PI / 4, 70, pal.gold);
        } else {
          const ax = ox, ay = oy - L * s.cos;
          const bx = ox + L * s.sin, by = oy;
          rodRig(g, ox, oy, L, pal, [ax, ay], [bx, by]);
          tag('A 球', ax, ay, pal.green);
          tag('B 球', bx, by, pal.blue);
          angleArc(g, bx, by, Math.PI, Math.PI - s.rad, 46, pal.purple);
          tag(`θ = ${lp.angleDeg}°`, bx - 46, by - 24, pal.purple);
          if (D.vec) {
            const k = Math.min(38, L * .30 / Math.max(s.actual, lp.drive, 1));
            const e1y = Math.min(band.bottom - 10, ay + s.actual * k);
            const e2x = Math.min(band.dockLeft - 18, bx + lp.drive * k);
            A(ax, ay, ax, e1y, pal.green, undefined, { w: 3.6 });
            A(bx, by, e2x, by, pal.blue);
            A(ax, ay, ax + s.along * k * s.sin, ay + s.along * k * s.cos, pal.cyan, undefined, { dash: [6, 4] });
            A(bx, by, bx - s.along * k * s.sin, by - s.along * k * s.cos, pal.cyan, undefined, { dash: [6, 4] });
            tag('$v_A$', ax, e1y, pal.green);
            tag('$v_B$', e2x, by, pal.blue);
            tag('沿杆分量相等', ax + s.along * k * s.sin, ay + s.along * k * s.cos, pal.cyan);
          }
          if (critical) angleArc(g, bx, by, Math.PI, Math.PI - Math.PI / 4, 74, pal.gold);
        }
        if (full) {
          panel.add('读数', isRope ? '绳端速度 $v_{\\text{绳}}$' : 'B 球速度 $v_B$', `$${lp.drive.toFixed(1)}\\,\\mathrm{m/s}$`);
          panel.add('读数', '夹角 $\\theta$', `$${lp.angleDeg}^\\circ$`);
          panel.add('读数', '沿分量 $v_{\\text{沿}}$', `$${s.along.toFixed(2)}\\,\\mathrm{m/s}$`);
          panel.add('读数', '实际速度 $v_{\\text{物}}$', `$${s.actual.toFixed(2)}\\,\\mathrm{m/s}$`);
          panel.add('判据', isRope ? '沿绳分速度相等' : '沿杆分速度相等', '$v_{\\text{沿}}=v_{\\text{绳}}\\quad v_A\\cos\\theta=v_B\\sin\\theta$', pal.cyan);
          const vm = Math.max(s.actual, lp.drive, 1);
          panel.mini = isRope
            ? { a: [s.along / vm * s.cos, 0], b: [0, s.along / vm * s.sin], c: [s.along / vm * s.cos, s.along / vm * s.sin] }
            : { a: [0, s.actual / vm], b: [lp.drive / vm, 0], c: [lp.drive / vm, s.actual / vm] };
        }
        if (D.pred && !full) noteBand(g, '先预测：哪个速度才是「合速度」？', w, h, pal, band);
      }

      if (full) {
        const preds: Record<Scene, string> = {
          wax: '先预测：合运动是直线还是曲线？',
          river: '先预测：船头朝哪里，位移最短？',
          rope: '先预测：哪个速度才是「合速度」？',
          rod: '先预测：哪个速度才是「合速度」？',
        };
        noteBand(g, `已开启 ${active}/5 层辅助显示 · ${D.pred ? preds[scene] : '双击画面全屏'}`,
          w, h, pal, band);
      }
      q.flush(g, w, h, band);
      let panelDrawn = 0;
      if (full) panelDrawn = panel.flush(g, w, pal, band);
      else dock.flush(g, w, pal, band);
      // 布局自检：密度、分区高度、信息栏宽度、面板行数与已绘行数
      cv.dataset.density = String(active);
      cv.dataset.bandTop = String(Math.round(band.top));
      cv.dataset.bandDock = String(Math.round(band.dockW));
      cv.dataset.panelRows = String(panel.rows.length);
      cv.dataset.panelDrawn = String(panelDrawn);
      cv.dataset.strobePts = String(strobePts);
      cv.dataset.projOn = D.proj ? '1' : '0';
      // 在场元素计数：频闪点 / 投影 / 速度矢量 / 数值公式 / 预测 / 面板行数
      cv.dataset.elements = [strobePts, D.proj ? 1 : 0, D.vec ? 1 : 0,
        D.num ? 1 : 0, D.pred ? 1 : 0, panel.rows.length].join(',');
      cv.dataset.contract = SCENE_IDS.join(',');
      cv.dataset.principle = SCENE_SPECS[scene].principle;
      // 姿态映射自检：直行基准、偏角、最终 2D 旋转（矩阵巡检按偏角两端核对）
      cv.dataset.orientBase = SCENE_SPECS[scene].orientation.base2D.toFixed(4);
      cv.dataset.orientSource = SCENE_SPECS[scene].orientation.source;
      if (SCENE_SPECS[scene].orientation.source !== 'none') {
        const os = riverState(river);
        cv.dataset.heading = headingDeg(os, scene).toFixed(2);
        cv.dataset.orient2d = orient2D(scene, os).toFixed(4);
      } else { cv.dataset.heading = 'n/a'; cv.dataset.orient2d = 'n/a'; }
      cv.dataset.panelMode = full ? 'panel' : 'light';
      // 题图角标：停靠列底部，不压几何与提示条
      if (figure) {
        const e = reduce ? 1 : enterProgress(now - anim.figureAt, MOTION.medium);
        g.save(); g.globalAlpha = e;
        g.fillStyle = pal.plate; g.strokeStyle = pal.faint; g.lineWidth = 1;
        g.beginPath(); g.roundRect(band.dockLeft + 6, band.bottom - 34 + (1 - e) * 10, 84, 30, 9); g.fill(); g.stroke();
        g.fillStyle = pal.fg; g.font = '600 10.5px "WenQuanYi Micro Hei", system-ui, sans-serif';
        g.textAlign = 'center'; g.fillText('题图 · ' + figure.slice(0, 6), band.dockLeft + 48, band.bottom - 19 + (1 - e) * 10, 76);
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

  /**
   * 画布信息条的公式改走 LaTeX：canvas 不画字，由同位置的 HTML 覆盖层用 KaTeX 排版。
   * 这是「实现绕道、视觉一致」——沿用原 formula() 的 x=30 基线，合并到信息条首行。
   */
  const mathLines = useMemo(() => {
    const D = display ?? DEFAULT_DISPLAY;
    const y = 16; // 信息条首行；摘要条在 band.top-12，互不重叠
    const lines: { tex: string; y: number }[] = [];
    if (scene === 'wax') {
      const s = waxState(wax);
      lines.push({ y, tex: `v_{\\text{合}}=\\sqrt{v_x^2+v_y^2}=${s.speed.toFixed(2)}\\,\\mathrm{m/s}\\quad\\tan\\theta=\\frac{v_y}{v_x}\\Rightarrow\\theta=${s.angleDeg.toFixed(0)}^{\\circ}` });
    } else if (scene === 'river') {
      const s = riverState(river);
      lines.push({ y, tex: `t=\\frac{d}{v_{\\text{船}}\\cos\\theta}=${s.time.toFixed(1)}\\,\\mathrm{s}\\quad x=v_{\\text{合}}\\,t=${s.drift.toFixed(1)}\\,\\mathrm{m}` });
    } else if (D.num) {
      const s = scene === 'rope' ? ropeState(link ?? { drive: 4, angleDeg: 45, t: 0 }) : rodState(link ?? { drive: 4, angleDeg: 45, t: 0 });
      lines.push({ y, tex: scene === 'rope'
        ? `v_{\\text{物}}=\\frac{v_{\\text{绳}}}{\\cos\\theta}=${s.actual.toFixed(2)}\\,\\mathrm{m/s}`
        : `v_A=v_B\\tan\\theta=${s.actual.toFixed(2)}\\,\\mathrm{m/s}` });
    }
    return lines;
  }, [scene, wax, river, link, display]);

  return <div className="lab-canvas-wrap" data-canvas-math={mathLines.length}>
    <canvas ref={ref} className="lab-canvas" data-scene={scene} data-density={String(Object.values(display ?? DEFAULT_DISPLAY).filter(Boolean).length)} aria-label="运动合成分解黑板演示画布" />
    {mathLines.map((l, i) => <div key={i} className="canvas-math" data-canvas-math-line={i}
      style={{ top: l.y }} dangerouslySetInnerHTML={{ __html: latexHtml(l.tex) }} />)}
  </div>;
};
