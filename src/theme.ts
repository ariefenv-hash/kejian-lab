/** 主题层：直接消费 HCT / ColorSpec 真源，默认采用科学晴空蓝 (#0284C7) 与中性板岩底色。 */
import { buildM3Theme, type M3ThemeTokens, type ThemeVariant } from './drop-in/aosp/dynamicColor';

export const VARIANTS: { id: ThemeVariant; label: string; group: 'baseline' | 'extended' }[] = [
  { id: 'tonal_spot', label: '柔和', group: 'baseline' },
  { id: 'vibrant', label: '鲜活', group: 'baseline' },
  { id: 'expressive', label: '表现', group: 'baseline' },
  { id: 'spritz', label: '清透', group: 'baseline' },
  { id: 'rainbow', label: '虹彩', group: 'extended' },
  { id: 'fruit_salad', label: '果彩', group: 'extended' },
  { id: 'fidelity', label: '忠实', group: 'extended' },
  { id: 'content', label: '内容', group: 'extended' },
  { id: 'monochromatic', label: '单色系', group: 'extended' },
  { id: 'cmf', label: 'CMF', group: 'extended' },
];

export interface Appearance {
  seed: string;
  variant: ThemeVariant;
  isDark: boolean;
  isMonochrome: boolean;
}

export const DEFAULT_APPEARANCE: Appearance = {
  seed: '#0284C7',
  variant: 'fidelity',
  isDark: false,
  isMonochrome: false,
};

const KEY = 'kejian.appearance.v2';

export function readAppearance(): Appearance {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw.seed === 'string') return { ...DEFAULT_APPEARANCE, ...raw };
  } catch {
    /* 回退默认 */
  }
  return { ...DEFAULT_APPEARANCE };
}

export function writeAppearance(a: Appearance) {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* 隐私模式 */
  }
}

export function makeTheme(a: Appearance): M3ThemeTokens {
  return buildM3Theme(a.seed, a.variant, a.isDark, { isMonochrome: a.isMonochrome });
}

/** 同步 CSS 变量 (--m3-*) 以及 .dark 类到根元素 */
export function applyTheme(theme: M3ThemeTokens) {
  const root = document.documentElement;
  for (const [k, v] of Object.entries(theme)) {
    if (typeof v === 'string' && v.startsWith('#')) {
      root.style.setProperty('--m3-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), v);
    }
  }
  root.style.colorScheme = theme.isDark ? 'dark' : 'light';
  root.dataset.theme = theme.isDark ? 'dark' : 'light';
  root.classList.toggle('dark', theme.isDark);
}
