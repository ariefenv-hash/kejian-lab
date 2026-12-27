import { useMemo, useState } from 'react';
import { DEFAULT_DISPLAY, LabCanvas, type DisplayFlags, type Scene } from '../../src/components/LabCanvas';
import { Real3DView } from '../../src/components/Real3DView';
import { LabSlider, LabSwitch, M3Button } from '../../src/components/Controls';
import { LessonFrame } from '../../src/components/LessonFrame';
import { useLabPlayback } from '../../src/components/useLabPlayback';
import { CriticalPills, DisplayChips, FoldCard, LabPlayer, PresetSeg, ReadTable, StatusBox, StepsList } from '../../src/components/LabConsole';
import { DrillPanel } from '../../src/components/DrillPanel';
import type { LessonProps } from '../../src/lessonTypes';
import { riverState, waxState, type RiverParams, type WaxParams } from '../../src/physics';
import { content } from './content';

const DEFAULT_WAX: WaxParams = { vx: 0.6, vy: 0.8, length: 8, t: 0 };
const DEFAULT_RIVER: RiverParams = { width: 60, boatSpeed: 5, current: 3, headingDeg: 0, t: 0 };

const PRESETS = [
  { id: 'uu', label: '均匀直合' }, { id: 'slow', label: '慢水平' },
  { id: 'straight', label: '垂直到岸' }, { id: 'slowboat', label: '船慢于水' },
];

