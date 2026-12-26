import { useEffect, useRef } from 'react';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { riverState, ropeState, rodState, waxState, type LinkParams, type RiverParams, type WaxParams } from '../physics';

/** 2D 示意场景：蜡块 / 渡河 / 绳关联 / 杆关联。 */
export type Scene = 'wax' | 'river' | 'rope' | 'rod';

interface Props {
  scene: Scene;
  wax: WaxParams;
  river: RiverParams;
  link?: LinkParams;
  theme: M3ThemeTokens;
}

/** 2D 示意模式：本站自绘的 Canvas 演示层，与 3D 虚拟实验共用 physics.ts 的同一组参数。 */
export const LabCanvas: React.FC<Props> = ({ scene, wax, river, link, theme }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const data = useRef({ scene, wax, river, link, theme });
  data.current = { scene, wax, river, link, theme };

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const draw = () => {
      const { scene, wax, river, link, theme } = data.current;
      const box = cv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, box.width), h = Math.max(260, box.height);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = theme.surfaceContainerLow;
      ctx.fillRect(0, 0, w, h);

      const pad = 34;
      // 网格
      ctx.strokeStyle = theme.outlineVariant;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.45;
      for (let x = pad; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = pad; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.globalAlpha = 1;

      const arrow = (x0: number, y0: number, x1: number, y1: number, color: string, label: string) => {
        const a = Math.atan2(y1 - y0, x1 - x0), len = Math.hypot(x1 - x0, y1 - y0);
        if (len < 3) return;
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        const head = 10;
        ctx.beginPath(); ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - head * Math.cos(a - 0.45), y1 - head * Math.sin(a - 0.45));
        ctx.lineTo(x1 - head * Math.cos(a + 0.45), y1 - head * Math.sin(a + 0.45));
        ctx.closePath(); ctx.fill();
        ctx.font = '600 12px system-ui, sans-serif';
        ctx.fillText(label, x1 + 8, y1 - 6);
      };
      const dot = (x: number, y: number, color: string, r = 9) => {
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      };

      if (scene === 'wax') {
        const s = waxState(wax);
        const L = wax.length;
        const ox = pad + 30, oy = h - pad - 20;
        const sx = (w - 2 * pad - 120) / Math.max(L * 1.6, 1);
        const sy = (h - 2 * pad - 60) / Math.max(L, 1);
        const sc = Math.min(sx, sy);
        // 玻璃管（竖直）
        ctx.strokeStyle = theme.outline; ctx.lineWidth = 3;
        ctx.strokeRect(ox - 14, oy - L * sc - 16, 28, L * sc + 32);
        // 管随台平移的当前位置
        const tubeX = ox + s.x * sc;
        ctx.strokeStyle = theme.primary; ctx.globalAlpha = 0.35; ctx.lineWidth = 2;
        ctx.strokeRect(tubeX - 14, oy - L * sc - 16, 28, L * sc + 32);
        ctx.globalAlpha = 1;
        // 轨迹
        ctx.setLineDash([6, 6]); ctx.strokeStyle = theme.primary; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + s.x * sc, oy - s.y * sc); ctx.stroke();
        ctx.setLineDash([]);
        // 平行四边形（分位移）
        ctx.strokeStyle = theme.outlineVariant; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ox, oy); ctx.lineTo(ox + s.x * sc, oy); ctx.lineTo(ox + s.x * sc, oy - s.y * sc);
        ctx.lineTo(ox, oy - s.y * sc); ctx.closePath(); ctx.stroke();
        // 分速度 / 合速度箭头
        const k = 26;
        arrow(tubeX, oy - s.y * sc, tubeX + wax.vx * k, oy - s.y * sc, theme.secondary, 'vₓ');
        arrow(tubeX, oy - s.y * sc, tubeX, oy - s.y * sc - wax.vy * k, theme.tertiary, 'vᵧ');
        arrow(tubeX, oy - s.y * sc, tubeX + wax.vx * k, oy - s.y * sc - wax.vy * k, theme.primary, 'v 合');
        dot(tubeX, oy - s.y * sc, theme.primary, 10);
        ctx.fillStyle = theme.onSurface;
        ctx.font = '600 13px system-ui, sans-serif';
        ctx.fillText(`合速度 ${s.speed.toFixed(2)} m/s · 与水平夹角 ${s.angleDeg.toFixed(0)}°`, pad, 26);
        ctx.fillText(`t = ${s.now.toFixed(2)} s / ${s.totalTime.toFixed(2)} s`, pad, 46);
      } else if (scene === 'river') {
        const s = riverState(river);
        const top = 62, bottom = h - pad - 16;
        const scale = (bottom - top) / Math.max(river.width, 1);
        const ox = w * 0.34;
        // 河水
        ctx.fillStyle = theme.primaryContainer; ctx.globalAlpha = 0.55;
        ctx.fillRect(0, top, w, bottom - top); ctx.globalAlpha = 1;
        ctx.strokeStyle = theme.primary; ctx.lineWidth = 2;
        for (const y of [top, bottom]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        // 水流纹
        ctx.strokeStyle = theme.primary; ctx.globalAlpha = 0.28; ctx.lineWidth = 1.5;
        for (let y = top + 24; y < bottom; y += 36) {
          ctx.beginPath(); ctx.moveTo(0, y);
          for (let x = 0; x < w; x += 24) ctx.lineTo(x, y + ((x / 24) % 2 ? 3 : -3));
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        // 轨迹
        ctx.setLineDash([6, 6]); ctx.strokeStyle = theme.onPrimaryContainer; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(ox, bottom);
        ctx.lineTo(ox + s.px * scale, bottom - s.py * scale); ctx.stroke();
        ctx.setLineDash([]);
        // 船
        const bx = ox + s.px * scale, by = bottom - s.py * scale;
        ctx.save(); ctx.translate(bx, by);
        const ang = Math.atan2(s.bx, s.by);
        ctx.rotate(-ang);
        ctx.fillStyle = theme.tertiary;
        ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(11, 11); ctx.lineTo(-11, 11); ctx.closePath(); ctx.fill();
        ctx.restore();
        // 三个速度矢量
        const k = scale * 3.2;
        arrow(bx, by, bx + s.vx * k, by - s.vy * k, theme.primary, 'v 合');
        arrow(bx, by, bx + s.bx * k, by - s.by * k, theme.tertiary, 'v 船');
        arrow(bx, by, bx + river.current * k, by, theme.secondary, 'v 水');
        ctx.fillStyle = theme.onSurface;
        ctx.font = '600 13px system-ui, sans-serif';
        ctx.fillText(`渡河 ${s.time.toFixed(1)} s · 漂移 ${s.drift.toFixed(1)} m · 航程 ${s.distance.toFixed(1)} m`, pad, 26);
        ctx.fillText(`最短时间 ${s.minTime.toFixed(1)} s · 最短位移 ${s.minDistance.toFixed(1)} m`, pad, 46);
      } else {
        // 关联速度示意：共用同一组「分解实际速度、沿绳/杆分量相等」的画法
        const lp: LinkParams = link ?? { drive: 4, angleDeg: 35, t: 0 };
        const isRope = scene === 'rope';
        const s = isRope ? ropeState(lp) : rodState(lp);
        const ox = w * (isRope ? 0.30 : 0.42), oy = h * 0.60;
        const L = Math.min(w * 0.40, h * 0.52);

        ctx.fillStyle = theme.onSurface;
        ctx.font = '600 13px system-ui, sans-serif';
        ctx.fillText(isRope ? '绳关联：分解船的实际速度' : '杆关联：两端沿杆分量相等', pad, 26);
        ctx.fillText(isRope
          ? `v绳 = ${lp.drive.toFixed(1)} m/s · θ = ${lp.angleDeg}° ⇒ v物 = ${s.actual.toFixed(2)} m/s`
          : `vB = ${lp.drive.toFixed(1)} m/s · θ = ${lp.angleDeg}° ⇒ vA = ${s.actual.toFixed(2)} m/s`, pad, 46);

        if (isRope) {
          // 滑轮在右上，绳斜向左下连到水平面上的船
          const px = ox + L * Math.cos(s.rad), py = oy - L * Math.sin(s.rad);
          ctx.strokeStyle = theme.outline; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(0, oy); ctx.lineTo(w, oy); ctx.stroke();
          ctx.strokeStyle = theme.onSurfaceVariant; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(px, py); ctx.stroke();
          dot(px, py, theme.primary, 8);
          ctx.fillStyle = theme.primary;
          ctx.beginPath(); ctx.arc(ox - 16, oy - 8, 14, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = theme.onPrimary; ctx.font = '600 10px system-ui, sans-serif';
          ctx.fillText('船', ox - 24, oy - 4);
          ctx.fillStyle = theme.onSurfaceVariant; ctx.font = '600 12px system-ui, sans-serif';
          ctx.fillText(`θ = ${lp.angleDeg}°`, (ox + px) / 2 + 6, (oy + py) / 2 - 10);
          const k = 22;
          // 实际速度（水平向左）
          arrow(ox, oy, ox - s.actual * k, oy, theme.primary, 'v 物（实际）');
          // 沿绳 / 垂直绳两个分量
          arrow(ox, oy, ox - s.along * k * s.cos, oy - s.along * k * s.sin, theme.tertiary, 'v 沿＝v 绳');
          arrow(ox, oy, ox - s.perp * k * s.sin, oy + s.perp * k * s.cos, theme.secondary, 'v ⊥（转动）');
          ctx.fillStyle = theme.onSurface; ctx.font = '600 12px system-ui, sans-serif';
          ctx.fillText('v沿 = v物·cosθ', pad, h - 44);
        } else {
          // 直角光滑槽：A 沿竖直槽下滑，B 沿水平槽右滑，杆与竖直夹角 θ
          const ax = ox, ay = oy - L * s.cos;
          const bx = ox + L * s.sin, by = oy;
          ctx.strokeStyle = theme.outline; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(ox, oy - L - 30); ctx.lineTo(ox, oy); ctx.lineTo(w - pad, oy); ctx.stroke();
          ctx.strokeStyle = theme.onSurfaceVariant; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
          dot(ax, ay, theme.primary, 9); dot(bx, by, theme.tertiary, 9);
          ctx.fillStyle = theme.onSurface; ctx.font = '600 11px system-ui, sans-serif';
          ctx.fillText('A', ax - 22, ay - 6); ctx.fillText('B', bx + 10, by - 6);
          ctx.fillText(`θ = ${lp.angleDeg}°`, (ax + bx) / 2 - 6, (ay + by) / 2 - 12);
          const k = 20;
          arrow(ax, ay, ax, ay + s.actual * k, theme.primary, 'vA');
          arrow(bx, by, bx + lp.drive * k, by, theme.tertiary, 'vB');
          ctx.fillStyle = theme.onSurface; ctx.font = '600 12px system-ui, sans-serif';
          ctx.fillText('vA·cosθ = vB·sinθ  ⇒  vA = vB·tanθ', pad, h - 44);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas ref={ref} className="lab-canvas" data-scene={scene} aria-label="运动合成示意画布" />;
};
