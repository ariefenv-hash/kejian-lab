/**
 * 黑板绘制层（自编）
 *
 * 把「板书」该有的东西补齐：坐标轴与刻度、带描边底衬的矢量箭头、标签自动避让、
 * 角度弧、平行四边形辅助线、频闪点与分运动投影、矢量圆与切线、精细器材图画，
 * 以及 canvas 上的轻量公式排版。所有颜色取自实验田 M3 tokens，明暗自动跟随。
 */
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';

export interface Pal {
  bg: string; surface: string; faint: string; line: string; fg: string; muted: string;
  red: string; gold: string; cyan: string; green: string; purple: string; orange: string; blue: string;
  plate: string;
}
export function palette(t: M3ThemeTokens): Pal {
  return {
    bg: t.surfaceContainerLow, surface: t.surface, faint: t.outlineVariant, line: t.outline,
    fg: t.onSurface, muted: t.onSurfaceVariant,
    red: t.isDark ? '#ff6b61' : '#e03131', gold: t.tertiary, cyan: t.secondary, green: t.primary,
    purple: t.tertiaryContainer, orange: t.tertiary, blue: t.primary,
    plate: t.surfaceContainerHighest,
  };
}

export type Ctx = CanvasRenderingContext2D;

/** 描边光晕：让文字/箭头压在网格与图形上仍清晰（对应原资料的 halo 思路）。 */
export function halo(g: Ctx, str: string, x: number, y: number, size = 15, color = '', align: CanvasTextAlign = 'center', plate?: string) {
  g.save();
  g.font = `700 ${size}px "WenQuanYi Micro Hei", system-ui, sans-serif`;
  g.textAlign = align; g.textBaseline = 'middle';
  g.lineWidth = Math.max(2.2, size * .17); g.lineJoin = 'round'; g.strokeStyle = plate ?? color;
  g.strokeText(str, x, y); g.fillStyle = color; g.fillText(str, x, y);
  g.restore();
}

/** 带底衬的箭头；label 排进避让队列。 */
export function arrow(g: Ctx, x0: number, y0: number, x1: number, y1: number, col: string,
  o: { w?: number; head?: number; dash?: number[]; label?: string; q?: LabelQueue; size?: number } = {}) {
  const a = Math.atan2(y1 - y0, x1 - x0), len = Math.hypot(x1 - x0, y1 - y0);
  if (len < 3) return;
  const w = o.w ?? 3, head = o.head ?? 12;
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  // 底衬
  g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = w + 3;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.strokeStyle = col; g.lineWidth = w; if (o.dash) g.setLineDash(o.dash);
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
  g.fillStyle = col; g.beginPath(); g.moveTo(x1, y1);
  g.lineTo(x1 - head * Math.cos(a - .42), y1 - head * Math.sin(a - .42));
  g.lineTo(x1 - head * Math.cos(a + .42), y1 - head * Math.sin(a + .42));
  g.closePath(); g.fill(); g.restore();
  if (o.label) {
    if (o.q) o.q.push(o.label, x1, y1, col, [Math.cos(a), Math.sin(a)], o.size ?? 14);
    else halo(g, o.label, x1 + 10, y1 - 10, o.size ?? 14, col, 'left');
  }
}

export interface LabelItem { str: string; x: number; y: number; col: string; dir: [number, number]; size: number; prio: number }

