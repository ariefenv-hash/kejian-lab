/**
 * 演示逻辑层 · 实验：探究平抛运动的特点（物理耦合高精度内核）
 *
 * 物理特性：
 * 1. 实心钢球沿斜槽滚落的转动惯量耦合：mgh·η = ½mv₀² + ½(2/5 mr²)ω² ⇒ v₀ = √(10/7 · g · h · η)
 * 2. 斜槽倾斜角 θ 产生真实斜抛：vx0 = v0 cosθ，vy0 = -v0 sinθ
 * 3. 背板不竖直（偏角 φ=6°）时在背板坐标系内引入真实横向重力分量 g sinφ 与 g cosφ
 * 4. 释放位置不一致时每次实验对应不同初始高度与不同抛物线族（无伪随机抖动）
 * 5. 原点取槽口端点而非球心投影时，整体测量坐标产生球半径 r 偏移，破坏 y₁:y₂:y₃ = 1:4:9
 * 6. 小球与木板/白纸摩擦接触时，采用 4 阶 Runge-Kutta 数值积分求解受阻动力学
 * 7. 斜槽描迹模式下求解抛物线与倾斜挡板 N 的精确交点，支持手动放球留痕与最小二乘拟合反演
 */

export const DEFAULT_G = 9.8;
export const G = DEFAULT_G;

/** 实心钢球沿槽无滑滚动的能量转换系数：1 / (1 + 2/5) = 5/7，乘滚动机械效率 η = 0.92 */
const ROLLING_EFFICIENCY = 0.92;
const ROLLING_FACTOR = (10 / 7) * ROLLING_EFFICIENCY; // v0^2 = ROLLING_FACTOR * g * h
const BALL_RADIUS_OFFSET = 0.042; // 演示级可观测球心投影偏移量 (m)
const BOARD_TILT_RAD = (6 * Math.PI) / 180; // 背板不竖直时的偏斜角 6°

/** 三种实验方案：斜槽描迹 / 频闪照相 / 对比法。 */
export type Apparatus = 'chute' | 'flash' | 'compare';

/** 安装与操作的细致项，逐条对应教材「注意事项」。 */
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
  level: true,
  vertical: true,
  sameSpot: true,
  centerOrigin: true,
  noFriction: true,
};

export interface RecordedMark {
  id: number;
  x: number;
  y: number;
  t: number;
  stopY: number;
  v0Used: number;
  valid: boolean;
}

export interface ProjectileParams {
  /** 水平/出口初速度 m/s */
  v0: number;
  /** 末端倾角（度）：正=上仰，负=下俯；level=true 时被安装检查钳为 0 */
  tiltDeg: number;
  /**
   * 物理意义随方案不同而真实耦合：
   * - chute / flash: 斜槽上释放点相对槽口高度 h (m) 或等效释放高度
   * - compare: 装置距桌面/落地基准面的竖直高度 H (m)
   */
  release: number;
  /** 频闪周期 s */
  T: number;
  /** 重力加速度 m/s² */
  g: number;
  /** 倾斜挡板 N 的竖直位置 (m)，用于斜槽描迹留痕 */
  stopY: number;
  /** 归一化播放进度 0..1 */
  t: number;
  apparatus: Apparatus;
  checks: InstallChecks;
}

/** 根据释放高度 h 反推实心球滚落出口速度 v0 */
export function v0FromReleaseHeight(h: number, g = DEFAULT_G): number {
  return Math.sqrt(Math.max(0.01, ROLLING_FACTOR * g * h));
}

/** 根据出口速度 v0 反推对应的斜槽释放高度 h */
export function releaseHeightFromV0(v0: number, g = DEFAULT_G): number {
  return (v0 * v0) / (ROLLING_FACTOR * g);
}

export const DEFAULT_PARAMS: ProjectileParams = {
  v0: 1.6,
  tiltDeg: 0,
  release: Number(releaseHeightFromV0(1.6, DEFAULT_G).toFixed(3)),
  T: 0.05,
  g: DEFAULT_G,
  stopY: 0.9,
  t: 0,
  apparatus: 'chute',
  checks: DEFAULT_CHECKS,
};

export interface Pt {
  x: number;
  y: number;
}

export interface StrobePoint extends Pt {
  i: number;
  t: number;
  vx: number;
  vy: number;
  speed: number;
  /** 相对上一帧的水平/竖直位移（m） */
  dx: number;
  dy: number;
  /** 二阶差分 Δ²y = Δy_i - Δy_{i-1}，用于检验 Δy = gT² */
  d2y: number | null;
  /** 该点所在试次的实际初速度（当 sameSpot=false 时各点属于不同抛物线） */
  trialV0: number;
}

