import { useMemo, useState } from 'react';
import { DEFAULT_DISPLAY, LabCanvas, type DisplayFlags, type Scene } from '../../src/components/LabCanvas';
import { Real3DView } from '../../src/components/Real3DView';
import { LabSlider, LabSwitch, M3Button } from '../../src/components/Controls';
import { LessonFrame } from '../../src/components/LessonFrame';
import { useLabPlayback } from '../../src/components/useLabPlayback';
import { CriticalPills, DisplayChips, FoldCard, LabPlayer, PresetSeg, ReadTable, StatusBox, StepsList } from '../../src/components/LabConsole';
import { DrillPanel } from '../../src/components/DrillPanel';
import type { LessonProps } from '../../src/lessonTypes';
import { riverState, ropeState, rodState, type LinkParams, type RiverParams, type WaxParams } from '../../src/physics';
import { content } from './content';

const DEFAULT_WAX: WaxParams = { vx: 0.6, vy: 0.8, length: 8, t: 0 };
const DEFAULT_RIVER: RiverParams = { width: 200, boatSpeed: 5, current: 3, headingDeg: 0, t: 0 };
const DEFAULT_LINK: LinkParams = { drive: 4, angleDeg: 35, t: 0 };

const SCENES: { id: Scene; label: string }[] = [
  { id: 'river', label: '渡河三类情况' },
  { id: 'rope', label: '绳关联' },
  { id: 'rod', label: '杆关联' },
];
const PRESETS = [
  { id: 'mintime', label: '最短时间' }, { id: 'straight', label: '垂直到岸' },
  { id: 'slowboat', label: '船慢于水' }, { id: 'rope45', label: '绳 45°' }, { id: 'rod45', label: '杆 45°' },
];

