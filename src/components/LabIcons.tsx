import type { ReactNode } from 'react';

/**
 * 工具区统一图标（重新绘制）
 *
 * 参照最初资料里那组工具图标的**语义与线性风格**（指针 / 铅笔 / 橡皮 / 撤销 /
 * 清空 / 换侧），但所有 path 都按本站的 24×24 网格另行构造，不复用原包图形字符串；
 * 另补齐播放器、全屏、显示、临界、折叠、步骤、提示等位置的同风格图标。
 * 统一：24×24 viewBox、currentColor、1.8 描边、圆角端点；fill 类与 line 类分工明确。
 */
export type IconName =
  | 'pointer' | 'pen' | 'eraser' | 'undo' | 'clear' | 'swap'
  | 'play' | 'pause' | 'step' | 'reset' | 'fullscreen' | 'back'
  | 'eye' | 'target' | 'chevron' | 'check' | 'bulb' | 'sparkle';

const FILLED: Partial<Record<IconName, ReactNode>> = {
  // 指针：自构多边形（尖端 + 尾翼 + 侧棱）
  pointer: <path d="M6.1 3.3c-.52-.3-1.13.2-.93.78l4.16 12.1c.16.46.72.56 1 .19l1.98-2.6 2.86 4.28c.28.42.85.53 1.27.25l1.48-.99c.42-.28.53-.85.25-1.27l-2.86-4.28 3.2-.6c.47-.09.62-.66.26-.97L6.1 3.3z" />,
  // 铅笔：笔杆 + 笔尖分界 + 笔芯
  pen: <>
    <path d="M4.6 19.4l1-3.9L15.9 5.2a2.1 2.1 0 0 1 3 0l.4.4a2.1 2.1 0 0 1 0 3L9 18.9l-4.4.5z" />
    <path d="M14.2 7l3.3 3.3M4.6 19.4l1.9-.2 2.3-2.2" fill="none" stroke="var(--m3-surface, #fff)" strokeWidth="1.4" />
  </>,
  // 橡皮：斜置块体 + 分割线与底线
  eraser: <>
    <path d="M9 19.3L4.4 14.7a1.7 1.7 0 0 1 0-2.4l7.9-7.9a1.7 1.7 0 0 1 2.4 0l4.9 4.9a1.7 1.7 0 0 1 0 2.4l-6.8 6.8z" />
    <path d="M8.4 11.4l5.4 5.4M9.4 19.4h10.3" fill="none" stroke="var(--m3-surface, #fff)" strokeWidth="1.5" />
  </>,
  play: <path d="M8.4 5.4l10.2 6.6-10.2 6.6z" />,
  pause: <path d="M7.4 5.4h3.3v13.2H7.4zM13.3 5.4h3.3v13.2h-3.3z" />,
  sparkle: <path d="M12 2.8l1.85 5.35L19.2 10l-5.35 1.85L12 17.2l-1.85-5.35L4.8 10l5.35-1.85z" />,
};

const LINES: Partial<Record<IconName, ReactNode>> = {
  undo: <path d="M9.2 6.4L4.6 11l4.6 4.6M4.8 11h8.9a5.3 5.3 0 0 1 0 10.6h-2.3" />,
  clear: <><path d="M5.4 7.2h13.2M10 7.2V4.8h4v2.4M7.2 7.2l.9 12.3h7.8l.9-12.3" /><path d="M10.3 10.5v6M13.7 10.5v6" /></>,
  swap: <><path d="M7.4 7.6h11l-3.3-3.3M16.6 16.4h-11l3.3 3.3" /><path d="M18.4 7.6l-.3-3.3-3.3.3M5.6 16.4l.3 3.3 3.3-.3" /></>,
  step: <><path d="M6.6 5.8l8 6.2-8 6.2z" /><path d="M17.2 5.4v13.2" /></>,
  reset: <path d="M5.6 11.6a6.4 6.4 0 1 1 1.9 4.6M5.6 6.6v5h5" />,
  fullscreen: <path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15" />,
  back: <path d="M15 5l-7 7 7 7" />,
  eye: <><path d="M2.6 12s3.6-6 9.4-6 9.4 6 9.4 6-3.6 6-9.4 6S2.6 12 2.6 12z" /><circle cx="12" cy="12" r="2.8" /></>,
  target: <><circle cx="12" cy="12" r="6.2" /><circle cx="12" cy="12" r="2" /><path d="M12 3.2v2.6M12 18.2v2.6M3.2 12h2.6M18.2 12h2.6" /></>,
  chevron: <path d="M8 10l4 4 4-4" />,
  check: <path d="M5 12.5l4.6 4.5L19 7.5" />,
  bulb: <path d="M9 17.5h6M10 20.5h4M8.4 14.5a6 6 0 1 1 7.2 0c-.7.5-1.1 1.3-1.1 2.2H9.5c0-.9-.4-1.7-1.1-2.2z" />,
};

export const ICON_NAMES = [...Object.keys(FILLED), ...Object.keys(LINES)] as IconName[];

/** 统一图标出口：尺寸由 CSS 控制，颜色继承 currentColor。 */
export const LabIcon: React.FC<{ name: IconName; className?: string; size?: number }> = ({ name, className = 'lab-ico', size }) => {
  const filled = FILLED[name];
  const body = filled ?? LINES[name] ?? null;
  return (
    <svg className={className} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"
      fill={filled ? 'currentColor' : 'none'} stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={filled ? undefined : 1.8} strokeLinecap="round" strokeLinejoin="round"
      data-icon={name}>{body}</svg>
  );
};