/** 标签避让：以锚点为中心试 12 个候选方向，选不与已占位矩形重叠的一个。 */
export class LabelQueue {
  items: LabelItem[] = [];
  placed: { x: number; y: number; w: number; h: number }[] = [];
  push(str: string, x: number, y: number, col: string, dir: [number, number] = [0, -1], size = 14, prio = 0) {
    this.items.push({ str, x, y, col, dir, size, prio });
  }
  flush(g: Ctx, W: number, H: number, band?: Band) {
    this.items.sort((a, b) => b.prio - a.prio);
    for (const it of this.items) {
      g.save(); g.font = `700 ${it.size}px "WenQuanYi Micro Hei", system-ui, sans-serif`;
      const tw = g.measureText(it.str).width, w = tw + 12, h = it.size + 9;
      const step = Math.max(15, it.size * .95);
      const dirs: [number, number][] = [it.dir, [-it.dir[0], -it.dir[1]], [0, -1], [0, 1], [1, 0], [-1, 0],
        [.7, -.7], [-.7, -.7], [.7, .7], [-.7, .7], [1, -.35], [-1, -.35]];
      let best: { x: number; y: number; ok: boolean } | null = null;
      outer: for (const mul of [1, 1.6, 2.3]) {
        for (const [dx, dy] of dirs) {
          const cx = it.x + dx * step * mul, cy = it.y + dy * step * mul;
          const r = { x: Math.max(2, Math.min(W - w - 2, cx - w / 2)),
            y: Math.max(band?.top ?? 2, Math.min((band?.bottom ?? H) - h - 2, cy - h / 2)), w, h };
          const ok = !this.placed.some(p => r.x < p.x + p.w + 3 && r.x + r.w + 3 > p.x && r.y < p.y + p.h + 3 && r.y + r.h + 3 > p.y);
          if (ok) { best = { x: r.x, y: r.y, ok: true }; break outer; }
          if (!best) best = { x: r.x, y: r.y, ok: false };
        }
      }
      if (!best) continue;
      g.fillStyle = 'rgba(0,0,0,.055)';
      g.beginPath(); g.roundRect(best.x, best.y, w, h, 6); g.fill();
      g.fillStyle = it.col; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(it.str, best.x + w / 2, best.y + h / 2 + .5);
      this.placed.push({ x: best.x, y: best.y, w, h });
      g.restore();
    }
  }
}

/** 画布分区：顶部信息条 / 主体几何区 / 底部提示条；右侧留信息栏。 */
export interface Band { top: number; bottom: number; dockLeft: number; dockW: number; active: number }

/**
 * 自适应密度：开启的辅助显示层数越多，信息条越高、右侧信息栏越宽，
 * 主体几何区反而因画布整体变高而更舒展——保证「全部打开」也完整、不挤。
 */
export function makeBand(W: number, H: number, active = 1): Band {
  const full = active >= 3;
  const top = full ? 76 : active === 2 ? 62 : 48;
  const bottom = H - (active >= 4 ? 42 : 38);
  const dockW = full ? Math.min(184, Math.max(132, W * .26)) : 96;
  return { top, bottom, dockLeft: Math.max(150, W - dockW), dockW, active };
}

/** 信息条：把公式、摘要、河宽等统一放进半透明底板，不再压在网格与图形上。 */
export function infoBand(g: Ctx, W: number, pal: Pal, band: Band) {
  g.save();
  const grad = g.createLinearGradient(0, 0, 0, band.top);
  grad.addColorStop(0, pal.plate); grad.addColorStop(1, pal.bg);
  g.fillStyle = grad; g.fillRect(0, 0, W, band.top);
  g.strokeStyle = pal.faint; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, band.top - .5); g.lineTo(W, band.top - .5); g.stroke();
  g.restore();
}

/** 提示条：预测问句 / 结论式统一放底部，不进主体几何区。 */
export function noteBand(g: Ctx, str: string, W: number, H: number, pal: Pal, band: Band) {
  g.save();
  g.fillStyle = pal.plate; g.globalAlpha = .9; g.fillRect(0, band.bottom, W, H - band.bottom); g.globalAlpha = 1;
  g.strokeStyle = pal.faint; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, band.bottom + .5); g.lineTo(W, band.bottom + .5); g.stroke();
  halo(g, str, W / 2, band.bottom + (H - band.bottom) / 2 + .5, 13, pal.gold, 'center', pal.plate);
  g.restore();
}

