import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import manifest from '../manifest.json';
import type { M3ThemeTokens } from './drop-in/aosp/dynamicColor';
import type { LessonProps } from './lessonTypes';
import { applyTheme, DEFAULT_APPEARANCE, makeTheme, readAppearance, writeAppearance, type Appearance } from './theme';
import { HomePage } from './components/HomePage';
import { AppearancePage } from './components/AppearancePage';
import { AboutPage } from './components/AboutPage';
import { M3Button } from './components/Controls';
import { M3LoadingIndicator } from './drop-in/components/M3LoadingIndicator';
import { installMotionTokens } from './blackboard/motion';

installMotionTokens();

export const ThemeCtx = createContext<M3ThemeTokens | null>(null);
export const useTheme = () => useContext(ThemeCtx)!;

export interface AppearanceCtxValue { a: Appearance; set: (patch: Partial<Appearance>) => void }
export const AppearanceCtx = createContext<AppearanceCtxValue | null>(null);
export const useAppearance = () => useContext(AppearanceCtx)!;

export interface LessonMeta {
  id: string; no: string; title: string; sub: string; book: string; chapter: string;
  minutes: number; tags: string[]; sections: string[]; flow: string[]; added: string;
}

/** 新增课时只需加 lessons/<id>/lesson.tsx + manifest.json 一条；框架层不动。 */
const LESSON_MODULES = import.meta.glob<{ default: React.ComponentType<LessonProps> }>('../lessons/*/lesson.tsx');

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  if (h.startsWith('lesson/')) return { page: 'lesson', id: h.slice(7) };
  if (h.startsWith('appearance')) return { page: 'appearance' };
  if (h.startsWith('about')) return { page: 'about' };
  return { page: 'home' };
}

export default function App() {
  const [a, setA] = useState<Appearance>(readAppearance);
  useEffect(() => { writeAppearance(a); }, [a]);
  const theme = useMemo(() => makeTheme(a), [a.seed, a.variant, a.isDark, a.isMonochrome]);
  useEffect(() => { applyTheme(theme); }, [theme]);
  const set = (patch: Partial<Appearance>) => setA(x => ({ ...x, ...patch }));

  const [route, setRoute] = useState(parseHash());
  useEffect(() => {
    const on = () => setRoute(parseHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const lessons = manifest.lessons as LessonMeta[];
  const [Loaded, setLoaded] = useState<React.ComponentType<LessonProps> | null>(null);
  useEffect(() => {
    if (route.page !== 'lesson') { setLoaded(null); return; }
    const key = `../lessons/${route.id}/lesson.tsx`;
    const load = LESSON_MODULES[key];
    if (!load) { setLoaded(null); return; }
    let alive = true;
    void load().then(m => { if (alive) setLoaded(() => m.default); }).catch(() => { if (alive) setLoaded(null); });
    return () => { alive = false; };
  }, [route.page, (route as { id?: string }).id]);

  let page: React.ReactNode;
  if (route.page === 'appearance') page = <AppearancePage />;
  else if (route.page === 'about') page = <AboutPage />;
  else if (route.page === 'lesson' && Loaded) page = <Loaded theme={theme} />;
  else if (route.page === 'lesson') page = <div className="state-box"><M3LoadingIndicator theme={theme} running /><p>课时加载中…</p></div>;
  else page = <HomePage lessons={lessons} />;

  return (
    <AppearanceCtx.Provider value={{ a, set }}>
      <ThemeCtx.Provider value={theme}>
        <div className="app" data-page={route.page}>
          <div className="top-bar">
            <span className="top-brand" onClick={() => { location.hash = '#/'; }}>{manifest.site.title}</span>
            <div className="top-actions">
              <M3Button act="to-about" variant="text" theme={theme} onClick={() => { location.hash = '#/about'; }}>关于与致谢</M3Button>
              <M3Button act="to-appearance" variant="text" theme={theme} onClick={() => { location.hash = '#/appearance'; }}>外观</M3Button>
            </div>
          </div>
          {page}
        </div>
      </ThemeCtx.Provider>
    </AppearanceCtx.Provider>
  );
}