/** 课时层：把框架、自编内容与本站演示逻辑组装起来；框架层不动。 */
const Lesson: React.FC<LessonProps> = ({ theme }) => {
  const [stage, setStage] = useState(0);
  const [scene, setScene] = useState<Scene>('wax');
  const [real3D, setReal3D] = useState(false);
  const [wax, setWax] = useState(DEFAULT_WAX);
  const [river, setRiver] = useState(DEFAULT_RIVER);
  const [display, setDisplay] = useState<DisplayFlags>(DEFAULT_DISPLAY);
  const [preset, setPreset] = useState<string | null>(null);
  const [critical, setCritical] = useState(false);
  const [figure, setFigure] = useState('');

  const duration = scene === 'wax' ? waxState(wax).totalTime : Math.min(riverState(river).time, 60);
  const stages = useMemo(() => Array.from({ length: Math.max(1, Math.floor(duration)) }, (_, i) => i + 1), [duration]);
  const P = useLabPlayback(duration, stages, scene);
  const ws = waxState(wax), rs = riverState(river);

  // 播放进度写回参数（physics 的 t 是归一化进度）
  const waxNow = { ...wax, t: P.t }, riverNow = { ...river, t: P.t };

  const pickStage = (i: number) => {
    setStage(i);
    const next: Scene = i <= 1 ? 'wax' : 'river';
    if (next !== scene) { setScene(next); P.reset(); }
  };
  const switchScene = () => { setScene(s => s === 'wax' ? 'river' : 'wax'); P.reset(); };

  const pickPreset = (id: string) => {
    setPreset(id); P.reset();
    if (id === 'uu') setWax({ ...DEFAULT_WAX, vx: .8, vy: .8 });
    if (id === 'slow') setWax({ ...DEFAULT_WAX, vx: .3, vy: 1.2 });
    if (id === 'straight') setRiver({ ...DEFAULT_RIVER, boatSpeed: 5, current: 3, headingDeg: 37 });
    if (id === 'slowboat') setRiver({ ...DEFAULT_RIVER, boatSpeed: 2, current: 5 });
    setScene(id === 'straight' || id === 'slowboat' ? 'river' : 'wax');
  };

  const demo = real3D
    ? <Real3DView scene={scene} wax={waxNow} river={riverNow} theme={theme} />
    : <LabCanvas scene={scene} wax={waxNow} river={riverNow} theme={theme}
        display={display} critical={critical} figure={figure} />;

  const player = <LabPlayer t={P.timeSec} duration={P.duration} playing={P.playing} speed={P.speed}
    stages={stages} theme={theme} onPlay={P.play} onPause={P.pause} onSeek={P.seek}
    onStep={P.stepOnce} onReset={P.reset} onSpeed={P.setSpeed} />;

  const critItems = scene === 'wax'
    ? [{ v: 45, label: 'vₓ = vᵧ（45°）', tip: '两分速度相等' }, { v: 90, label: '只看竖直', tip: '水平分速度为零' }]
    : [{ v: 90, label: '$\\theta=90^\\circ$ 时间最短', tip: '船头垂直河岸' },
       ...(rs.canGoStraight ? [{ v: Math.round(rs.straightHeadingDeg * 10) / 10, label: '$\\theta$ 使位移最短', tip: '合速度垂直河岸（偏上游）' }]
         : [{ v: 0, label: '$v_{\\text{船}}<v_{\\text{水}}$ 相切', tip: '矢量圆切线' }])];

  const controls = <>
    <div className="ctrl-row">
      <M3Button act="reset-demo" variant="outlined" theme={theme} onClick={P.reset}>重置</M3Button>
      <M3Button act="switch-scene" variant="tonal" theme={theme} onClick={switchScene}>
        {scene === 'wax' ? '看渡河模型' : '看蜡块模型'}
      </M3Button>
      <span className="ctrl-note">{real3D ? '3D 虚拟实验（替代实物实验）' : '2D 黑板示意（矢量关系）'}</span>
    </div>
    <PresetSeg presets={PRESETS} value={preset} onPick={pickPreset} />
    <DisplayChips value={display} onChange={setDisplay} />
    <div className="ctrl-sliders">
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
      <CriticalPills items={critItems} onPick={v => {
        setCritical(true);
        if (scene === 'wax') { if (v === 45) setWax(p => ({ ...p, vx: p.vy })); else setWax(p => ({ ...p, vx: 0 })); }
        else if (v === 90) setRiver(p => ({ ...p, headingDeg: 0 }));
        else if (v > 0) setRiver(p => ({ ...p, headingDeg: v }));
      }} />
    </div>
    <StatusBox
      html={scene === 'wax'
        ? `$v_{\\text{合}} = \\sqrt{v_x^2+v_y^2} = ${ws.speed.toFixed(2)}\\,\\mathrm{m/s}$，方向 $\\tan\\theta = \\frac{v_y}{v_x}$`
        : `$t = \\frac{d}{v_{\\text{船}}\\cos\\theta} = ${rs.time.toFixed(1)}\\,\\mathrm{s}$，漂移 $x = ${rs.drift.toFixed(1)}\\,\\mathrm{m}$`}
      keyLine={scene === 'wax' ? '两分运动互不干扰、同时进行；合运动仍是匀速直线。'
        : rs.canGoStraight ? '船速大于水速：可让合速度垂直河岸，位移最短即河宽。' : '船速小于水速：合速度沿矢量圆切线时位移最短。'} />
    <FoldCard title="解题步骤 / 读数表">
      <StepsList items={['确定研究对象与参考系', '分清合速度与分速度', '画平行四边形或矢量圆', '代入结论式并核对单位']}
        current={Math.min(3, Math.floor(P.timeSec / Math.max(P.duration / 4, .01)))} />
      <ReadTable head={['量', '数值', '单位']} rows={scene === 'wax'
        ? [['$v_x$', wax.vx.toFixed(2), '$\\mathrm{m/s}$'], ['$v_y$', wax.vy.toFixed(2), '$\\mathrm{m/s}$'], ['$v_{\\text{合}}$', ws.speed.toFixed(2), '$\\mathrm{m/s}$'], ['$\\theta$', ws.angleDeg.toFixed(0), '$^\\circ$']]
        : [['$v_{\\text{船}}$', river.boatSpeed.toFixed(1), '$\\mathrm{m/s}$'], ['$v_{\\text{水}}$', river.current.toFixed(1), '$\\mathrm{m/s}$'],
           ['$t$', rs.time.toFixed(1), '$\\mathrm{s}$'], ['漂移 $x$', rs.drift.toFixed(1), '$\\mathrm{m}$']]} highlight={3} />
    </FoldCard>
  </>;

  return (
    <LessonFrame
      content={content} theme={theme} stage={stage} onStage={pickStage}
      demo={demo} dock={player} controls={controls}
      quizPanel={<DrillPanel items={content.quiz} theme={theme} heading="课堂练习（分层）" onFigure={setFigure} />}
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