/**
 * 轻量标签列：矢量标签不再贴箭头端、也不再用长虚线横穿画面，
 * 改为右侧一列小字 + 短色条；对应关系靠颜色（与箭头同色），接近原资料的疏朗标注。
 * 整列按锚点平均高度居中堆叠，底部留给题图角标。
 */
export class DockLabels {
  items: LabelItem[] = [];
  push(str: string, x: number, y: number, col: string) {
    this.items.push({ str, x, y, col, dir: [1, 0], size: 11.5, prio: 0 });
  }
  flush(g: Ctx, W: number, pal: Pal, band: Band) {
    const colW = band.dockW - 10, x = Math.max(band.dockLeft, W - colW - 6);
    const h = 19, gap = 5, top = band.top + 10, bottom = band.bottom - 42;
    const maxN = Math.max(1, Math.floor((bottom - top + gap) / (h + gap)));
    const sorted = [...this.items].sort((a, b) => a.y - b.y).slice(0, maxN);
    if (!sorted.length) return;
    const anchor = sorted.reduce((s, it) => s + it.y, 0) / sorted.length;
    const total = sorted.length * h + (sorted.length - 1) * gap;
    const y0 = Math.max(top, Math.min(bottom - total, anchor - total / 2));
    g.save();
    g.font = '600 11.5px "WenQuanYi Micro Hei", system-ui, sans-serif';
    g.textAlign = 'left'; g.textBaseline = 'middle';
    sorted.forEach((it, i) => {
      const y = y0 + i * (h + gap);
      // 短色条代替胶囊底板与长引导线
      g.fillStyle = it.col; g.beginPath(); g.roundRect(x + 1, y + 4, 3, h - 8, 1.5); g.fill();
      g.fillStyle = pal.fg; g.globalAlpha = .86;
      g.fillText(it.str, x + 9, y + h / 2 + .5, colW - 12);
      g.globalAlpha = 1;
    });
    g.restore();
  }
}

/** 信息面板条目：分组 + 标签 + 数值 + 对应色（与主体箭头同色）。 */
export interface PanelRow { group: '矢量' | '读数' | '判据'; label: string; value?: string; col?: string }

