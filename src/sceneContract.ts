/**
 * 演示模型契约层：把「物理量 → 画面/世界坐标」的边界与参数范围集中声明。
 *
 * 存在意义：以前每个 3D 场景各写一套固定线性尺度（0.55 / 0.8 / 14 / 16），
 * 新模型一多就容易出现「船飞出水池」这类越界，且只能靠肉眼看截图发现。
 * 现在任何模型都必须先在这里注册：
 *   - params：参数滑块范围（矩阵巡检据此拖到极值）
 *   - world：3D 装置的世界边界与主体尺寸（渲染与巡检共用同一份真值）
 *   - groups：信息面板分组（保证全开态信息有位置可去）
 * 注册后 2D / 3D 渲染、静态校验、真浏览器矩阵巡检自动覆盖，不需要各写一遍。
 */

export type SceneId = 'wax' | 'river' | 'rope' | 'rod';

export interface ParamRange {
  key: string; label: string;
  min: number; max: number; step: number; unit: string;
}

/**
 * 姿态映射：把「物理量里的方向角」翻译成 2D 画布旋转 / 3D 绕 y 旋转。
 * 关键点：base 是「直行（偏角 0）」时物件该朝的方向，gain 是偏角放大倍数。
 * 后续模型只要声明 source + base + gain，就能被静态断言与矩阵巡检覆盖，
 * 不必在 2D/3D 各写一遍 atan2 与符号。
 */
export interface OrientationSpec {
  /** 用哪个方向作姿态来源：船头(相对水) / 航迹(合速度) / 暂不映射 */
  source: 'heading' | 'resultant' | 'none';
  /** 偏角 0 时的 2D 画布角（弧度，画布 y 向下） */
  base2D: number;
  /** 偏角 0 时的 3D 绕 y 角（弧度，渡河方向 -z） */
  base3D: number;
  /** 偏角增益：1 = 1:1 等比呈现，不压缩、不过冲 */
  gain: number;
  /** 偏角上限（度），防病态参数把物件打成横躺 */
  clampDeg?: number;
  note: string;
}

/** 供姿态映射消费的最小状态量（2D/3D/physics 三处同构）。 */
export interface OrientationVector { bx: number; by: number; vx: number; vy: number }

export interface SceneSpec {
  id: SceneId;
  label: string;
  /** 该模型的公共物理结论（用于信息面板判据组说明） */
  principle: string;
  /** 可调参数范围：巡检把每个滑块拖到两端，覆盖极端构型 */
  params: ParamRange[];
  /** 3D 装置世界边界（半宽/半深，单位 = Three.js 世界单位） */
  world: {
    halfX: number; halfZ: number;
    /** 主体物件半径/半长，边界夹限要扣除它 */
    actorRadius: number;
    /** 该模型物理量→世界坐标的归一化跨度（如整条河宽 200 m → 30 单位） */
    span?: number;
    /** 矢量箭头最大长度系数与允许跨度，避免箭头伸出装置 */
    scaleMax?: number; arrowSpan?: number;
    note: string;
  };
  /** 全开态信息面板的分组（三组固定，保证文字信息有位置） */
  groups: readonly ['矢量', '读数', '判据'];
  /** 主体物件的姿态映射（直行基准 + 偏角增益） */
  orientation: OrientationSpec;
}

const GROUPS = ['矢量', '读数', '判据'] as const;

