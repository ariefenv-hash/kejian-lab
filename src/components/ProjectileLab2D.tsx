import { useEffect, useRef } from 'react';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { projectileState, G, type ProjectileParams } from '../experiment/projectile';
import { latexText } from '../blackboard/latexText';
import { MathText } from './MathText';

interface Props { params: ProjectileParams; theme: M3ThemeTokens }

/** 画布内文字统一以 LaTeX 书写，再由 latexText 降级成 Unicode 数学字（DOM 侧真排版）。 */
const L = {
  x: '$x$', y: '$y$', O: '$O$', T: '$T$', v0: '$v_0$', g: '$g$',
  dx: '$\\Delta x = v_0T$', dy: '$\\Delta y = gT^2$',
  y4: '$y, 4y, 9y$', ball: '$\\text{球心投影}$', plumb: '$\\text{铅垂线}$',
  level: '$\\text{末端切线水平}$', tilt: '$\\text{末端不水平：斜抛}$',
  N: '$\\text{挡板 } N$', cam: '$\\text{频闪照相}$', spring: '$\\text{弹性金属片}$',
};

/**
 * 2D 黑板示意：坐标纸 / 等时点 / 印迹 / 装置简笔 / 安装细致项。
 * 与 3D 共用 projectile.ts 的同一组参数；公式条由 HTML KaTeX 覆盖层承担。
 */