export interface EqualTimePoint extends Pt {
  n: number;
  t: number;
  ratioY: number;
}

export interface RegressionResult {
  /** y = a * x^2 拟合系数 */
  slopeYX2: number;
  /** y = a*x^2 + b*x + c 的相关性 R² */
  rSquared: number;
  /** 由拟合斜率反推的初速度 m/s */
  fittedV0: number;
  /** 由 Δ²y 反推的重力加速度 m/s² */
  fittedG: number;
  /** 散点相对理想抛物线的 RMS 偏差 (m) */
  rmsError: number;
}

export interface InstantKinematics {
  t: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  speed: number;
  /** 速度偏角 α = atan2(vy, vx) (deg) */
  velocityAngleDeg: number;
  /** 位移偏角 β = atan2(py, px) (deg) */
  displacementAngleDeg: number;
  /** 单位质量动能 J/kg */
  ekPerKg: number;
  /** 单位质量相对抛出点重力势能变化 -g*y (J/kg) */
  epDropPerKg: number;
}

export interface ProjectileState {
  /** 有效初速度分量（y 向下为正） */
  vx0: number;
  vy0: number;
  tilt: number;
  /** 背板倾斜角 (rad) */
  boardSkewRad: number;
  /** 有效竖直行程高度 (m) */
  boardHeight: number;
  /** 飞行总时长 (s) */
  duration: number;
  /** 若上仰斜抛，达到最高点的时间和高度；否则 null */
  apex: { t: number; x: number; y: number } | null;
  /** 当前时刻位置与瞬时动力学 */
  px: number;
  py: number;
  kinematics: InstantKinematics;
  /** 轨迹采样（平滑曲线用） */
  path: Pt[];
  /** 若 sameSpot=false，展示多条不同释放高度对应的抛物线族 */
  trialPaths: Pt[][];
  /** 频闪曝光点 / 描迹等时点 */
  marks: StrobePoint[];
  /** 当前档板 N 与抛物线的精确交点（斜槽描迹用） */
  stopHit: { x: number; y: number; t: number; valid: boolean } | null;
  /** 等时间间隔点：y、4y、9y … 对应 t=nT */
  equal: EqualTimePoint[];
  /** 理论 Δy = gT² */
  deltaY: number;
  /** 实测平均 Δ²y */
  measuredDeltaY: number;
  /** 由数据反推的重力加速度 */
  gMeasured: number;
  /** 水平单步理论位移 */
  horizontalStep: number;
  /** 落地/到背板底的水平射程 */
  range: number;
  /** 线性拟合与误差分析 */
  regression: RegressionResult;
  /** 安装检查失败项 */
  faults: string[];
  /** 装置是否规范 */
  valid: boolean;
  /** 结论文本 */
  conclusion: string;
}

export const BOARD_W = 1.4;
export const BOARD_H = 1.8;

/** 确定性释放位置偏移量（m）：当 sameSpot=false 时，每次放球偏移量稳定可复现 */
const RELEASE_PERTURBATIONS = [0, 0.055, -0.048, 0.072, -0.062, 0.044, -0.075, 0.06, -0.038, 0.052, -0.058, 0.068, -0.045, 0.04, -0.05];

/**
 * 物理核心积分器：
 * - 当 noFriction=true 时，在背板坐标系 (x', y') 内解析求解（含背板倾斜分量 g sinφ, g cosφ 与原点偏移）
 * - 当 noFriction=false 时，用 RK4 数值积分纸面摩擦与空气二次阻力
 */
