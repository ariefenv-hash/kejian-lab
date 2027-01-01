/**
 * 演示逻辑层 · 实验：探究平抛运动的特点（本站自编纯函数）
 *
 * 只实现公共物理结论：平抛/斜抛的参数方程、频闪等时点、Δy=gT² 判据、
 * 等时间隔取点 y:4y:9y、以及「安装检查」对轨迹的可视化影响。
 * 与资料对照见 docs/资料对照-平抛实验.md；文字、情境、题目不在本文件。
 */

export const G = 9.8;

/** 三种实验方案：斜槽描迹 / 频闪照相 / 对比法。 */
export type Apparatus = 'chute' | 'flash' | 'compare';

/** 安装与操作的细致项，逐条对应资料里的「注意事项」。 */
export interface InstallChecks {
  /** 斜槽末端切线水平（把小球放在末端水平段，静止即水平） */
  level: boolean;
  /** 背板竖直、用铅垂线检查坐标纸竖线 */
  vertical: boolean;
  /** 每次从斜槽上同一位置由静止释放 */
  sameSpot: boolean;
  /** 原点取出槽口时球心在背板上的投影，而非槽口端点 */
  centerOrigin: boolean;
  /** 小球运动时不与木板/白纸摩擦 */
  noFriction: boolean;
}

export const DEFAULT_CHECKS: InstallChecks = {
  level: true, vertical: true, sameSpot: true, centerOrigin: true, noFriction: true,
};

export interface ProjectileParams {
  /** 水平初速度 m/s */
  v0: number;
  /** 末端倾角（度）：正=上仰，负=下俯；level=true 时被安装检查钳为 0 */
  tiltDeg: number;
  /** 释放高度 m：影响描点覆盖范围与 3D 起始位置，本站不把它与 v0 物理耦合（演示简化） */
  release: number;
  /** 频闪周期 s */
  T: number;
  /** 归一化播放进度 0..1 */
  t: number;
  apparatus: Apparatus;
  checks: InstallChecks;
}

export const DEFAULT_PARAMS: ProjectileParams = {
  v0: 1.6, tiltDeg: 0, release: 0.5, T: 0.05, t: 0,
  apparatus: 'chute', checks: DEFAULT_CHECKS,
};

export interface Pt { x: number; y: number }

export interface StrobePoint extends Pt {
  i: number; t: number;
  /** 相对上一帧的水平/竖直位移（m） */
  dx: number; dy: number;
}

export interface EqualTimePoint extends Pt { n: number; t: number }

export interface ProjectileState {
  /** 有效初速度分量（y 向下为正） */
  vx0: number; vy0: number;
  tilt: number;
  /** 飞行时长（到 y=1.8 m 背板底或由装置高度定） */
  duration: number;
  /** 当前时刻位置 */
  px: number; py: number;
  /** 轨迹采样（平滑曲线用） */
  path: Pt[];
  /** 频闪曝光点 / 描迹印迹（含安装误差扰动） */
  marks: StrobePoint[];
  /** 等时间间隔点：y、4y、9y … 对应 t=nT */
  equal: EqualTimePoint[];
  /** 相邻竖直位移差，理论值 gT² */
  deltaY: number;
  /** 由数据反推的重力加速度 */
  gMeasured: number;
  /** 水平位移与判据 */
  horizontalStep: number;
  /** 落地/到背板底的水平射程 */
  range: number;
  /** 安装检查失败项（用于状态框与故障图） */
  faults: string[];
  /** 装置是否正常 */
  valid: boolean;
  /** 结论文本（纯中文，公式由 DOM 侧 LaTeX 呈现） */
  conclusion: string;
}

/** 落地/背板底高度：1.8 m 约为一张竖放坐标纸的可描范围。 */
const BOARD_H = 1.8;

/** 确定性扰动：同一位置释放被破坏时，印迹散乱但每次刷新一致，便于截图核对。 */
function jitter(i: number, amp: number): number {
  const a = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return (a - Math.floor(a) - 0.5) * 2 * amp;
}

/** 位置：平抛 x=v0t、y=½gt²；斜抛叠加初速度竖直分量。摩擦关闭时水平速度指数衰减。 */
function pos(p: ProjectileParams, vx0: number, vy0: number, time: number): Pt {
  const damp = p.checks.noFriction ? 1 : 0.72;
  const x = damp > 0.99
    ? vx0 * time
    : vx0 * (1 - Math.exp(-damp * time)) / damp;
  const y = vy0 * time + 0.5 * G * time * time;
  return { x, y };
}