/** 专题课时层：把框架、自编内容与三个演示场景组装起来，框架层不动。 */
const Lesson: React.FC<LessonProps> = ({ theme }) => {
  const [stage, setStage] = useState(0);
  const [scene, setScene] = useState<Scene>('river');
  const [real3D, setReal3D] = useState(false);
  const [wax] = useState(DEFAULT_WAX);
  const [river, setRiver] = useState(DEFAULT_RIVER);
  const [link, setLink] = useState(DEFAULT_LINK);
  const [display, setDisplay] = useState<DisplayFlags>(DEFAULT_DISPLAY);
  const [preset, setPreset] = useState<string | null>(null);
  const [critical, setCritical] = useState(false);
  const [figure, setFigure] = useState('');

  const duration = scene === 'river' ? Math.min(riverState(river).time, 80) : 10;
  const stages = useMemo(() => Array.from({ length: Math.max(1, Math.floor(duration / 5)) }, (_, i) => (i + 1) * 5), [duration]);
  const P = useLabPlayback(duration, stages, scene);
  const rs = riverState(river);
  const ls = scene === 'rope' ? ropeState(link) : rodState(link);
  const riverNow = { ...river, t: P.t }, linkNow = { ...link, t: P.t };

  const pickStage = (i: number) => {
    setStage(i);
    // 前四环节看渡河，小结与练习切到关联模型；用户仍可随时手动切场景
    const next: Scene = i <= 3 ? 'river' : 'rope';
    if (next !== scene) { setScene(next); P.reset(); }
  };
  const switchScene = (s: Scene) => { setScene(s); P.reset(); };

  const pickPreset = (id: string) => {
    setPreset(id); P.reset(); setCritical(id === 'slowboat');
    if (id === 'mintime') { setScene('river'); setRiver({ ...DEFAULT_RIVER, headingDeg: 0 }); }
    if (id === 'straight') { setScene('river'); setRiver({ ...DEFAULT_RIVER, headingDeg: 37 }); }
    if (id === 'slowboat') { setScene('river'); setRiver({ ...DEFAULT_RIVER, boatSpeed: 2, current: 5 }); }
    if (id === 'rope45') { setScene('rope'); setLink({ ...DEFAULT_LINK, angleDeg: 45 }); }
    if (id === 'rod45') { setScene('rod'); setLink({ ...DEFAULT_LINK, angleDeg: 45 }); }
  };

  const demo = real3D
    ? <Real3DView scene={scene} wax={wax} river={riverNow} link={linkNow} theme={theme} />
    : <LabCanvas scene={scene} wax={wax} river={riverNow} link={linkNow} theme={theme}
        display={display} critical={critical} figure={figure} />;

  const player = <LabPlayer t={P.timeSec} duration={P.duration} playing={P.playing} speed={P.speed}
    stages={stages} theme={theme} onPlay={P.play} onPause={P.pause} onSeek={P.seek}
    onStep={P.stepOnce} onReset={P.reset} onSpeed={P.setSpeed} />;

  const critItems = scene === 'river'
    ? [{ v: 90, label: '$\\theta=90^\\circ$ 时间最短', tip: '船头垂直河岸' },
       ...(rs.canGoStraight ? [{ v: Math.round(rs.straightHeadingDeg * 10) / 10, label: '$\\theta$ 位移最短', tip: '合速度垂直河岸（偏上游）' }]
         : [{ v: 0, label: '$v_{\\text{船}}<v_{\\text{水}}$ 相切', tip: '矢量圆切线' }])]
    : [{ v: 45, label: '$\\theta=45^\\circ$', tip: '沿绳/杆分量与合速度成等腰关系' }];

  const controls = <>
    <div className="ctrl-row">
      <M3Button act="reset-demo" variant="outlined" theme={theme} onClick={P.reset}>重置</M3Button>
      {SCENES.map(s => (
        <M3Button key={s.id} act={`scene-${s.id}`} variant={scene === s.id ? 'filled' : 'tonal'} theme={theme}
          onClick={() => switchScene(s.id)}>{s.label}</M3Button>
      ))}
      <span className="ctrl-note">{real3D ? '3D 虚拟实验（替代实物实验）' : '2D 黑板示意（矢量关系）'}</span>
    </div>
    <PresetSeg presets={PRESETS} value={preset} onPick={pickPreset} />
    <DisplayChips value={display} onChange={setDisplay} />
    <div className="ctrl-sliders">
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
      <CriticalPills items={critItems} onPick={v => {
        setCritical(true);
        if (scene === 'river') { if (v === 90) setRiver(p => ({ ...p, headingDeg: 0 })); else if (v > 0) setRiver(p => ({ ...p, headingDeg: v })); }
        else setLink(p => ({ ...p, angleDeg: v }));
      }} />
    </div>
    <StatusBox
      html={scene === 'river'
        ? `$v_{\\text{合}} = v_{\\text{船}} + v_{\\text{水}}$，$t = \\frac{d}{v_{\\text{船}}\\cos\\theta} = ${rs.time.toFixed(1)}\\,\\mathrm{s}$，最短位移 $${rs.minDistance.toFixed(1)}\\,\\mathrm{m}$`
        : scene === 'rope'
          ? `$v_{\\text{物}} = \\frac{v_{\\text{绳}}}{\\cos\\theta} = ${ls.actual.toFixed(2)}\\,\\mathrm{m/s}$，$v_{\\perp} = v_{\\text{物}}\\sin\\theta$`
          : `$v_A\\cos\\theta = v_B\\sin\\theta \\Rightarrow v_A = v_B\\tan\\theta = ${ls.actual.toFixed(2)}\\,\\mathrm{m/s}$`}
      keyLine={scene === 'river'
        ? (rs.canGoStraight ? '能垂直到达：合速度垂直河岸时位移最短，等于河宽。' : '船速小于水速：合速度沿矢量圆切线时位移最短。')
        : '要分解的是物体的实际速度；沿绳（杆）方向的分速度两端相等。'} />
    <FoldCard title="解题四步 / 读数表">
      <StepsList items={['确定合速度（实际运动方向）', '沿绳/杆与垂直方向分解', '用沿杆分量相等列式', '代入数值并核对单位']}
        current={Math.min(3, Math.floor(P.timeSec / Math.max(P.duration / 4, .01)))} />
      <ReadTable head={['量', '数值', '单位']} rows={scene === 'river'
        ? [['$v_{\\text{船}}$', river.boatSpeed.toFixed(1), '$\\mathrm{m/s}$'], ['$v_{\\text{水}}$', river.current.toFixed(1), '$\\mathrm{m/s}$'],
           ['$t$', rs.time.toFixed(1), '$\\mathrm{s}$'], ['最短位移 $x_{\\min}$', rs.minDistance.toFixed(1), '$\\mathrm{m}$']]
        : [['$v_B/v_{\\text{绳}}$', link.drive.toFixed(1), '$\\mathrm{m/s}$'], ['$\\theta$', link.angleDeg, '$^\\circ$'],
           ['沿分量 $v_{\\text{沿}}$', ls.along.toFixed(2), '$\\mathrm{m/s}$'], ['实际速度 $v_{\\text{物}}$', ls.actual.toFixed(2), '$\\mathrm{m/s}$']]} highlight={3} />
    </FoldCard>
  </>;

  return (
    <LessonFrame
      content={content} theme={theme} stage={stage} onStage={pickStage}
      demo={demo} dock={player} controls={controls}
      quizPanel={<DrillPanel items={content.quiz} theme={theme} heading="分层练习" onFigure={setFigure} />}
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