function simulateStepTrajectory(
  vx0: number,
  vy0: number,
  g: number,
  boardSkewRad: number,
  originShiftX: number,
  originShiftY: number,
  withFriction: boolean,
  maxTime: number,
  steps = 120
): { t: number; x: number; y: number; vx: number; vy: number }[] {
  const gx = g * Math.sin(boardSkewRad);
  const gy = g * Math.cos(boardSkewRad);
  const dt = maxTime / steps;
  const pts: { t: number; x: number; y: number; vx: number; vy: number }[] = [];

  if (!withFriction) {
    for (let k = 0; k <= steps; k++) {
      const t = k * dt;
      const x = originShiftX + vx0 * t + 0.5 * gx * t * t;
      const y = originShiftY + vy0 * t + 0.5 * gy * t * t;
      const vx = vx0 + gx * t;
      const vy = vy0 + gy * t;
      pts.push({ t, x, y, vx, vy });
    }
    return pts;
  }

  // RK4 数值积分：纸面滑动摩擦 μk*g（反向于速度） + 二次阻尼 cd*|v|*v
  const muG = 0.24 * g; // 与白纸/木板轻微擦碰的等效滑动摩擦减速度
  const cd = 0.18;
  const accel = (vx: number, vy: number): [number, number] => {
    const sp = Math.hypot(vx, vy);
    if (sp < 1e-4) return [gx, gy];
    const ax = gx - (muG * (vx / sp) + cd * sp * vx);
    const ay = gy - (muG * (vy / sp) + cd * sp * vy);
    return [ax, ay];
  };

  let x = originShiftX;
  let y = originShiftY;
  let vx = vx0;
  let vy = vy0;
  pts.push({ t: 0, x, y, vx, vy });

  const subSteps = 4;
  const subDt = dt / subSteps;
  for (let k = 1; k <= steps; k++) {
    for (let s = 0; s < subSteps; s++) {
      const [ax1, ay1] = accel(vx, vy);
      const [ax2, ay2] = accel(vx + 0.5 * subDt * ax1, vy + 0.5 * subDt * ay1);
      const [ax3, ay3] = accel(vx + 0.5 * subDt * ax2, vy + 0.5 * subDt * ay2);
      const [ax4, ay4] = accel(vx + subDt * ax3, vy + subDt * ay3);

      x += (subDt / 6) * (vx + 2 * (vx + 0.5 * subDt * ax1) + 2 * (vx + 0.5 * subDt * ax2) + (vx + subDt * ax3));
      y += (subDt / 6) * (vy + 2 * (vy + 0.5 * subDt * ay1) + 2 * (vy + 0.5 * subDt * ay2) + (vy + subDt * ay3));
      vx += (subDt / 6) * (ax1 + 2 * ax2 + 2 * ax3 + ax4);
      vy += (subDt / 6) * (ay1 + 2 * ay2 + 2 * ay3 + ay4);
    }
    pts.push({ t: k * dt, x, y, vx, vy });
  }
  return pts;
}

/** 从离散仿真采样中按时间线性插值 */
function sampleTrajectory(
  traj: { t: number; x: number; y: number; vx: number; vy: number }[],
  time: number
): { x: number; y: number; vx: number; vy: number } {
  if (traj.length === 0) return { x: 0, y: 0, vx: 0, vy: 0 };
  if (time <= 0) return traj[0];
  const last = traj[traj.length - 1];
  if (time >= last.t) return last;
  const ratio = (time / last.t) * (traj.length - 1);
  const i = Math.min(traj.length - 2, Math.floor(ratio));
  const f = ratio - i;
  const a = traj[i];
  const b = traj[i + 1];
  return {
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    vx: a.vx + (b.vx - a.vx) * f,
    vy: a.vy + (b.vy - a.vy) * f,
  };
}

/** 求解抛物线与倾斜挡板 N（y = stopY + 0.22*(x - 0.55) 或近似水平拦截线）的交点 */
export function solveStopPlateHit(
  traj: { t: number; x: number; y: number; vx: number; vy: number }[],
  stopY: number
): { x: number; y: number; t: number; valid: boolean } | null {
  // 倾斜挡板 N 在世界坐标下沿 y = stopY + 0.18 * (x - 0.65)
  const plateYAt = (x: number) => stopY + 0.18 * (x - 0.65);
  for (let i = 1; i < traj.length; i++) {
    const p0 = traj[i - 1];
    const p1 = traj[i];
    const d0 = p0.y - plateYAt(p0.x);
    const d1 = p1.y - plateYAt(p1.x);
    if (d0 <= 0 && d1 >= 0 && p1.vy > 0) {
      const f = d0 === d1 ? 0 : -d0 / (d1 - d0);
      const x = p0.x + (p1.x - p0.x) * f;
      const y = p0.y + (p1.y - p0.y) * f;
      const t = p0.t + (p1.t - p0.t) * f;
      return { x, y, t, valid: x >= 0.04 && x <= BOARD_W + 0.15 && y >= 0.05 && y <= BOARD_H };
    }
  }
  return null;
}