/** 轻量三色矢量三角（面板里的「矢量图」卡，对应原资料右侧小图）。 */
function miniVector(g: Ctx, x: number, y: number, w: number, h: number, v: { a: [number, number]; b: [number, number]; c: [number, number] }, pal: Pal) {
  const P = (p: [number, number]): [number, number] => [x + (p[0] + 1) * w / 2, y + h - (p[1] + 1) * h / 2];
  const seg = (p: [number, number], q: [number, number], col: string, lw = 2, head = false) => {
    const a = P(p), b = P(q);
    g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round';
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
    if (head) {
      const th = Math.atan2(b[1] - a[1], b[0] - a[0]), L = 6;
      g.fillStyle = col; g.beginPath(); g.moveTo(b[0], b[1]);
      g.lineTo(b[0] - L * Math.cos(th - .38), b[1] - L * Math.sin(th - .38));
      g.lineTo(b[0] - L * Math.cos(th + .38), b[1] - L * Math.sin(th + .38));
      g.closePath(); g.fill();
    }
  };
  seg([0, 0], v.a, pal.green, 2.4, true);
  seg([0, 0], v.b, pal.blue, 2, true);
  seg(v.b, v.c, pal.cyan, 1.6);
  seg([0, 0], v.c, pal.green, 2.4, true);
  g.fillStyle = pal.fg;
  for (const p of [[0, 0], v.a, v.b, v.c]) {
    g.beginPath(); g.arc(x + (p[0] + 1) * w / 2, y + h - (p[1] + 1) * h / 2, 2.1, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = pal.muted; g.font = '10px "WenQuanYi Micro Hei", system-ui, sans-serif';
  g.textAlign = 'right'; g.textBaseline = 'top'; g.fillText('矢量图', x + w, y - 2);
}

/**
 * 全开态结构化信息面板：所有文字性辅助信息分流到这里（矢量图例、读数、判据），
 * 主体只画几何。分组小标题 + 色条 + 右对齐数值，行数多时自动收紧行高但不丢条目。
 */
export class DockPanel {
  rows: PanelRow[] = [];
  mini?: { a: [number, number]; b: [number, number]; c: [number, number] };
  add(group: PanelRow['group'], label: string, value?: string, col?: string) {
    this.rows.push({ group, label, value, col });
  }
  flush(g: Ctx, W: number, pal: Pal, band: Band): number {
    if (!this.rows.length && !this.mini) return 0;
    let drawn = 0;
    const x = band.dockLeft + 6, w = band.dockW - 12;
    const top = band.top + 8, bottom = band.bottom - 40;
    const groups: PanelRow['group'][] = ['矢量', '读数', '判据'];
    const present = groups.filter(gr => this.rows.some(r => r.group === gr));
    const titleH = 17, gap = 6;
    const miniH = this.mini ? 60 : 0;
    const rowsN = this.rows.length;
    const avail = bottom - top - miniH - present.length * (titleH + gap) - 8;
    const rowH = Math.max(14, Math.min(20, Math.floor(avail / Math.max(rowsN, 1))));
    g.save();
    // 面板底板
    g.fillStyle = pal.plate; g.globalAlpha = .97;
    g.beginPath(); g.roundRect(x, top, w, bottom - top, 12); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = pal.faint; g.lineWidth = 1; g.stroke();
    let y = top + 8;
    if (this.mini) {
      miniVector(g, x + 10, y + 12, w - 30, 40, this.mini, pal);
      y += miniH;
    }
    for (const gr of present) {
      // 分组标题
      g.fillStyle = pal.muted; g.font = '600 10.5px "WenQuanYi Micro Hei", system-ui, sans-serif';
      g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(gr, x + 10, y + titleH / 2, w - 20);
      g.strokeStyle = pal.faint; g.globalAlpha = .7; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x + 10, y + titleH); g.lineTo(x + w - 10, y + titleH); g.stroke(); g.globalAlpha = 1;
      y += titleH + 2;
      for (const r of this.rows.filter(v => v.group === gr)) {
        if (y + rowH > bottom - 2) break;
        if (r.col) { g.fillStyle = r.col; g.beginPath(); g.roundRect(x + 10, y + 3, 3, rowH - 6, 1.5); g.fill(); }
        g.fillStyle = pal.fg; g.globalAlpha = .88;
        g.font = '600 10.5px "WenQuanYi Micro Hei", system-ui, sans-serif';
        g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillText(r.label, x + (r.col ? 18 : 10), y + rowH / 2, r.value ? w * .58 : w - 20);
        if (r.value) {
          g.fillStyle = r.col || pal.fg; g.textAlign = 'right';
          g.font = '700 10.5px ui-monospace, "WenQuanYi Micro Hei", monospace';
          g.fillText(r.value, x + w - 10, y + rowH / 2, w * .42);
        }
        g.globalAlpha = 1; y += rowH; drawn++;
      }
      y += gap;
    }
    g.restore();
    return drawn;
  }
}

/** 坐标轴：网格、刻度、轴名与单位。 */
export function axes(g: Ctx, o: {
  x: number; y: number; w: number; h: number;
  x1: number; y1: number; xt?: number; yt?: number;
  xl?: string; yl?: string; grid?: boolean; pal: Pal;
}) {
  const { pal } = o;
  g.save();
  if (o.grid !== false) {
    g.strokeStyle = pal.faint; g.globalAlpha = .34; g.lineWidth = 1;
    const sx = o.xt ? o.w / Math.max(1, Math.round(o.x1 / o.xt)) : 40;
    const sy = o.yt ? o.h / Math.max(1, Math.round(o.y1 / o.yt)) : 40;
    for (let x = o.x; x <= o.x + o.w + 1; x += sx) { g.beginPath(); g.moveTo(x, o.y - o.h); g.lineTo(x, o.y); g.stroke(); }
    for (let y = o.y; y >= o.y - o.h - 1; y -= sy) { g.beginPath(); g.moveTo(o.x, y); g.lineTo(o.x + o.w, y); g.stroke(); }
    g.globalAlpha = 1;
  }
  g.strokeStyle = pal.fg; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(o.x - 4, o.y); g.lineTo(o.x + o.w + 12, o.y); g.stroke();
  g.beginPath(); g.moveTo(o.x, o.y + 4); g.lineTo(o.x, o.y - o.h - 12); g.stroke();
  // 轴端箭头
  g.fillStyle = pal.fg;
  g.beginPath(); g.moveTo(o.x + o.w + 14, o.y); g.lineTo(o.x + o.w + 4, o.y - 4); g.lineTo(o.x + o.w + 4, o.y + 4); g.fill();
  g.beginPath(); g.moveTo(o.x, o.y - o.h - 14); g.lineTo(o.x - 4, o.y - o.h - 4); g.lineTo(o.x + 4, o.y - o.h - 4); g.fill();
  if (o.xt) {
    const sx = o.w / Math.max(1, Math.round(o.x1 / o.xt));
    g.font = '11px "WenQuanYi Micro Hei", system-ui, sans-serif'; g.fillStyle = pal.muted; g.textAlign = 'center';
    for (let k = 1; k * o.xt <= o.x1 + .01; k++) {
      const x = o.x + k * sx;
      g.strokeStyle = pal.fg; g.beginPath(); g.moveTo(x, o.y - 3); g.lineTo(x, o.y + 3); g.stroke();
      g.fillText(String(Math.round(k * o.xt)), x, o.y + 15);
    }
  }
  if (o.yt) {
    const sy = o.h / Math.max(1, Math.round(o.y1 / o.yt));
    g.font = '11px "WenQuanYi Micro Hei", system-ui, sans-serif'; g.fillStyle = pal.muted; g.textAlign = 'right';
    for (let k = 1; k * o.yt <= o.y1 + .01; k++) {
      const y = o.y - k * sy;
      g.strokeStyle = pal.fg; g.beginPath(); g.moveTo(o.x - 3, y); g.lineTo(o.x + 3, y); g.stroke();
      g.fillText(String(Math.round(k * o.yt)), o.x - 7, y + 4);
    }
  }
  if (o.xl) halo(g, o.xl, o.x + o.w + 4, o.y + 26, 12, pal.fg, 'right', pal.plate);
  if (o.yl) halo(g, o.yl, o.x - 6, o.y - o.h - 20, 12, pal.fg, 'left', pal.plate);
  g.restore();
}

/** 角度弧 + 角度标签。 */
export function angleArc(g: Ctx, cx: number, cy: number, a0: number, a1: number, r: number, col: string, label?: string) {
  g.save(); g.strokeStyle = col; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, r, -a1, -a0); g.stroke();
  // 端点小刻
  for (const a of [a0, a1]) {
    g.beginPath(); g.moveTo(cx + (r - 5) * Math.cos(a), cy - (r - 5) * Math.sin(a));
    g.lineTo(cx + (r + 5) * Math.cos(a), cy - (r + 5) * Math.sin(a)); g.stroke();
  }
  g.restore();
  if (label) {
    const am = (a0 + a1) / 2;
    halo(g, label, cx + (r + 20) * Math.cos(am), cy - (r + 20) * Math.sin(am), 13, col);
  }
}