export const SCENE_SPECS: Record<SceneId, SceneSpec> = {
  wax: {
    id: 'wax', label: '蜡块玻璃管',
    principle: '两个互相垂直的匀速直线运动叠加，合运动仍是匀速直线（等时性、独立性）。',
    params: [
      { key: 'vx', label: '水平分速度', min: 0.2, max: 2, step: 0.1, unit: 'm/s' },
      { key: 'vy', label: '竖直分速度', min: 0.2, max: 2, step: 0.1, unit: 'm/s' },
      { key: 'length', label: '管长', min: 4, max: 16, step: 1, unit: 'm' },
    ],
    world: { halfX: 17, halfZ: 6, actorRadius: 0.75, span: 8, scaleMax: 8, arrowSpan: 12,
      note: '导轨 34 长、玻璃管 14 高；蜡块球半径 0.75' },
    groups: GROUPS,
    orientation: { source: 'none', base2D: 0, base3D: 0, gain: 1, note: '蜡块/玻璃管无朝向姿态' },
  },
  river: {
    id: 'river', label: '小船渡河',
    principle: 'v合 = v船 + v水；船头正对对岸时间最短，船速大于水速时可垂直到岸。',
    params: [
      { key: 'boatSpeed', label: '船速', min: 1, max: 12, step: 0.5, unit: 'm/s' },
      { key: 'current', label: '水速', min: 0, max: 10, step: 0.5, unit: 'm/s' },
      { key: 'headingDeg', label: '船头偏角', min: -80, max: 80, step: 5, unit: '°' },
    ],
    // 可航行跨度 = 2×(halfZ - actorRadius) = 24.6 单位，河宽 200 m 完整映射到它：
    // 起点 +12.3（近岸）、终点 -12.3（对岸），正好用满边界而不被夹平后半段行程。
    world: { halfX: 24, halfZ: 15, actorRadius: 2.7, span: 24.6, scaleMax: 3.4, arrowSpan: 9,
      note: '水池 60×40、岸 z=±21；px 夹 ±24、pz 夹 ±12.3（已扣船半长）' },
    groups: GROUPS,
    // 船身朝船头（相对水速度）方向，不朝航迹；直行时船首正对对岸。
    // 2D 画布 y 向下 ⇒ 基准 -π/2；3D 渡河方向 -z ⇒ 基准 +π/2；gain=1 等比，偏角不打折。
    orientation: { source: 'heading', base2D: -Math.PI / 2, base3D: Math.PI / 2, gain: 1, clampDeg: 80,
      note: '正偏角=船头偏上游(左)，船体等比左倾；负偏角右倾；与滑块 headingDeg 同号' },
  },
  rope: {
    id: 'rope', label: '绳关联',
    principle: '不可伸长的绳两端沿绳方向分速度相等；要分解的是物体的实际速度。',
    params: [
      { key: 'drive', label: '绳端速度', min: 1, max: 8, step: 0.5, unit: 'm/s' },
      { key: 'angleDeg', label: '绳夹角', min: 10, max: 75, step: 5, unit: '°' },
    ],
    world: { halfX: 18, halfZ: 8, actorRadius: 1.6, span: 14, scaleMax: 1.5, arrowSpan: 7,
      note: '地面 44×26、滑轮 (10,8,0)；小车半宽 1.6' },
    groups: GROUPS,
    orientation: { source: 'none', base2D: 0, base3D: 0, gain: 1, note: '小车沿水平槽，姿态恒定' },
  },
  rod: {
    id: 'rod', label: '杆关联',
    principle: '轻杆两端沿杆方向分速度相等：vA·cosθ = vB·sinθ。',
    params: [
      { key: 'drive', label: 'B 球速度', min: 1, max: 8, step: 0.5, unit: 'm/s' },
      { key: 'angleDeg', label: '杆夹角', min: 10, max: 75, step: 5, unit: '°' },
    ],
    world: { halfX: 18, halfZ: 6, actorRadius: 1.1, span: 16, scaleMax: 1.5, arrowSpan: 8,
      note: '竖直槽 x=-9、水平地面 36 宽；球半径 1.1、杆长 16' },
    groups: GROUPS,
    orientation: { source: 'none', base2D: 0, base3D: 0, gain: 1, note: '两球沿槽，杆由四元数单独定姿' },
  },
};

/** 从状态量直接取偏角（弧度）：正=偏上游/左，负=偏下游/右，与参数 headingDeg 同号。 */
export function headingDelta(st: OrientationVector, source: OrientationSpec['source']): number {
  if (source === 'heading') return Math.atan2(-st.bx, st.by);
  if (source === 'resultant') return Math.atan2(-st.vx, st.vy);
  return 0;
}

/** 统一的偏角限幅（弧度）。 */
function clampDelta(d: number, spec: OrientationSpec): number {
  const lim = (spec.clampDeg ?? 90) * Math.PI / 180;
  return Math.max(-lim, Math.min(lim, d));
}

/** 2D 画布旋转：直行基准 - 偏角（画布 y 向下，角增为顺时针）。 */
export function orient2D(id: SceneId, st: OrientationVector): number {
  const o = SCENE_SPECS[id].orientation;
  return o.base2D - clampDelta(headingDelta(st, o.source), o) * o.gain;
}

/** 3D 绕 y 旋转：直行基准 + 偏角（局部 +x 绕 y 转向 -z）。 */
export function orient3D(id: SceneId, st: OrientationVector): number {
  const o = SCENE_SPECS[id].orientation;
  return o.base3D + clampDelta(headingDelta(st, o.source), o) * o.gain;
}

/** 调试/巡检用：偏角的角度值（度）。 */
export function headingDeg(st: OrientationVector, id: SceneId): number {
  return headingDelta(st, SCENE_SPECS[id].orientation.source) * 180 / Math.PI;
}


export const SCENE_IDS = Object.keys(SCENE_SPECS) as SceneId[];

/** 3D 主体夹限：扣掉主体尺寸，任何参数组合都不会越出装置。 */
export function clampActor(id: SceneId, x: number, z: number): [number, number] {
  const w = SCENE_SPECS[id].world;
  const mx = Math.max(0, w.halfX - w.actorRadius);
  const mz = Math.max(0, w.halfZ - w.actorRadius);
  return [Math.max(-mx, Math.min(mx, x)), Math.max(-mz, Math.min(mz, z))];
}

/** 巡检判据：主体是否落在声明的边界内（含主体尺寸余量）。 */
export function actorInside(id: SceneId, x: number, z: number): boolean {
  const [cx, cz] = clampActor(id, x, z);
  return Number.isFinite(x) && Number.isFinite(z) && Math.abs(cx - x) < .01 && Math.abs(cz - z) < .01;
}

export function boundsText(id: SceneId): string {
  const w = SCENE_SPECS[id].world;
  return `${w.halfX},${w.halfZ},${w.actorRadius}`;
}
