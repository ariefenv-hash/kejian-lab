import { useEffect, useRef, useState } from 'react';
import { LabCanvas, type Scene } from '../../src/components/LabCanvas';
import { Real3DView } from '../../src/components/Real3DView';
import { LabSlider, LabSwitch, M3Button } from '../../src/components/Controls';
import { LessonFrame } from '../../src/components/LessonFrame';
import type { LessonProps } from '../../src/lessonTypes';
import type { RiverParams, WaxParams } from '../../src/physics';
import { content } from './content';

const DEFAULT_WAX: WaxParams = { vx: 0.6, vy: 0.8, length: 8, t: 0 };
const DEFAULT_RIVER: RiverParams = { width: 60, boatSpeed: 5, current: 3, headingDeg: 0, t: 0 };

/** 课时层：只负责把框架、自编内容与本站演示逻辑组装起来。 */
const Lesson: React.FC<LessonProps> = ({ theme }) => {
  const [stage, setStage] = useState(0);
  const [scene, setScene] = useState<Scene>('wax');
  const [real3D, setReal3D] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [wax, setWax] = useState(DEFAULT_WAX);
  const [river, setRiver] = useState(DEFAULT_RIVER);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const raf = useRef(0);
  const last = useRef(0);

  const setT = (t: number) => {
    if (scene === 'wax') setWax(p => ({ ...p, t })); else setRiver(p => ({ ...p, t }));
  };
  const t = scene === 'wax' ? wax.t : river.t;

  useEffect(() => {
    if (!playing) return;
    last.current = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(64, now - last.current); last.current = now;
      if (scene === 'wax') setWax(p => ({ ...p, t: (p.t + dt / 6000) % 1 }));
      else setRiver(p => ({ ...p, t: (p.t + dt / 6000) % 1 }));
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, scene]);

  const pickStage = (i: number) => {
    setStage(i);
    const next: Scene = i <= 1 ? 'wax' : 'river';
    if (next !== scene) { setScene(next); setT(0); }
  };

  const demo = real3D
    ? <Real3DView scene={scene} wax={wax} river={river} theme={theme} />
    : <LabCanvas scene={scene} wax={wax} river={river} theme={theme} />;

  const controls = <>
    <div className="ctrl-row">
      <M3Button act="toggle-play" variant="filled" theme={theme} onClick={() => setPlaying(p => !p)}>
        {playing ? '暂停' : '播放'}
      </M3Button>
      <M3Button act="reset-demo" variant="outlined" theme={theme} onClick={() => { setT(0); setPlaying(true); }}>重置</M3Button>
      <M3Button act="switch-scene" variant="tonal" theme={theme} onClick={() => { setScene(s => s === 'wax' ? 'river' : 'wax'); setT(0); }}>
        {scene === 'wax' ? '看渡河模型' : '看蜡块模型'}
      </M3Button>
      <span className="ctrl-note">{real3D ? '3D 虚拟实验（替代实物实验）' : '2D 示意（矢量关系）'}</span>
    </div>
    <div className="ctrl-sliders">
      <LabSlider label="播放进度" value={Math.round(t * 100)} min={0} max={100} unit="%" theme={theme}
        onChange={v => { setPlaying(false); setT(v / 100); }} />
      {scene === 'wax' ? <>
        <LabSlider label="水平分速度 vₓ" value={wax.vx} min={0} max={2} step={0.1} unit="m/s" theme={theme}
          onChange={v => setWax(p => ({ ...p, vx: v }))} />
        <LabSlider label="竖直分速度 vᵧ" value={wax.vy} min={0.2} max={2} step={0.1} unit="m/s" theme={theme}
          onChange={v => setWax(p => ({ ...p, vy: v }))} />
      </> : <>
        <LabSlider label="船速" value={river.boatSpeed} min={1} max={10} step={0.5} unit="m/s" theme={theme}
          onChange={v => setRiver(p => ({ ...p, boatSpeed: v }))} />
        <LabSlider label="水速" value={river.current} min={0} max={8} step={0.5} unit="m/s" theme={theme}
          onChange={v => setRiver(p => ({ ...p, current: v }))} />
        <LabSlider label="船头偏角" value={river.headingDeg} min={-80} max={80} step={5} unit="°" theme={theme}
          onChange={v => setRiver(p => ({ ...p, headingDeg: v }))} />
      </>}
    </div>
  </>;

  const quizPanel = <>
    <h3>课堂练习（分层）</h3>
    {content.quiz.map((q, i) => (
      <div key={i} className="quiz-item" data-quiz={i}>
        <div className="quiz-q"><span className="quiz-lv">{q.level}</span>{q.q}</div>
        <div className="quiz-opts">
          {q.opts.map((o, j) => (
            <M3Button key={j} act={`quiz-${i}-${j}`} theme={theme}
              variant={answers[i] === j ? (j === q.answer ? 'filled' : 'outlined') : 'tonal'}
              onClick={() => setAnswers(a => ({ ...a, [i]: j }))}>
              {String.fromCharCode(65 + j)}. {o}
            </M3Button>
          ))}
        </div>
        {answers[i] !== undefined && (
          <p className={`quiz-why${answers[i] === q.answer ? ' right' : ' wrong'}`} data-quiz-result={i}>
            {answers[i] === q.answer ? '答对了 · ' : '再想想 · '}{q.why}
          </p>
        )}
      </div>
    ))}
  </>;

  return (
    <LessonFrame
      content={content} theme={theme} stage={stage} onStage={pickStage}
      demo={demo} controls={controls} quizPanel={quizPanel}
      topExtras={
        <div className="mode-switch">
          <LabSwitch checked={real3D} onChange={setReal3D} label="3D 虚拟实验" theme={theme} />
          <span>实物实验替代</span>
        </div>
      }
    />
  );
};

export default Lesson;