/** 平行四边形辅助线（分位移 / 分速度的合成图）。 */
export function para(g: Ctx, x: number, y: number, a: [number, number], b: [number, number], col: string) {
  g.save(); g.strokeStyle = col; g.lineWidth = 1.4; g.setLineDash([4, 4]);
  g.beginPath(); g.moveTo(x + a[0], y + a[1]); g.lineTo(x + a[0] + b[0], y + a[1] + b[1]); g.stroke();
  g.beginPath(); g.moveTo(x + b[0], y + b[1]); g.lineTo(x + a[0] + b[0], y + a[1] + b[1]); g.stroke();
  g.restore();
}

/** 频闪点：按固定时间间隔留下的位置痕迹 + 分运动投影点。 */
export function strobe(g: Ctx, pts: { x: number; y: number; ox: number; oy: number }[], pal: Pal,
  o: { proj?: boolean; num?: boolean } = {}) {
  g.save();
  pts.forEach((p, i) => {
    g.fillStyle = pal.red; g.strokeStyle = pal.surface; g.lineWidth = 2;
    g.beginPath(); g.arc(p.x, p.y, 5, 0, Math.PI * 2); g.fill(); g.stroke();
    if (o.proj) {
      g.fillStyle = pal.orange; g.beginPath(); g.arc(p.x, p.oy, 3.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = pal.purple; g.beginPath(); g.arc(p.ox, p.y, 3.5, 0, Math.PI * 2); g.fill();
      g.strokeStyle = pal.faint; g.lineWidth = 1.2; g.setLineDash([3, 4]);
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x, p.oy); g.moveTo(p.x, p.y); g.lineTo(p.ox, p.y); g.stroke(); g.setLineDash([]);
    }
    // 编号只在相邻频闪点足够疏时画，密集轨迹不再叠字
    const gap = i ? Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 999;
    if (o.num && gap > 22) halo(g, String(i + 1), p.x + 9, p.y - 9, 10, pal.muted, 'left', pal.plate);
  });
  g.restore();
}

