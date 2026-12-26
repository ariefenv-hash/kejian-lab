import { useEffect, useState } from 'react';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import type { LessonContent } from '../lessonTypes';
import { M3Button } from './Controls';
import { InkLayer } from './InkLayer';
import { LabIcon } from './LabIcons';

export const FLOW = ['目标·导入', '新知讲授', '探究演示', '例题精讲', '课堂小结', '课堂练习'] as const;

interface Props {
  content: LessonContent;
  theme: M3ThemeTokens;
  stage: number;
  onStage: (i: number) => void;
  demo: React.ReactNode;
  controls?: React.ReactNode;
  dock?: React.ReactNode;
  topExtras?: React.ReactNode;
  quizPanel?: React.ReactNode;
}

/** 框架层：一屏「左讲右演」+ 六环节教学流，所有课时共用。 */
export const LessonFrame: React.FC<Props> = ({
  content, theme, stage, onStage, demo, controls, dock, topExtras, quizPanel,
}) => {
  const c = content;
  const [fs, setFs] = useState(false);
  // ?sec= 直达单环节（solo），?theme= 同步站点主题
  const [solo] = useState(() => {
    try { const s = new URLSearchParams(location.search).get('sec'); return s !== null && Number(s) >= 0 && Number(s) < FLOW.length; }
    catch { return false; }
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFs(false);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('is-fullscreen', fs);
    return () => document.documentElement.classList.remove('is-fullscreen');
  }, [fs]);

  const left = (() => {
    switch (stage) {
      case 0: return <>
        <h3>学习目标</h3>
        <ul className="jx-list">{c.goals.map((g, i) => <li key={i}>{g}</li>)}</ul>
        <h3>温故知新</h3><p className="jx-p">{c.prior.join(' · ')}</p>
        <h3>情境引入</h3><p className="jx-p">{c.intro.text}</p>
        <div className="jx-callout"><b>先想一想：</b>{c.intro.predict}
          <div className="jx-opts">{c.intro.opts.map((o, i) => <span key={i} className="jx-opt">{String.fromCharCode(65 + i)}. {o}</span>)}</div>
          <p className="jx-reveal">揭晓：{c.intro.reveal}</p>
        </div>
      </>;
      case 1: return <>
        <h3>新知讲授</h3>
        {c.teach.map((s, i) => <div key={i} className="jx-block"><h4>{s.h}</h4><p className="jx-p">{s.t}</p>{s.n && <p className="jx-note">{s.n}</p>}</div>)}
      </>;
      case 2: return <>
        <h3>探究演示</h3>
        <p className="jx-p">拖动实验田滑块改变量，看合速度箭头与轨迹怎么变。示意模式看矢量关系，实物模式看虚拟装置。</p>
        <ul className="jx-list">{c.explore.vars.map(v => <li key={v.key}>{v.label}：{v.min}–{v.max} {v.unit}</li>)}</ul>
        <div className="jx-callout"><b>控制变量：</b>{c.explore.note}</div>
      </>;
      case 3: return <>
        <h3>例题精讲</h3>
        {c.examples.map((e, i) => <div key={i} className="jx-block"><h4>例 {i + 1}</h4><p className="jx-p">{e.stem}</p>
          <ol className="jx-list">{e.steps.map((s, j) => <li key={j}>{s}</li>)}</ol>
          <p className="jx-note">答：{e.ans}</p></div>)}
      </>;
      case 4: return <>
        <h3>课堂小结</h3><ul className="jx-list">{c.sum.map((s, i) => <li key={i}>{s}</li>)}</ul>
        <h3>易错警示</h3><ul className="jx-list">{c.warn.map((s, i) => <li key={i}>{s}</li>)}</ul>
      </>;
      default: return quizPanel ?? <h3>课堂练习</h3>;
    }
  })();

  return (
    <div className="lesson" data-stage={stage} data-flow={FLOW[stage]}
      data-lesson-frame data-solo={solo ? '1' : '0'} data-fullscreen={fs ? '1' : '0'}>
      <header className="lesson-top">
        <M3Button act="back-home" variant="text" theme={theme} onClick={() => { window.location.hash = '#/'; }}>
          <span className="btn-ico-row"><LabIcon name="back" />返回课件库</span>
        </M3Button>
        <div className="lesson-title"><b>{c.title}</b><small>{c.sub}</small></div>
        <div className="lesson-top-extras">
          {topExtras}
          <M3Button act="toggle-fullscreen" variant="text" theme={theme} onClick={() => setFs(v => !v)}>
            <span className="btn-ico-row"><LabIcon name="fullscreen" />{fs ? '退出全屏' : '全屏 (F)'}</span>
          </M3Button>
        </div>
      </header>

      {!solo && (
        <div className="flow-tabs" role="tablist" aria-label="教学环节">
          {FLOW.map((f, i) => (
            <button key={f} role="tab" aria-selected={stage === i}
              className={`flow-tab${stage === i ? ' active' : ''}`}
              data-flow-tab={i} onClick={() => onStage(i)}>
              <span className="flow-no">{i + 1}</span>{f}
            </button>
          ))}
        </div>
      )}

      <div className="lesson-body">
        <section className="jx-left" aria-label="讲解">{left}</section>
        <section className="jx-right" aria-label="演示">
          <InkLayer theme={theme} onFullscreen={() => setFs(v => !v)}>
            <div className="demo-box" onDoubleClick={() => setFs(v => !v)}>{demo}</div>
          </InkLayer>
          {dock && <div className="lesson-dock" data-dock>{dock}</div>}
          {controls && <div className="demo-controls">{controls}</div>}
        </section>
      </div>
    </div>
  );
};
