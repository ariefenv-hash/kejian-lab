import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { M3Button } from './Controls';
import { LabIcon } from './LabIcons';
import { MathText } from './MathText';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';

/** 一层内容：一条分条阐述 / 一道题的一个层次（题干、分步解析、答案）。 */
export interface RevealLayer {
  key: string;
  /** 层次标签，如「学习目标」「例 2 · 分步解析」 */
  title: string;
  /** 层次类别，用于小色条与 chip 文案 */
  kind?: string;
  content: ReactNode;
}

/**
 * 逐层揭示播放器（自编）
 *
 * 所有涉及题目或分条阐述的板块共用：默认只出现第一层，点「继续」播放下面的内容；
 * 每层内部再按条目顺序依次浮现（CSS 递增延迟），形成「层 → 条目」两级层次。
 * 支持上一步、全部展开、从头播放、快捷键 N；环节切换时由 LessonFrame 用 key 重置。
 */
export const RevealFlow: React.FC<{
  layers: RevealLayer[]; theme: M3ThemeTokens; label?: string; stage?: number;
}> = ({ layers, theme, label = '讲解', stage = 0 }) => {
  const [shown, setShown] = useState(1);
  const [all, setAll] = useState(false);
  const total = Math.max(1, layers.length);
  const n = all ? total : Math.min(shown, total);
  const atEnd = n >= total;

  const next = () => { if (!atEnd) { setShown(n + 1); setAll(false); } };
  const prev = () => { setShown(Math.max(1, n - 1)); setAll(false); };
  const restart = () => { setShown(1); setAll(false); };

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key.toLowerCase() === 'n') next();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [n, total]);

  return (
    <div className="reveal-flow" data-reveal data-reveal-stage={stage}
      data-reveal-total={total} data-reveal-shown={n} data-reveal-all={all ? '1' : '0'}>
      <div className="reveal-head">
        <span className="reveal-label">{label} · 逐层呈现</span>
        <span className="reveal-count">第 {n} / {total} 层</span>
      </div>
      <div className="reveal-progress" role="progressbar" aria-valuenow={n} aria-valuemin={0} aria-valuemax={total}
        aria-label={`${label}呈现进度`}><i style={{ width: `${n / total * 100}%` }} /></div>

      <div className="reveal-layers">
        {layers.slice(0, n).map((L, i) => (
          <section key={L.key} className={`reveal-layer${i === n - 1 ? ' fresh' : ''}`}
            data-reveal-layer={i} data-reveal-key={L.key} aria-label={`第 ${i + 1} 层 ${L.title}`}>
            <div className="reveal-layer-tag">
              <span className="reveal-layer-no">{i + 1}</span>
              <b><MathText text={L.title} /></b>{L.kind && <em><MathText text={L.kind} /></em>}
            </div>
            <div className="reveal-layer-body">{L.content}</div>
          </section>
        ))}
      </div>

      <div className="reveal-controls" data-reveal-controls>
        <M3Button act="reveal-next" variant="filled" theme={theme} disabled={atEnd} onClick={next}>
          <span className="btn-ico-row">{atEnd ? <LabIcon name="check" /> : <LabIcon name="step" />}
            {atEnd ? '已全部呈现' : '继续 · 播放下面的内容'}</span>
        </M3Button>
        <M3Button act="reveal-prev" variant="tonal" theme={theme} disabled={n <= 1} onClick={prev}>上一步</M3Button>
        <M3Button act="reveal-all" variant="text" theme={theme} onClick={() => setAll(true)}>全部展开</M3Button>
        <M3Button act="reveal-restart" variant="text" theme={theme} onClick={restart}>从头播放</M3Button>
        <span className="reveal-hint">N 键继续</span>
      </div>
    </div>
  );
};