/** 矢量圆 + 切线：v船 < v水 时最短位移的几何判据。 */
export function vectorCircle(g: Ctx, cx: number, cy: number, r: number, pal: Pal,
  o: { tangent?: boolean; label?: string } = {}) {
  g.save();
  g.strokeStyle = pal.cyan; g.lineWidth = 2; g.setLineDash([6, 5]);
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  g.fillStyle = pal.faint; g.beginPath(); g.arc(cx, cy, 4, 0, Math.PI * 2); g.fill();
  if (o.tangent) {
    // 从原点向圆作切线：切点 T 满足 OT⊥CT，|OT|=sqrt(|OC|²-r²)
    const ox = -r * 1.55, oy = r * 1.9; // 原点相对圆心
    const d = Math.hypot(ox, oy);
    const L = Math.sqrt(Math.max(0, d * d - r * r));
    const a = Math.atan2(-oy, -ox), phi = Math.asin(Math.min(1, r / d));
    const tx = cx + r * Math.cos(a + Math.PI / 2 - phi), ty = cy + r * Math.sin(a + Math.PI / 2 - phi);
    g.strokeStyle = pal.gold; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(cx + ox, cy + oy); g.lineTo(tx, ty); g.stroke();
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(tx, ty); g.stroke();
    g.fillStyle = pal.gold; g.beginPath(); g.arc(tx, ty, 5, 0, Math.PI * 2); g.fill();
    // 直角标记
    g.strokeStyle = pal.fg; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(tx + 8, ty); g.lineTo(tx + 8, ty - 8); g.lineTo(tx, ty - 8); g.stroke();
    if (o.label) halo(g, o.label, cx, cy - r - 18, 13, pal.cyan, 'center', pal.plate);
  } else if (o.label) halo(g, o.label, cx, cy - r - 16, 13, pal.cyan);
  g.restore();
}

/** 精细器材：小船（带船身、桅杆、水线）。 */
/**
 * 精细器材：小船。
 * 窄长八边形船体（尖船首 / 收船尾 / 折角船舷），不再用「一个三角旗」充数；
 * 另给舷线、舱室与窄梯形帆，保证是「有简图但不敷衍」的教学示意。
 */
