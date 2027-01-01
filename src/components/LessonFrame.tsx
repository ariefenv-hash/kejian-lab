import { useEffect, useState } from 'react';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import type { LessonContent } from '../lessonTypes';
import { M3Button } from './Controls';
import { InkLayer } from './InkLayer';
import { RevealFlow, type RevealLayer } from './RevealFlow';
import { BlackboardSummary } from './BlackboardSummary';
import { MathText } from './MathText';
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

  /** 所有分条阐述 / 题目统一拆成「层」：点「继续」逐层播放，层内条目再按序浮现。 */
  const layers: RevealLayer[] = (() => {
    switch (stage) {
      case 0: return [
        { key: 'goals', title: '学习目标', kind: '分条', content:
          <ul className="jx-list">{c.goals.map((g, i) => <li key={i}><MathText text={g} /></li>)}</ul> },
        { key: 'prior', title: '温故知新', content: <p className="jx-p"><MathText text={c.prior.join(' · ')} /></p> },
        { key: 'intro', title: '情境引入', content: <p className="jx-p"><MathText text={c.intro.text} /></p> },
        { key: 'predict', title: '先想一想', kind: '预测', content:
          <div className="jx-callout"><b>先想一想：</b><MathText text={c.intro.predict} />
            <div className="jx-opts">{c.intro.opts.map((o, i) => <span key={i} className="jx-opt">{String.fromCharCode(65 + i)}. <MathText text={o} /></span>)}</div>
          </div> },
        { key: 'reveal', title: '揭晓', content: <p className="jx-reveal">揭晓：<MathText text={c.intro.reveal} /></p> },
      ];
      case 1: return c.teach.map((t, i) => ({
        key: `teach-${i}`, title: t.h, kind: '新知',
        content: <><p className="jx-p"><MathText text={t.t} /></p>{t.n && <p className="jx-note"><MathText text={t.n} /></p>}</>,
      }));
      case 2: return [
        { key: 'how', title: '怎么探究', content:
          <p className="jx-p"><MathText text={c.exploreLead ?? '拖动实验田滑块改变量，看合速度箭头与轨迹怎么变。示意模式看矢量关系，实物模式看虚拟装置。'} /></p> },
        { key: 'vars', title: '可调变量', kind: '分条', content:
          <ul className="jx-list">{c.explore.vars.map(v => <li key={v.key}><MathText text={`${v.label}：${v.min}–${v.max} ${v.unit}`} /></li>)}</ul> },
        { key: 'control', title: '控制变量', content:
          <div className="jx-callout"><b>控制变量：</b><MathText text={c.explore.note} /></div> },
      ];
      case 3: return c.examples.flatMap((e, i) => [
        { key: `ex-${i}-stem`, title: `例 ${i + 1} · 题干`, kind: '题目', content: <p className="jx-p"><MathText text={e.stem} /></p> },
        { key: `ex-${i}-steps`, title: `例 ${i + 1} · 分步解析`, kind: '分条', content:
          <ol className="jx-list">{e.steps.map((t, j) => <li key={j}><MathText text={t} /></li>)}</ol> },
        { key: `ex-${i}-ans`, title: `例 ${i + 1} · 答案与结论`, content: <p className="jx-note">答：<MathText text={e.ans} /></p> },
      ]);
      case 4: return [
        { key: 'sum', title: '课堂小结', kind: '分条', content:
          <ul className="jx-list">{c.sum.map((t, i) => <li key={i}><MathText text={t} /></li>)}</ul> },
        { key: 'warn', title: '易错警示', kind: '分条', content:
          <ul className="jx-list">{c.warn.map((t, i) => <li key={i}><MathText text={t} /></li>)}</ul> },
      ];
      default: return [
        { key: 'drill', title: '课堂练习 · 逐题递进', kind: '题目', content: quizPanel ?? <h3>课堂练习</h3> },
      ];
    }
  })();
  // 小结环节改用「仿真黑板」：占满左右，点击空白逐条呈现；切到下一环节自动回半屏
  const left = stage === 4
    ? <BlackboardSummary sum={c.sum} warn={c.warn} label={FLOW[4]} />
    : <RevealFlow key={stage} layers={layers} theme={theme} stage={stage}
        label={stage === 5 ? '课堂练习' : FLOW[stage]} />;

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

      {/* 批注是对整节课的全局批注，层放在课时顶层，不随演示模型卸载 */}
      <InkLayer theme={theme} onFullscreen={() => setFs(v => !v)}>
        <div className="lesson-body">
          <section className="jx-left" aria-label="讲解">{left}</section>
          <section className="jx-right" aria-label="演示">
            <div className="demo-box" onDoubleClick={() => setFs(v => !v)}>{demo}</div>
            {dock && <div className="lesson-dock" data-dock>{dock}</div>}
            {controls && <div className="demo-controls">{controls}</div>}
          </section>
        </div>
      </InkLayer>
    </div>
  );
};
