/**
 * 平抛实验方案契约（注册即受检）
 * 统一管理三套实验装置的部件材质、安装检查重点、可调物理参数与故障预设。
 */

import type { Apparatus, InstallChecks } from './projectile';

export interface MaterialSpec {
  name: string;
  kind: 'metal' | 'chrome' | 'wood' | 'paper' | 'carbon' | 'paint' | 'glass' | 'emissive';
  metalness: number;
  roughness: number;
  note: string;
}

export const MATERIALS: Record<string, MaterialSpec> = {
  chute: { name: '拉丝金属斜槽', kind: 'metal', metalness: 0.9, roughness: 0.26, note: '斜槽 M 含可调水平末端' },
  rail: { name: '喷漆铁架台', kind: 'paint', metalness: 0.28, roughness: 0.58, note: '固定背板、夹具与斜槽' },
  board: { name: '桦木背板', kind: 'wood', metalness: 0.0, roughness: 0.85, note: '木纹背板 + 铅垂线校准' },
  paper: { name: '标准方格坐标纸', kind: 'paper', metalness: 0.0, roughness: 0.95, note: '毫米刻度方格，记录印迹' },
  carbon: { name: '蓝色复写纸', kind: 'carbon', metalness: 0.05, roughness: 0.72, note: '覆盖在白纸上，挤压留痕' },
  ball: { name: '镀铬钢球', kind: 'chrome', metalness: 1.0, roughness: 0.08, note: '高反光与精准球心投影' },
  plumb: { name: '黄铜铅锤', kind: 'metal', metalness: 0.88, roughness: 0.28, note: '锥形铜锤 + 细悬线' },
  stop: { name: '倾斜挡板 N', kind: 'metal', metalness: 0.8, roughness: 0.34, note: '可上下升降接球留痕' },
  camera: { name: '频闪相机机身', kind: 'paint', metalness: 0.35, roughness: 0.52, note: '三脚架固定，等时曝光' },
  glow: { name: '氙灯频闪环', kind: 'emissive', metalness: 0.0, roughness: 0.35, note: '周期 T 同步闪光曝光' },
  spring: { name: '高弹金属片', kind: 'metal', metalness: 0.92, roughness: 0.2, note: '受击形变后水平弹出 A 球' },
  hammer: { name: '木柄实验小锤', kind: 'wood', metalness: 0.0, roughness: 0.78, note: '同步击打释放两球' },
  glass: { name: '光学镜头镜片', kind: 'glass', metalness: 0.0, roughness: 0.06, note: '高透射物理光学材质' },
};

export interface ApparatusParamSpec {
  key: 'v0' | 'tiltDeg' | 'release' | 'T' | 'stopY' | 'g';
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}

export interface ApparatusSpec {
  id: Apparatus;
  label: string;
  shortDesc: string;
  principle: string;
  parts: string[];
  checks: (keyof InstallChecks)[];
  params: ApparatusParamSpec[];
  world: { halfX: number; halfY: number; note: string };
}

export const APPARATUS_SPECS: Record<Apparatus, ApparatusSpec> = {
  chute: {
    id: 'chute',
    label: '斜槽描迹',
    shortDesc: '调平末端 · 升降挡板 N · 复写留痕',
    principle: '调节释放高度确定初速度 v₀，上下移动挡板 N 逐点接球留痕，取等时间间隔点检验水平匀速与竖直自由落体。',
    parts: ['chute', 'rail', 'board', 'paper', 'carbon', 'ball', 'plumb', 'stop'],
    checks: ['level', 'vertical', 'sameSpot', 'centerOrigin', 'noFriction'],
    params: [
      { key: 'release', label: '槽上释放高度 h', min: 0.06, max: 0.55, step: 0.01, unit: 'm' },
      { key: 'v0', label: '出口初速度 v₀', min: 0.7, max: 3.0, step: 0.05, unit: 'm/s' },
      { key: 'stopY', label: '挡板 N 高度', min: 0.2, max: 1.55, step: 0.05, unit: 'm' },
      { key: 'tiltDeg', label: '末端倾角 θ', min: -12, max: 12, step: 1, unit: '°' },
      { key: 'T', label: '参考周期 T', min: 0.03, max: 0.12, step: 0.01, unit: 's' },
    ],
    world: { halfX: 1.4, halfY: 1.8, note: '坐标纸 1.4×1.8 m，球心投影为原点' },
  },
  flash: {
    id: 'flash',
    label: '频闪照相',
    shortDesc: '等时曝光 · 逐差法求 g · y-x² 拟合',
    principle: '频闪相机以固定周期 T 连拍，同一画面记录各时刻位置；通过 Δx 是否恒定与 Δ²y = gT² 直接反演初速度与重力加速度。',
    parts: ['rail', 'board', 'paper', 'ball', 'camera', 'glow', 'glass'],
    checks: ['level', 'vertical', 'centerOrigin', 'noFriction'],
    params: [
      { key: 'v0', label: '水平初速度 v₀', min: 0.8, max: 3.5, step: 0.05, unit: 'm/s' },
      { key: 'T', label: '频闪周期 T', min: 0.03, max: 0.12, step: 0.01, unit: 's' },
      { key: 'g', label: '当地重力加速度 g', min: 9.6, max: 10.2, step: 0.1, unit: 'm/s²' },
      { key: 'tiltDeg', label: '末端倾角 θ', min: -12, max: 12, step: 1, unit: '°' },
    ],
    world: { halfX: 1.4, halfY: 1.8, note: '高反光钢球，频闪周期 T 等时曝光' },
  },
  compare: {
    id: 'compare',
    label: '对比实验',
    shortDesc: '小锤击片 · 同步落地 · 分运动独立性',
    principle: '小锤击打弹性金属片瞬间，A 球水平飞出、B 球同时由静止自由下落；改变高度 H 与击打初速度 v₀，两球始终同时落地。',
    parts: ['spring', 'hammer', 'ball', 'rail', 'board'],
    checks: ['level', 'vertical'],
    params: [
      { key: 'v0', label: 'A 球水平初速度', min: 0.6, max: 3.5, step: 0.05, unit: 'm/s' },
      { key: 'release', label: '下落高度 H', min: 0.5, max: 1.8, step: 0.05, unit: 'm' },
      { key: 'T', label: '等时标尺间隔', min: 0.04, max: 0.12, step: 0.01, unit: 's' },
    ],
    world: { halfX: 1.4, halfY: 1.8, note: 'A、B 两球同高度同时开始运动' },
  },
};

export const APPARATUS_IDS = Object.keys(APPARATUS_SPECS) as Apparatus[];

export const FAULT_PRESETS = [
  { id: 'tilt', label: '末端未调平 (+10°)', fault: 'level' as const, tiltDeg: 10 },
  { id: 'tilt_down', label: '末端下倾 (-8°)', fault: 'level' as const, tiltDeg: -8 },
  { id: 'spot', label: '释放位置不一', fault: 'sameSpot' as const, tiltDeg: 0 },
  { id: 'origin', label: '原点取槽口端点', fault: 'centerOrigin' as const, tiltDeg: 0 },
  { id: 'skew', label: '背板倾斜 6°', fault: 'vertical' as const, tiltDeg: 0 },
  { id: 'friction', label: '擦碰纸面受阻', fault: 'noFriction' as const, tiltDeg: 0 },
];
