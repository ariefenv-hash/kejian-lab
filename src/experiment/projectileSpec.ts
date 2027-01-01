/**
 * 平抛实验方案契约（注册即受检）
 *
 * 沿用 sceneContract 的纪律：任何演示方案都先在此登记参数范围、细致项、
 * 部件与材质清单、世界边界，再由 2D/3D 渲染、静态校验与真浏览器矩阵巡检
 * 共用同一份真值，避免不同课时各写一套魔法数字。
 */
import type { Apparatus, InstallChecks } from './projectile';

export interface MaterialSpec {
  name: string;
  kind: 'metal' | 'chrome' | 'wood' | 'paper' | 'carbon' | 'paint' | 'glass' | 'emissive';
  metalness: number; roughness: number;
  note: string;
}

/** 材质库：切换 3D 装置时按部件取用，metalness/roughness 逐项可核查。 */
export const MATERIALS: Record<string, MaterialSpec> = {
  chute: { name: '拉丝金属斜槽', kind: 'metal', metalness: 0.9, roughness: 0.28, note: '斜槽 M 含水平末端' },
  rail: { name: '喷漆支架', kind: 'paint', metalness: 0.25, roughness: 0.62, note: '固定背板与斜槽' },
  board: { name: '木质背板', kind: 'wood', metalness: 0.0, roughness: 0.86, note: '木纹程序纹理 + 铅垂线检查' },
  paper: { name: '白纸/方格纸', kind: 'paper', metalness: 0.0, roughness: 0.96, note: '细纸纹，接收描迹印迹' },
  carbon: { name: '复写纸', kind: 'carbon', metalness: 0.05, roughness: 0.74, note: '深蓝复写层，挤压留痕' },
  ball: { name: '镀铬钢球', kind: 'chrome', metalness: 1.0, roughness: 0.09, note: '高光与投影明显' },
  plumb: { name: '铅锤', kind: 'metal', metalness: 0.85, roughness: 0.3, note: '锥形金属锤 + 细线' },
  stop: { name: '倾斜挡板 N', kind: 'metal', metalness: 0.8, roughness: 0.34, note: '可上下调节' },
  camera: { name: '相机机身', kind: 'paint', metalness: 0.35, roughness: 0.55, note: '频闪照相方案' },
  glow: { name: '闪光面', kind: 'emissive', metalness: 0.0, roughness: 0.4, note: '等时曝光指示' },
  spring: { name: '弹性金属片', kind: 'metal', metalness: 0.92, roughness: 0.22, note: '小锤击打后弹出 A 球' },
  hammer: { name: '木柄小锤', kind: 'wood', metalness: 0.0, roughness: 0.8, note: '对比法方案' },
  glass: { name: '观察窗', kind: 'glass', metalness: 0.0, roughness: 0.08, note: '透明，仅作辅助' },
};

export interface ApparatusSpec {
  id: Apparatus;
  label: string;
  principle: string;
  /** 3D 装置部件（与 MATERIALS 的 key 对应） */
  parts: string[];
  /** 该方案要重点体现的安装细致项 */
  checks: (keyof InstallChecks)[];
  params: { key: string; label: string; min: number; max: number; step: number; unit: string }[];
  world: { halfX: number; halfY: number; note: string };
}

export const APPARATUS_SPECS: Record<Apparatus, ApparatusSpec> = {
  chute: {
    id: 'chute', label: '斜槽描迹',
    principle: '末端水平、背板竖直、同一位置由静止释放，用平滑曲线连印迹得轨迹。',
    parts: ['chute', 'rail', 'board', 'paper', 'carbon', 'ball', 'plumb', 'stop'],
    checks: ['level', 'vertical', 'sameSpot', 'centerOrigin', 'noFriction'],
    params: [
      { key: 'v0', label: '水平初速度', min: 0.5, max: 4, step: 0.1, unit: 'm/s' },
      { key: 'tiltDeg', label: '末端倾角', min: -12, max: 12, step: 1, unit: '°' },
      { key: 'release', label: '释放高度', min: 0.2, max: 1, step: 0.05, unit: 'm' },
      { key: 'T', label: '频闪周期', min: 0.02, max: 0.12, step: 0.01, unit: 's' },
    ],
    world: { halfX: 1.4, halfY: 1.8, note: '坐标纸 1.4×1.8 m，球心投影为原点' },
  },
  flash: {
    id: 'flash', label: '频闪照相',
    principle: '相邻帧等时间间隔：水平等间距、Δy=gT² 分别给出两个分运动的判据。',
    parts: ['board', 'paper', 'ball', 'camera', 'glow', 'rail'],
    checks: ['level', 'vertical', 'centerOrigin'],
    params: [
      { key: 'v0', label: '水平初速度', min: 0.5, max: 4, step: 0.1, unit: 'm/s' },
      { key: 'T', label: '频闪周期', min: 0.02, max: 0.12, step: 0.01, unit: 's' },
    ],
    world: { halfX: 1.4, halfY: 1.8, note: '方格纸板与轨迹平面平行' },
  },
  compare: {
    id: 'compare', label: '对比法',
    principle: '小锤击打弹性金属片，A 平抛与 B 自由落体总是同时落地。',
    parts: ['spring', 'hammer', 'ball', 'rail', 'board'],
    checks: ['level', 'vertical'],
    params: [
      { key: 'v0', label: '水平初速度', min: 0.5, max: 4, step: 0.1, unit: 'm/s' },
      { key: 'release', label: '装置高度', min: 0.2, max: 1, step: 0.05, unit: 'm' },
    ],
    world: { halfX: 1.4, halfY: 1.8, note: '两球同高度同时开始运动' },
  },
};

export const APPARATUS_IDS = Object.keys(APPARATUS_SPECS) as Apparatus[];

/** 三个故障预设：对应资料 T 的「针对训练」与 G 的误差分析。 */
export const FAULT_PRESETS = [
  { id: 'tilt', label: '末端不水平', fault: 'level' as const, tiltDeg: 10 },
  { id: 'spot', label: '释放位置不同', fault: 'sameSpot' as const, tiltDeg: 0 },
  { id: 'origin', label: '原点取槽口端点', fault: 'centerOrigin' as const, tiltDeg: 0 },
];
