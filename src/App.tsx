import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import manifest from '../manifest.json';
import { applyTheme, makeTheme, readAppearance, writeAppearance, type Appearance } from './theme';
import type { M3ThemeTokens } from './drop-in/aosp/dynamicColor';
import type { LessonProps } from './lessonTypes';
import { HomePage } from './components/HomePage';
import { AppearancePage } from './components/AppearancePage';
import { AboutPage } from './components/AboutPage';
import { M3Button } from './components/Controls';
import { M3LoadingIndicator } from './drop-in/components/M3LoadingIndicator';
import { installMotionTokens } from './blackboard/motion';

installMotionTokens();

export interface LessonMeta {
  id: string;
  no: string;
  title: string;
  sub: string;
  book: string;
  chapter: string;
  minutes: number;
  tags: string[];
  sections: string[];
  flow: string[];
  added: string;
  demo: string;
}

export const ThemeCtx = createContext<M3ThemeTokens>(makeTheme(readAppearance()));
export const AppearanceCtx = createContext<{ a: Appearance; set: (p: Partial<Appearance>) => void }>({
  a: readAppearance(),
  set: () => {},
});

export function useTheme() {
  return useContext(ThemeCtx);
}
export function useAppearance() {
  return useContext(AppearanceCtx);
}

const LESSON_MODULES = import.meta.glob<{ default: React.ComponentType<LessonProps> }>(
  '../lessons/*/lesson.tsx'
);

function parseHash() {
  // 无 hash 与显式 #/ 都进课件库总览：线上首页与巡检入口保持一致，
  // 升级后的 5.3 平抛实验由顶部导航与课时卡片直达。
  const h = location.hash.replace(/^#\/?/, '');
  if (h.startsWith('lesson/')) return { page: 'lesson', id: h.slice(7) };
  if (h.startsWith('appearance')) return { page: 'appearance' };
  if (h.startsWith('about')) return { page: 'about' };
  return { page: 'home' };
}

export default function App() {
  const [a, setA] = useState<Appearance>(readAppearance);
  useEffect(() => {
    writeAppearance(a);
  }, [a]);

  const theme = useMemo(() => makeTheme(a), [a.seed, a.variant, a.isDark, a.isMonochrome]);
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const set = (patch: Partial<Appearance>) => setA((x) => ({ ...x, ...patch }));

  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const lessons = manifest.lessons as LessonMeta[];
  const [Loaded, setLoaded] = useState<React.ComponentType<LessonProps> | null>(null);
  const activeLessonId = (route as { id?: string }).id;

  useEffect(() => {
    if (route.page !== 'lesson' || !activeLessonId) {
      setLoaded(null);
      return;
    }
    const key = `../lessons/${activeLessonId}/lesson.tsx`;
    const load = LESSON_MODULES[key];
    if (!load) {
      setLoaded(null);
      return;
    }
    let alive = true;
    void load()
      .then((m) => {
        if (alive) setLoaded(() => m.default);
      })
      .catch(() => {
        if (alive) setLoaded(null);
      });
    return () => {
      alive = false;
    };
  }, [route.page, activeLessonId]);

  let page: React.ReactNode;
  if (route.page === 'appearance') page = <AppearancePage />;
  else if (route.page === 'about') page = <AboutPage />;
  else if (route.page === 'lesson' && Loaded) page = <Loaded theme={theme} />;
  else if (route.page === 'lesson')
    page = (
      <div className="state-box">
        <M3LoadingIndicator theme={theme} running />
        <p>课时加载中…</p>
      </div>
    );
  else page = <HomePage lessons={lessons} />;

  return (
    <AppearanceCtx.Provider value={{ a, set }}>
      <ThemeCtx.Provider value={theme}>
        <div className="app" data-page={route.page}>
          <header className="top-bar">
            <a
              href="#/"
              className="top-brand"
              onClick={(e) => {
                e.preventDefault();
                location.hash = '#/';
              }}
            >
              {manifest.site.title}
            </a>

            <nav className="top-nav" aria-label="主导航">
              <a
                href="#/"
                className={`top-link${route.page === 'home' ? ' active' : ''}`}
              >
                课件首页
              </a>
              <a
                href="#/lesson/5.3-projectile-experiment"
                className={`top-link${route.page === 'lesson' && activeLessonId === '5.3-projectile-experiment' ? ' active' : ''}`}
              >
                5.3 平抛实验
              </a>
              <a
                href="#/lesson/5.2-motion-composition"
                className={`top-link${route.page === 'lesson' && activeLessonId === '5.2-motion-composition' ? ' active' : ''}`}
              >
                5.2 运动合成
              </a>
              <a
                href="#/appearance"
                data-act="to-appearance"
                className={`top-link${route.page === 'appearance' ? ' active' : ''}`}
              >
                外观主题
              </a>
              <a
                href="#/about"
                data-act="to-about"
                className={`top-link${route.page === 'about' ? ' active' : ''}`}
              >
                关于说明
              </a>
            </nav>

            <div className="top-actions">
              <M3Button
                act="toggle-dark"
                variant="tonal"
                theme={theme}
                onClick={() => set({ isDark: !a.isDark })}
              >
                {a.isDark ? '切换浅色' : '切换深色'}
              </M3Button>
            </div>
          </header>
          {page}
        </div>
      </ThemeCtx.Provider>
    </AppearanceCtx.Provider>
  );
}
