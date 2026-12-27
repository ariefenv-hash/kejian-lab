/**
 * 演示逻辑层 · 运动的合成与分解
 *
 * 只实现公共物理知识（矢量合成、平行四边形定则、渡河两类极值），
 * 是本站自行编写的纯函数模型，不引用任何外部课件实现。
 */

export interface WaxParams {
  /** 水平方向分速度（玻璃管随水平台移动）m/s */
  vx: number;
  /** 竖直方向分速度（蜡块相对管上浮）m/s */
  vy: number;
  /** 管长 m */
  length: number;
  /** 归一化播放进度 0..1 */
  t: number;
}

export interface WaxState {
  x: number; y: number;
  speed: number; angleDeg: number;
  totalTime: number; now: number;
}

/** 蜡块：两个互相垂直的匀速直线运动叠加，合运动仍是匀速直线。 */
export function waxState(p: WaxParams): WaxState {
  const totalTime = p.length / Math.max(p.vy, 0.01);
  const now = p.t * totalTime;
  return {
    x: p.vx * now, y: p.vy * now,
    speed: Math.hypot(p.vx, p.vy),
    angleDeg: Math.atan2(p.vy, Math.max(p.vx, 1e-6)) * 180 / Math.PI,
    totalTime, now,
  };
}

export interface RiverParams {
  /** 河宽 m */
  width: number;
  /** 船相对水的速度大小 m/s */
  boatSpeed: number;
  /** 水流速度 m/s（沿 +x） */
  current: number;
  /** 船头相对「正对岸」方向的偏角（度）：正=偏上游(左)，负=偏下游(右)，与 bx=-v·sinθ 一致 */
  headingDeg: number;
  /** 归一化播放进度 0..1 */
  t: number;
}

export interface RiverState {
  /** 船相对水的速度分量 */
  bx: number; by: number;
  /** 合速度分量（对地） */
  vx: number; vy: number;
  /** 渡河时间 s */
  time: number;
  /** 到达对岸时的下游漂移 m，负值代表偏向上游 */
  drift: number;
  /** 实际航程 m */
  distance: number;
  /** 当前时刻位置 */
  px: number; py: number;
  now: number;
  /** 两类极值判据 */
  minTime: number;
  minDistance: number;
  canGoStraight: boolean;
  straightHeadingDeg: number;
}

/** 小船渡河：船速矢量与水流矢量按平行四边形定则相加。 */
export function riverState(p: RiverParams): RiverState {
  const rad = p.headingDeg * Math.PI / 180;
  const bx = -p.boatSpeed * Math.sin(rad);
  const by = p.boatSpeed * Math.cos(rad);
  const vx = bx + p.current;
  const vy = by;
  const time = Math.abs(vy) > 0.01 ? p.width / Math.abs(vy) : Infinity;
  const drift = Number.isFinite(time) ? vx * time : 0;
  const distance = Number.isFinite(time) ? Math.hypot(vx, vy) * time : 0;
  const now = p.t * (Number.isFinite(time) ? time : 10);

  // 最短时间：船头正对对岸，vy 取最大 boatSpeed
  const minTime = p.width / Math.max(p.boatSpeed, 0.01);
  // 能否垂直到达：船速够大时可抵消水流
  const canGoStraight = p.boatSpeed > p.current;
  // 垂直到达要求 vx = bx + current = 0 ⇒ -v·sinθ = -current ⇒ θ = +asin(current/v)
  const straightHeadingDeg = canGoStraight
    ? Math.asin(Math.min(1, p.current / p.boatSpeed)) * 180 / Math.PI
    : 0;
  // 最短位移：能垂直时就是河宽；不能时合速度尽可能贴近垂直方向
  const minDistance = canGoStraight
    ? p.width
    : p.width * p.current / Math.max(p.boatSpeed, 0.01);

  return {
    bx, by, vx, vy, time, drift, distance,
    px: vx * now, py: vy * now, now,
    minTime, minDistance, canGoStraight, straightHeadingDeg,
  };
}

/** 矢量箭头端点（给 2D / 3D 两种渲染共用的几何输出）。 */
export function vector2(x: number, y: number) { return { x, y }; }

// ─────────────────────────────────────────────────────────────
// 关联速度模型（绳关联 / 杆关联）
//
// 公共物理结论：不可伸长的绳或杆连接的两端，沿绳（杆）方向的分速度相等；
// 另一分量对应绕端点的转动效果。要分解的是物体的实际速度（合速度）。
// ─────────────────────────────────────────────────────────────

export interface LinkParams {
  /** 主动端（绳端 / 另一小球）速度 m/s */
  drive: number;
  /** 绳或杆与参考方向（水平 / 竖直）的夹角，度 */
  angleDeg: number;
  /** 归一化播放进度 0..1 */
  t: number;
}

export interface LinkState {
  /** 沿绳（杆）方向的分速度，等于主动端速度 */
  along: number;
  /** 垂直于绳（杆）方向的分速度（转动效果） */
  perp: number;
  /** 被研究物体的实际速度（合速度） */
  actual: number;
  /** 角度的弧度值 */
  rad: number;
  /** 该夹角下的余弦 / 正弦，供绘图与文字复用 */
  cos: number; sin: number;
}

/** 绳关联：v沿 = v绳 = v物·cosθ ⇒ v物 = v绳 / cosθ。 */
export function ropeState(p: LinkParams): LinkState {
  const rad = Math.max(5, Math.min(80, p.angleDeg)) * Math.PI / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const along = p.drive;
  const actual = along / Math.max(cos, 0.01);
  return { along, perp: actual * sin, actual, rad, cos, sin };
}

/** 杆关联：vA·cosθ = vB·sinθ ⇒ vA = vB·tanθ（θ 为杆与竖直方向夹角）。 */
export function rodState(p: LinkParams): LinkState {
  const rad = Math.max(5, Math.min(85, p.angleDeg)) * Math.PI / 180;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  // 以 B 沿水平槽的 drive 为已知，求 A 沿竖直槽的实际速度
  const actual = p.drive * Math.tan(rad);
  return { along: p.drive * sin, perp: actual * sin, actual, rad, cos, sin };
}