/** 计算单次试次的出射点与印迹（用于手动点击“放球留痕”） */
export function simulateSingleDropAtStop(
  p: ProjectileParams,
  trialIndex: number
): RecordedMark | null {
  const c = p.checks;
  const tilt = c.level ? 0 : p.tiltDeg;
  const rad = (tilt * Math.PI) / 180;
  const g = p.g || DEFAULT_G;
  const baseH = p.apparatus === 'compare' ? 0.25 : p.release;
  const dh = c.sameSpot ? 0 : RELEASE_PERTURBATIONS[trialIndex % RELEASE_PERTURBATIONS.length];
  const trialH = Math.max(0.05, baseH + dh);
  const trialV0 = c.sameSpot ? p.v0 : v0FromReleaseHeight(trialH, g);
  const vx0 = trialV0 * Math.cos(rad);
  const vy0 = -trialV0 * Math.sin(rad);
  const boardSkewRad = c.vertical ? 0 : BOARD_TILT_RAD;
  const shift = c.centerOrigin ? 0 : BALL_RADIUS_OFFSET;
  const estDur = (Math.sqrt(vy0 * vy0 + 2 * g * BOARD_H) - vy0) / g;
  const traj = simulateStepTrajectory(vx0, vy0, g, boardSkewRad, shift, shift, !c.noFriction, estDur * 1.15, 160);
  const hit = solveStopPlateHit(traj, p.stopY);
  if (!hit) return null;
  return {
    id: trialIndex,
    x: hit.x,
    y: hit.y,
    t: hit.t,
    stopY: p.stopY,
    v0Used: trialV0,
    valid: c.level && c.vertical && c.sameSpot && c.centerOrigin && c.noFriction,
  };
}

/** 最小二乘法：对 (x², y) 做线性回归检验抛物线规律 y = k·x² + b */
function computeRegression(marks: StrobePoint[], idealV0: number, g: number, T: number): RegressionResult {
  const pts = marks.filter((m) => m.i > 0 && m.x > 0.01 && m.y > 0.005);
  if (pts.length < 2) {
    return {
      slopeYX2: g / (2 * idealV0 * idealV0),
      rSquared: 1,
      fittedV0: idealV0,
      fittedG: g,
      rmsError: 0,
    };
  }
  const n = pts.length;
  const xs2 = pts.map((p) => p.x * p.x);
  const ys = pts.map((p) => p.y);
  const meanX2 = xs2.reduce((s, v) => s + v, 0) / n;
  const meanY = ys.reduce((s, v) => s + v, 0) / n;

  let num = 0;
  let den = 0;
  let sst = 0;
  for (let i = 0; i < n; i++) {
    num += (xs2[i] - meanX2) * (ys[i] - meanY);
    den += (xs2[i] - meanX2) ** 2;
    sst += (ys[i] - meanY) ** 2;
  }
  const slope = den > 1e-10 ? num / den : g / (2 * idealV0 * idealV0);
  const intercept = meanY - slope * meanX2;

  let sse = 0;
  let rmsSum = 0;
  for (let i = 0; i < n; i++) {
    const pred = slope * xs2[i] + intercept;
    sse += (ys[i] - pred) ** 2;
    const idealY = (g / (2 * idealV0 * idealV0)) * xs2[i];
    rmsSum += (ys[i] - idealY) ** 2;
  }
  const rSquared = sst > 1e-10 ? Math.max(0, Math.min(1, 1 - sse / sst)) : 1;
  const fittedV0 = slope > 1e-5 ? Math.sqrt(g / (2 * slope)) : idealV0;

  const d2ys = marks.map((m) => m.d2y).filter((v): v is number => v !== null);
  const avgD2y = d2ys.length ? d2ys.reduce((s, v) => s + v, 0) / d2ys.length : g * T * T;
  const fittedG = avgD2y / (T * T);

  return {
    slopeYX2: slope,
    rSquared,
    fittedV0,
    fittedG,
    rmsError: Math.sqrt(rmsSum / n),
  };
}

