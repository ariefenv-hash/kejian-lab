import { useEffect, useRef, useState } from 'react';
import { LabCanvas, type Scene } from '../../src/components/LabCanvas';
import { Real3DView } from '../../src/components/Real3DView';
import { LabSlider, LabSwitch, M3Button } from '../../src/components/Controls';
import { LessonFrame } from '../../src/components/LessonFrame';
import type { LessonProps } from '../../src/lessonTypes';
import type { LinkParams, RiverParams, WaxParams } from '../../src/physics';
import { content } from './content';

const DEFAULT_WAX: WaxParams = { vx: 0.6, vy: 0.8, length: 8, t: 0 };
const DEFAULT_RIVER: RiverParams = { width: 200, boatSpeed: 5, current: 3, headingDeg: 0, t: 0 };
const DEFAULT_LINK: LinkParams = { drive: 4, angleDeg: 35, t: 0 };

const SCENES: { id: Scene; label: string }[] = [
  { id: 'river', label: '渡河三类情况' },
  { id: 'rope', label: '绳关联' },
  { id: 'rod', label: '杆关联' },
];

/** 专题课时层：把框架、自编内容与三个演示场景组装起来，框架层不动。 */
const Lesson: React.FC<LessonProps> = ({ theme }) => {
  const [stage, setStage] = useState(0);
  const [scene, setScene] = useState<Scene>('river');
  const [real3D, setReal3D] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [wax] = useState(DEFAULT_WAX);
  const [river, setRiver] = useState(DEFAULT_RIVER);
  const [link, setLink] = useState(DEFAULT_LINK);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const raf = useRef(0);
  const last = useRef(0);

  const t = scene === 'river' ? river.t : link.t;
  const setT = (v: number) => {
    if (scene === 'river') setRiver(p => ({ ...p, t: v })); else setLink(p => ({ ...p, t: v }));
  };

  useEffect(() => {
    if (!playing) return;
    last.current = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(64, now - last.current); last.current = now;
      if (scene === 'river') setRiver(p => ({ ...p, t: (p.t + dt / 6000) % 1 }));
      else setLink(p => ({ ...p, t: (p.t + dt / 6000) % 1 }));
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, scene]);

  const pickStage = (i: number) => {
    setStage(i);
    // 前四环节看渡河，小结与练习切到关联模型；用户仍可随时手动切场景
    const next: Scene = i <= 3 ? 'river' : 'rope';
    if (next !== scene) { setScene(next); setT(0); }
  };

  const switchScene = (s: Scene) => { setScene(s); setT(0); };

  const demo = real3D
    ? <Real3DView scene={scene} wax={wax} river={river} link={link} theme={theme} />
    : <LabCanvas scene={scene} wax={wax} river={river} link={link} theme={theme} />;

  const controls = <>
    <div className="ctrl-row">
      <M3Button act="toggle-play" variant="filled" theme={theme} onClick={() => setPlaying(p => !p)}>
        {playing ? '暂停' : '播放'}
      </M3Button>
      <M3Button act="reset-demo" variant="outlined" theme={theme} onClick={() => { setT(0); setPlaying(true); }}>重置</M3Button>
      {SCENES.map(s => (
        <M3Button key={s.id} act={`scene-${s.id}`} variant={scene === s.id ? 'filled' : 'tonal'} theme={theme}
          onClick={() => switchScene(s.id)}>{s.label}</M3Button>
      ))}
      <span className="ctrl-note">{real3D ? '3D 虚拟实验（替代实物实验）' : '2D 示意（矢量关系）'}</span>
    </div>
    <div className="ctrl-sliders">
      <LabSlider label="播放进度" value={Math.round(t * 100)} min={0} max={100} unit="%" theme={theme}
        onChange={v => { setPlaying(false); setT(v / 100); }} />
      {scene === 'river' ? <>
        <LabSlider label="船速 v船" value={river.boatSpeed} min={1} max={12} step={0.5} unit="m/s" theme={theme}
          onChange={v => setRiver(p => ({ ...p, boatSpeed: v }))} />
        <LabSlider label="水速 v水" value={river.current} min={0} max={10} step={0.5} unit="m/s" theme={theme}
          onChange={v => setRiver(p => ({ ...p, current: v }))} />
        <LabSlider label="船头偏角" value={river.headingDeg} min={-80} max={80} step={5} unit="°" theme={theme}
          onChange={v => setRiver(p => ({ ...p, headingDeg: v }))} />
      </> : <>
        <LabSlider label={scene === 'rope' ? '绳端速度' : 'B 球速度'} value={link.drive} min={1} max={8} step={0.5} unit="m/s" theme={theme}
          onChange={v => setLink(p => ({ ...p, drive: v }))} />
        <LabSlider label="绳（杆）夹角 θ" value={link.angleDeg} min={10} max={75} step={5} unit="°" theme={theme}
          onChange={v => setLink(p => ({ ...p, angleDeg: v }))} />
      </>}
    </div>
  </>;

  const quizPanel = <>
    <h3>分层练习（12 题 · 改编与摘取）</h3>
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