export const ProjectileLab2D: React.FC<Props> = ({ params, theme }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const data = useRef({ params, theme });
  data.current = { params, theme };

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const draw = () => {
      const { params, theme } = data.current;
      const S = projectileState(params);
      const a = params.apparatus, c = params.checks;
      const box = cv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, box.width), h = Math.max(260, box.height);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      }
      const g = ctx;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      g.fillStyle = theme.surfaceContainerLow; g.fillRect(0, 0, w, h);

      const X0 = 62, X1 = w - 34, Y0 = 46, Y1 = h - 48;
      const sx = (X1 - X0) / 1.4, sy = (Y1 - Y0) / 1.8;
      const X = (x: number) => X0 + x * sx, Y = (y: number) => Y0 + y * sy;
      const faint = theme.outlineVariant, ink = theme.onSurface, prim = theme.primary;
      const err = getComputedStyle(cv).getPropertyValue('--m3-error').trim() || '#b3261e';

      // 坐标纸：频闪用方格，描迹用细线；背板不竖直时 y 轴可见倾斜
      g.lineWidth = 1;
      const skew = c.vertical ? 0 : 0.05;
      for (let i = 0; i <= 14; i++) {
        const xx = X0 + i * (X1 - X0) / 14;
        g.strokeStyle = faint; g.globalAlpha = i % 2 ? 0.24 : 0.42;
        g.beginPath(); g.moveTo(xx + skew * (Y1 - Y0), Y0); g.lineTo(xx, Y1); g.stroke();
      }
      for (let i = 0; i <= 18; i++) {
        const yy = Y0 + i * (Y1 - Y0) / 18;
        g.beginPath(); g.moveTo(X0, yy); g.lineTo(X1, yy); g.stroke();
      }
      g.globalAlpha = 1;

      // 坐标轴
      g.strokeStyle = prim; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(X0, Y0); g.lineTo(X0, Y1); g.lineTo(X1, Y1); g.stroke();
      g.font = '12px "WenQuanYi Micro Hei", sans-serif';
      g.fillStyle = ink;
      g.fillText(latexText(L.x), X1 - 12, Y1 - 8);
      g.fillText(latexText(L.y), X0 + 8, Y0 - 8);
      g.fillText(latexText(L.O), X0 - 16, Y1 + 16);

      // 原点球心投影十字：体现「原点不是槽口端点」
      if (c.centerOrigin) {
        g.strokeStyle = prim; g.setLineDash([3, 3]); g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(X0 - 9, Y0); g.lineTo(X0 + 9, Y0); g.moveTo(X0, Y0 - 9); g.lineTo(X0, Y0 + 9); g.stroke();
        g.setLineDash([]);
        g.fillStyle = prim; g.font = '10.5px "WenQuanYi Micro Hei", sans-serif';
        g.fillText(latexText(L.ball), X0 + 12, Y0 - 8);
      } else {
        g.fillStyle = err; g.font = '10.5px "WenQuanYi Micro Hei", sans-serif';
        g.fillText(latexText('$\\text{原点偏移}$'), X0 + 12, Y0 - 8);
      }

      // 铅垂线：背板竖直检查
      if (a === 'chute' && c.vertical) {
        g.strokeStyle = theme.tertiary; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(X1 + 10, Y0); g.lineTo(X1 + 10, Y1 - 6); g.stroke();
        g.beginPath(); g.moveTo(X1 + 5, Y1 - 6); g.lineTo(X1 + 15, Y1 - 6); g.lineTo(X1 + 10, Y1 + 6); g.closePath();
        g.fillStyle = theme.tertiary; g.fill();
      }

      // 平滑轨迹
      g.strokeStyle = c.level ? prim : err; g.lineWidth = 2.4;
      g.beginPath();
      S.path.forEach((p, i) => { const xx = X(p.x), yy = Y(p.y); i ? g.lineTo(xx, yy) : g.moveTo(xx, yy); });
      g.stroke();

      // 等时点（y,4y,9y）与印迹
      S.equal.forEach(p => {
        g.strokeStyle = theme.tertiary; g.setLineDash([2, 3]); g.lineWidth = 1;
        g.beginPath(); g.moveTo(X0, Y(p.y)); g.lineTo(X(p.x), Y(p.y)); g.stroke();
        g.setLineDash([]);
      });
      S.marks.forEach(m => {
        g.beginPath(); g.arc(X(m.x), Y(m.y), c.sameSpot ? 3.4 : 2.6, 0, Math.PI * 2);
        g.fillStyle = c.sameSpot ? theme.tertiary : err; g.fill();
      });
      // 当前球
      g.beginPath(); g.arc(X(S.px), Y(S.py), 6, 0, Math.PI * 2);
      g.fillStyle = prim; g.fill();
      g.strokeStyle = theme.surface; g.lineWidth = 1.5; g.stroke();

      // 装置简笔与安装状态
      g.font = '11px "WenQuanYi Micro Hei", sans-serif';
      if (a === 'chute') {
        g.strokeStyle = theme.tertiary; g.lineWidth = 3;
        g.beginPath(); g.moveTo(X0 - 26, Y0 - 26);
        g.quadraticCurveTo(X0 - 12, Y0 - 4, X0 + (c.level ? 0 : 10), Y0 + (c.level ? 0 : S.tilt * 0.6));
        g.stroke();
        g.fillStyle = c.level ? ink : err;
        g.fillText(latexText(c.level ? L.level : L.tilt), X0 - 26, Y0 - 34);
        // 倾斜挡板 N
        g.strokeStyle = theme.secondary; g.lineWidth = 3;
        g.beginPath(); g.moveTo(X(0.7), Y(1.3)); g.lineTo(X(1.15), Y(1.42)); g.stroke();
        g.fillStyle = ink; g.fillText(latexText(L.N), X(0.78), Y(1.25));
      } else if (a === 'flash') {
        g.fillStyle = theme.secondary; g.fillRect(X0 - 34, Y0 + 46, 22, 16);
        g.fillStyle = ink; g.fillText(latexText(L.cam), X0 - 40, Y0 + 40);
        g.fillStyle = theme.tertiary;
        g.fillText(latexText('$\\Delta x$') + '=' + latexText('$v_0T$'), X0 + 6, Y1 - 10);
      } else {
        g.strokeStyle = theme.tertiary; g.lineWidth = 3;
        g.beginPath(); g.moveTo(X0 - 22, Y0 - 30); g.lineTo(X0 - 22, Y0 + 2); g.stroke();
        g.fillStyle = ink; g.fillText(latexText(L.spring), X0 - 30, Y0 - 38);
        // B 球自由落体竖直线
        g.strokeStyle = theme.secondary; g.setLineDash([4, 3]); g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(X0 - 34, Y0); g.lineTo(X0 - 34, Y1); g.stroke(); g.setLineDash([]);
      }

      // 判据标注（统一 LaTeX 源串 → 降级）
      g.font = '11px "WenQuanYi Micro Hei", sans-serif';
      g.fillStyle = ink;
      if (a === 'flash') {
        g.fillText(latexText(L.dx), X0 + 8, Y0 + 16);
        g.fillText(latexText(L.dy), X0 + 8, Y0 + 32);
      } else if (a === 'chute') {
        g.fillText(latexText(L.y4), X0 + 8, Y1 - 12);
      }

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const S = projectileState(params);
  const fmt = (n: number) => n.toFixed(3);
  return (
    <div className="exp-canvas-wrap">
      <canvas ref={ref} className="lab-canvas exp-canvas" data-scene={params.apparatus}
        data-canvas-math="1" aria-label="平抛实验 2D 坐标纸示意" />
      <div className="exp-formula" data-exp-formula>
        <MathText text={`$x=v_0t$`} />
        <MathText text={`$y=\\frac{1}{2}gt^2$`} />
        <MathText text={`$\\Delta y=${fmt(S.deltaY)}\\,\\mathrm{m}$`} />
        <MathText text={`$v_0=${params.v0.toFixed(2)}\\,\\mathrm{m/s}$`} />
        <MathText text={`$g=${G}\\,\\mathrm{m/s^2}$`} />
      </div>
    </div>
  );
};