export function projectileState(p: ProjectileParams): ProjectileState {
  const c = p.checks;
  const g = p.g || DEFAULT_G;
  const faults: string[] = [];

  const tilt = c.level ? 0 : p.tiltDeg;
  const rad = (tilt * Math.PI) / 180;
  const vx0 = p.v0 * Math.cos(rad);
  const vy0 = -p.v0 * Math.sin(rad); // y 向下为正：上仰时 vy0 < 0
  const boardSkewRad = c.vertical ? 0 : BOARD_TILT_RAD;
  const originShift = c.centerOrigin ? 0 : BALL_RADIUS_OFFSET;

  if (!c.level) faults.push('末端切线不水平：小球做斜抛运动');
  if (!c.vertical) faults.push('背板不竖直：坐标纸 y 轴与重垂线成 6° 夹角');
  if (!c.sameSpot) faults.push('释放位置不同：各次初速度 v₀ 离散，落点分属不同抛物线');
  if (!c.centerOrigin) faults.push('原点取槽口端点：整条轨迹偏置球半径 r');
  if (!c.noFriction) faults.push('小球接触纸面：滑擦阻力导致 Δx 衰减、Δy < gT²');

  // compare 模式下 release 控制装置距桌面/落地的高度 H
  const boardHeight = p.apparatus === 'compare' ? Math.max(0.4, Math.min(BOARD_H, p.release)) : BOARD_H;
  const gy = g * Math.cos(boardSkewRad);
  const disc = vy0 * vy0 + 2 * gy * boardHeight;
  const baseDuration = (Math.sqrt(disc) - vy0) / gy;
  // 若有阻力，落地时间略微拉长
  const simMaxTime = c.noFriction ? baseDuration : baseDuration * 1.16;

  const fullTraj = simulateStepTrajectory(
    vx0,
    vy0,
    g,
    boardSkewRad,
    originShift,
    originShift,
    !c.noFriction,
    simMaxTime,
    120
  );

  // 如果存在摩擦，寻找实际到达 y = boardHeight 的精确时刻
  let duration = baseDuration;
  if (!c.noFriction) {
    const idx = fullTraj.findIndex((pt) => pt.y >= boardHeight + originShift);
    if (idx > 0) {
      const a = fullTraj[idx - 1];
      const b = fullTraj[idx];
      const f = (boardHeight + originShift - a.y) / Math.max(1e-6, b.y - a.y);
      duration = a.t + (b.t - a.t) * f;
    } else {
      duration = simMaxTime;
    }
  }

  const path: Pt[] = [];
  for (let k = 0; k <= 72; k++) {
    const tm = (duration * k) / 72;
    const s = sampleTrajectory(fullTraj, tm);
    path.push({ x: s.x, y: s.y });
  }

  // 上仰斜抛最高点
  let apex: { t: number; x: number; y: number } | null = null;
  if (vy0 < -0.01) {
    const tApex = -vy0 / gy;
    const sApex = sampleTrajectory(fullTraj, tApex);
    apex = { t: tApex, x: sApex.x, y: sApex.y };
  }

  const T = Math.max(0.02, p.T);
  const nFrames = Math.max(3, Math.min(16, Math.floor(duration / T)));

  // 多试次抛物线族（仅在 sameSpot = false 时生成，用来直观解释散点来源）
  const trialPaths: Pt[][] = [];
  const trialTrajs: { t: number; x: number; y: number; vx: number; vy: number }[][] = [];
  if (!c.sameSpot) {
    for (let i = 0; i < 6; i++) {
      const dh = RELEASE_PERTURBATIONS[i + 1];
      const hTrial = Math.max(0.05, p.release + dh);
      const v0Trial = v0FromReleaseHeight(hTrial, g);
      const tr = simulateStepTrajectory(
        v0Trial * Math.cos(rad),
        -v0Trial * Math.sin(rad),
        g,
        boardSkewRad,
        originShift,
        originShift,
        !c.noFriction,
        duration,
        64
      );
      trialTrajs.push(tr);
      trialPaths.push(tr.map((q) => ({ x: q.x, y: q.y })));
    }
  }

  // 等时点（频闪曝光 / 描迹等时点）
  const marks: StrobePoint[] = [];
  for (let i = 0; i <= nFrames; i++) {
    const tm = Math.min(i * T, duration);
    let sample = sampleTrajectory(fullTraj, tm);
    let trialV0 = p.v0;

    if (!c.sameSpot && i > 0) {
      const trIdx = (i - 1) % trialTrajs.length;
      const dh = RELEASE_PERTURBATIONS[trIdx + 1];
      trialV0 = v0FromReleaseHeight(Math.max(0.05, p.release + dh), g);
      sample = sampleTrajectory(trialTrajs[trIdx], tm);
    }

    const prev = i > 0 ? marks[i - 1] : null;
    const dx = prev ? sample.x - prev.x : 0;
    const dy = prev ? sample.y - prev.y : 0;
    const d2y = i >= 2 && prev ? dy - prev.dy : null;

    marks.push({
      i,
      t: tm,
      x: sample.x,
      y: sample.y,
      vx: sample.vx,
      vy: sample.vy,
      speed: Math.hypot(sample.vx, sample.vy),
      dx,
      dy,
      d2y,
      trialV0,
    });
  }

  // 等时间间隔对照点（y, 4y, 9y, 16y）
  const equal: EqualTimePoint[] = [];
  for (let n = 1; n <= 4; n++) {
    const tm = n * T;
    if (tm > duration) break;
    const s = sampleTrajectory(fullTraj, tm);
    equal.push({ n, t: tm, x: s.x, y: s.y, ratioY: n * n });
  }

  const stopHit = solveStopPlateHit(fullTraj, p.stopY);

  const now = p.t * duration;
  const cur = sampleTrajectory(fullTraj, now);
  const speed = Math.hypot(cur.vx, cur.vy);
  const kinematics: InstantKinematics = {
    t: now,
    px: cur.x,
    py: cur.y,
    vx: cur.vx,
    vy: cur.vy,
    speed,
    velocityAngleDeg: (Math.atan2(cur.vy, Math.max(1e-4, cur.vx)) * 180) / Math.PI,
    displacementAngleDeg:
      Math.hypot(cur.x - originShift, cur.y - originShift) > 1e-4
        ? (Math.atan2(cur.y - originShift, Math.max(1e-4, cur.x - originShift)) * 180) / Math.PI
        : 0,
    ekPerKg: 0.5 * speed * speed,
    epDropPerKg: g * Math.max(0, cur.y - originShift),
  };

  const deltaY = g * T * T;
  const d2ys = marks.map((m) => m.d2y).filter((v): v is number => v !== null);
  const measuredDeltaY = d2ys.length ? d2ys.reduce((a, b) => a + b, 0) / d2ys.length : deltaY;
  const horizontalStep = vx0 * T;
  const endPt = path[path.length - 1] ?? { x: cur.x, y: cur.y };
  const range = endPt.x;
  const regression = computeRegression(marks, p.v0, g, T);
  const valid = faults.length === 0;

  const conclusion =
    p.apparatus === 'compare'
      ? valid
        ? '两球同高度同时释放、始终位于同一水平线并同时落地 ⇒ 竖直分运动为自由落体'
        : '装置存在安装偏差，竖直同时落地对比结论不可靠'
      : p.apparatus === 'flash'
        ? valid
          ? `水平等间距 Δx=${horizontalStep.toFixed(3)} m、逐差 Δ²y=${measuredDeltaY.toFixed(4)} m，y-x² 线性相关 R²=${regression.rSquared.toFixed(4)}`
          : '存在安装或摩擦误差，频闪等距判据与 y ∝ x² 线性度受损'
        : valid
          ? '等时间间隔取点呈 y:4y:9y 且 Δx 相等 ⇒ 水平匀速、轨迹为标准抛物线'
          : '安装检查未通过，描点不再落在单一标准抛物线上';

  return {
    vx0,
    vy0,
    tilt,
    boardSkewRad,
    boardHeight,
    duration,
    apex,
    px: cur.x,
    py: cur.y,
    kinematics,
    path,
    trialPaths,
    marks,
    stopHit,
    equal,
    deltaY,
    measuredDeltaY,
    gMeasured: regression.fittedG,
    horizontalStep,
    range,
    regression,
    faults,
    valid,
    conclusion,
  };
}

export function checkLabel(key: keyof InstallChecks): string {
  return (
    {
      level: '末端切线水平',
      vertical: '背板竖直 / 铅垂线',
      sameSpot: '同一位置由静止释放',
      centerOrigin: '原点取球心投影',
      noFriction: '不接触纸面',
    } as Record<keyof InstallChecks, string>
  )[key];
}

export function checkDetail(key: keyof InstallChecks): string {
  return (
    {
      level: '把钢球轻放末端水平段能保持静止，否则做斜抛',
      vertical: '用铅垂线校准坐标纸竖线，防止横向重力分量',
      sameSpot: '保证每次滚落初速度 v₀ 一致，斜槽是否光滑不影响',
      centerOrigin: '坐标原点设在槽口出射时球心在纸面上的垂直投影',
      noFriction: '防止纸面摩擦消耗机械能、破坏水平匀速条件',
    } as Record<keyof InstallChecks, string>
  )[key];
}