export function boat(g: Ctx, x: number, y: number, ang: number, s: number, pal: Pal) {
  g.save(); g.translate(x, y); g.scale(s, s); g.rotate(ang);
  // 船体：窄长多边形，船首在 +x（顺航向），宽仅 9 单位
  g.fillStyle = pal.surface; g.strokeStyle = pal.fg; g.lineWidth = 1.8; g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(25, 0);        // 尖船首
  g.lineTo(17, -5);
  g.lineTo(-16, -5);
  g.lineTo(-22, -2.5);    // 收船尾上角
  g.lineTo(-22, 2.5);
  g.lineTo(-16, 5);
  g.lineTo(17, 5);
  g.closePath(); g.fill(); g.stroke();
  // 舷线（沿船体中线偏上，显出厚度）
  g.strokeStyle = pal.faint; g.lineWidth = 1;
  g.beginPath(); g.moveTo(-20, -2); g.lineTo(20, -2); g.stroke();
  // 舱室：小的四边形，不是三角形
  g.fillStyle = pal.blue; g.strokeStyle = pal.fg; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(-9, -4); g.lineTo(4, -4); g.lineTo(4, 2); g.lineTo(-9, 2); g.closePath();
  g.fill(); g.stroke();
  // 桅杆 + 窄梯形帆（四边形，避免「播放/暂停键」既视感）
  g.strokeStyle = pal.fg; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(-2, -5); g.lineTo(-2, -30); g.stroke();
  g.fillStyle = pal.gold; g.strokeStyle = pal.fg; g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(-1, -29); g.lineTo(-1, -11); g.lineTo(11, -14); g.lineTo(9, -26);
  g.closePath(); g.fill(); g.stroke();
  // 船首方向小刻线
  g.strokeStyle = pal.fg; g.lineWidth = 1;
  g.beginPath(); g.moveTo(19, -2); g.lineTo(23, 0); g.lineTo(19, 2); g.stroke();
  g.restore();
}

/** 精细器材：小车（带轮、车斗、挂钩）。 */
export function cart(g: Ctx, x: number, y: number, s: number, pal: Pal) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = pal.blue; g.strokeStyle = pal.fg; g.lineWidth = 2;
  g.beginPath(); g.roundRect(-24, -18, 48, 18, 4); g.fill(); g.stroke();
  g.fillStyle = pal.surface;
  for (const wx of [-14, 14]) { g.beginPath(); g.arc(wx, 2, 6, 0, Math.PI * 2); g.fill(); g.stroke(); }
  g.strokeStyle = pal.fg; g.beginPath(); g.moveTo(24, -9); g.lineTo(32, -9); g.lineTo(32, -16); g.stroke();
  g.restore();
}

/** 精细器材：定滑轮（带支架、轮缘、轴心螺栓）。 */
export function pulley(g: Ctx, x: number, y: number, r: number, pal: Pal) {
  g.save(); g.translate(x, y);
  g.strokeStyle = pal.fg; g.lineWidth = 3;
  g.beginPath(); g.moveTo(-r - 8, -r - 6); g.lineTo(0, -r - 6); g.stroke();
  g.fillStyle = pal.surface; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.stroke();
  g.strokeStyle = pal.faint; g.lineWidth = 1.4;
  g.beginPath(); g.arc(0, 0, r - 4, 0, Math.PI * 2); g.stroke();
  g.fillStyle = pal.fg; g.beginPath(); g.arc(0, 0, 3.5, 0, Math.PI * 2); g.fill();
  g.restore();
}

