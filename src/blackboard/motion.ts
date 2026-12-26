/**
 * 过渡动效口径（一点点，不喧宾夺主）
 *
 * 曲线走实验田 `createPathInterpolator`：与 AOSP PathInterpolator 同一套
 * cubic-bezier 采样实现。CSS 侧注入同参数变量，canvas 侧直接调用 JS 函数，
 * 两边节奏一致。`springy` 是本站为图标 popping 配的轻微回弹近似，非 AOSP 真值。
 */
import { createPathInterpolator } from '../drop-in/aosp/interpolators';

/** M3 emphasized：PathInterpolator(.2, 0, 0, 1) */
export const EASE_EMPHASIZED = createPathInterpolator(.2, 0, 0, 1);
/** M3 standard / fast_out_slow_in 口径：PathInterpolator(.4, 0, .2, 1) */
export const EASE_STANDARD = createPathInterpolator(.4, 0, .2, 1);

export const MOTION = {
  emphasized: 'cubic-bezier(.2,0,0,1)',
  standard: 'cubic-bezier(.4,0,.2,1)',
  /** 本站近似：轻微回弹，仅用于图标按下/选中的 320ms popping */
  springy: 'cubic-bezier(.34,1.28,.64,1)',
  short: 180, medium: 320, long: 480,
} as const;

/** 把曲线与时长写进 :root，CSS 侧用 var(--m3-motion-*) 消费。 */
export function installMotionTokens() {
  if (typeof document === 'undefined') return;
  const s = document.documentElement.style;
  s.setProperty('--m3-motion-emphasized', MOTION.emphasized);
  s.setProperty('--m3-motion-standard', MOTION.standard);
  s.setProperty('--m3-motion-springy', MOTION.springy);
  s.setProperty('--m3-motion-short', MOTION.short + 'ms');
  s.setProperty('--m3-motion-medium', MOTION.medium + 'ms');
  s.setProperty('--m3-motion-long', MOTION.long + 'ms');
}

/** canvas 侧入场进度：0..1，已套 emphasized 曲线。 */
export function enterProgress(elapsedMs: number, duration = MOTION.medium) {
  return EASE_EMPHASIZED(Math.max(0, Math.min(1, elapsedMs / duration)));
}