export function projectileState(p: ProjectileParams): ProjectileState {
  const c = p.checks;
  const faults: string[] = [];
  // 末端切线水平：按规范安装时倾角钳为 0；否则滑块给出的倾角生效，轨迹变斜抛
  const tilt = c.level ? 0 : p.tiltDeg;
  const rad = tilt * Math.PI / 180;
  const vx0 = p.v0 * Math.cos(rad);
  // y 向下为正：上仰时竖直初速度为负
  const vy0 = -p.v0 * Math.sin(rad);
  if (!c.level) faults.push('末端切线不水平：小球做斜抛');
  if (!c.vertical) faults.push('背板不竖直：y 轴与重垂线不平行');
  if (!c.sameSpot) faults.push('释放位置不同：每次初速度不同');
  if (!c.centerOrigin) faults.push('原点取槽口端点：坐标整体偏移');
  if (!c.noFriction) faults.push('小球接触纸面：受摩擦阻力');

  // 求到达背板底的时间：½gt² + vy0 t = BOARD_H
  const disc = vy0 * vy0 + 2 * G * BOARD_H;
  const duration = (Math.sqrt(disc) - vy0) / G;
  const T = Math.max(0.02, p.T);
  const nFrames = Math.max(3, Math.min(14, Math.floor(duration / T)));
  const path: Pt[] = [];
  for (let k = 0; k <= 60; k++) {
    const tm = duration * k / 60;
    path.push(pos(p, vx0, vy0, tm));
  }

  // 等时点（频闪曝光 / 描迹印迹）：安装检查失败时给确定性扰动
  const marks: StrobePoint[] = [];
  for (let i = 0; i <= nFrames; i++) {
    const tm = i * T;
    const base = pos(p, vx0, vy0, Math.min(tm, duration));
    const spread = c.sameSpot ? 0 : 0.055;
    const originShift = c.centerOrigin ? 0 : 0.035; // 球心投影与槽口端点之差
    const boardSkew = c.vertical ? 0 : 0.06 * (i / Math.max(1, nFrames));
    const x = base.x + jitter(i, spread) + originShift + boardSkew;
    const y = base.y + jitter(i + 31, spread * 0.6) - originShift * 0.4;
    const prev = i > 0 ? marks[i - 1] : null;
    marks.push({ i, t: tm, x, y, dx: prev ? x - prev.x : 0, dy: prev ? y - prev.y : 0 });
  }

  // 等时间间隔点 y、4y、9y（t=nT），不含扰动，供「规范安装」对照
  const equal: EqualTimePoint[] = [];
  for (let n = 1; n <= 4; n++) {
    const tm = n * T;
    if (tm > duration) break;
    const q = pos(p, vx0, vy0, tm);
    equal.push({ n, t: tm, ...q });
  }

  // 判据：水平相邻位移近似相等、竖直相邻位移差约 gT²
  const horizontalStep = vx0 * T;
  const deltaY = G * T * T;
  const last = marks[marks.length - 1];
  const range = last ? last.x : pos(p, vx0, vy0, duration).x;
  const now = p.t * duration;
  const cur = pos(p, vx0, vy0, now);

  const valid = faults.length === 0;
  const conclusion = p.apparatus === 'compare'
    ? (valid ? '两球同时落地：竖直分运动是自由落体，与水平初速度无关' : '装置未调好，对比结论不可靠')
    : p.apparatus === 'flash'
      ? (valid ? '水平等间距、Δy 恒定：水平匀速、竖直匀加速' : '存在安装误差，频闪点不再满足判据')
      : (valid ? '等时间点水平位移相等：水平分运动为匀速直线运动' : '安装检查未通过，描点无法落在平滑曲线上');

  return {
    vx0, vy0, tilt, duration, px: cur.x, py: cur.y,
    path, marks, equal, deltaY, gMeasured: deltaY / (T * T),
    horizontalStep, range, faults, valid, conclusion,
  };
}

/** 装置是否正常（供矩阵巡检与静态校验消费）。 */
export function checkLabel(key: keyof InstallChecks): string {
  return ({
    level: '末端切线水平', vertical: '背板竖直/铅垂线', sameSpot: '同一位置由静止释放',
    centerOrigin: '原点取球心投影', noFriction: '不接触纸面',
  } as Record<keyof InstallChecks, string>)[key];
}