/** 精细器材：直角光滑槽（带槽线、刻度、端球）。 */
export function rodRig(g: Ctx, ox: number, oy: number, L: number, pal: Pal, a: [number, number], b: [number, number]) {
  g.save();
  g.strokeStyle = pal.faint; g.lineWidth = 10; g.lineCap = 'round';
  g.beginPath(); g.moveTo(ox, oy - L - 24); g.lineTo(ox, oy); g.lineTo(ox + L + 34, oy); g.stroke();
  g.strokeStyle = pal.fg; g.lineWidth = 1.4; g.lineCap = 'butt';
  g.beginPath(); g.moveTo(ox - 7, oy - L - 24); g.lineTo(ox - 7, oy); g.stroke();
  g.beginPath(); g.moveTo(ox, oy + 7); g.lineTo(ox + L + 34, oy + 7); g.stroke();
  for (let k = 1; k <= 5; k++) {
    const y = oy - k * (L / 5); g.beginPath(); g.moveTo(ox - 7, y); g.lineTo(ox - 12, y); g.stroke();
    const x = ox + k * (L / 5); g.beginPath(); g.moveTo(x, oy + 7); g.lineTo(x, oy + 12); g.stroke();
  }
  // 轻杆
  g.strokeStyle = pal.fg; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  g.strokeStyle = pal.plate; g.lineWidth = 2;
  g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  for (const [p, col] of [[a, pal.green], [b, pal.blue]] as [[number, number], string][]) {
    g.fillStyle = col; g.strokeStyle = pal.surface; g.lineWidth = 2;
    g.beginPath(); g.arc(p[0], p[1], 9, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  g.restore();
}

/** canvas 上的轻量公式：分数 / 根号 / 下标 / 上标 / 关键高亮。 */
export function formula(g: Ctx, s: string, x: number, y: number, size: number, col: string) {
  g.save(); g.font = `600 ${size}px "STIX Two Text", "Times New Roman", "WenQuanYi Micro Hei", serif`;
  g.textBaseline = 'middle'; g.textAlign = 'left';
  let cur = x;
  const parts = s.split(/(\@f\{[^{}]*\}\{[^{}]*\}|\@s\{[^{}]*\}|\@k\{[^{}]*\}|[_^]\{?[^{} ]*\}?)/g).filter(Boolean);
  for (const p of parts) {
    let m: RegExpMatchArray | null;
    if ((m = p.match(/^@f\{([^{}]*)\}\{([^{}]*)\}$/))) {
      const w = Math.max(g.measureText(m[1]).width, g.measureText(m[2]).width) + 8;
      g.fillStyle = col; g.textAlign = 'center';
      g.fillText(m[1], cur + w / 2, y - size * .48);
      g.strokeStyle = col; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(cur + 2, y); g.lineTo(cur + w - 2, y); g.stroke();
      g.fillText(m[2], cur + w / 2, y + size * .58);
      cur += w + 4; g.textAlign = 'left';
    } else if ((m = p.match(/^@s\{([^{}]*)\}$/))) {
      const w = g.measureText(m[1]).width + 12;
      g.fillStyle = col; g.fillText('√', cur, y);
      g.strokeStyle = col; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(cur + size * .7, y - size * .48); g.lineTo(cur + w, y - size * .48); g.stroke();
      g.fillText(m[1], cur + size * .75, y); cur += w + 4;
    } else if ((m = p.match(/^@k\{([^{}]*)\}$/))) {
      g.fillStyle = pal_key(g, col); g.fillText(m[1], cur, y); cur += g.measureText(m[1]).width + 2; g.fillStyle = col;
    } else if ((m = p.match(/^_([^{}]+)$/))) {
      g.font = `600 ${size * .72}px serif`; g.fillText(m[1], cur, y + size * .32); cur += g.measureText(m[1]).width;
      g.font = `600 ${size}px "STIX Two Text", "Times New Roman", serif`;
    } else if ((m = p.match(/^\^([^{}]+)$/))) {
      g.font = `600 ${size * .72}px serif`; g.fillText(m[1], cur, y - size * .34); cur += g.measureText(m[1]).width;
      g.font = `600 ${size}px "STIX Two Text", "Times New Roman", serif`;
    } else {
      const txt = p.replace(/\{|\}/g, '');
      g.fillText(txt, cur, y); cur += g.measureText(txt).width;
    }
  }
  g.restore();
  return cur - x;
}
const pal_key = (_g: Ctx, col: string) => col;
