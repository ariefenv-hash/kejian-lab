import { useMemo, useState } from 'react';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { LabSlider, LabSwitch, M3Button } from './Controls';
import { ProjectileLab2D } from './ProjectileLab2D';
import { ProjectileLab3D } from './ProjectileLab3D';
import { CriticalPills, FoldCard, LabPlayer, ReadTable, StatusBox, StepsList } from './LabConsole';
import { useLabPlayback } from './useLabPlayback';
import { DEFAULT_CHECKS, DEFAULT_PARAMS, G, checkLabel, projectileState,
  type Apparatus, type InstallChecks, type ProjectileParams } from '../experiment/projectile';
import { APPARATUS_IDS, APPARATUS_SPECS, FAULT_PRESETS } from '../experiment/projectileSpec';

/** 安装检查的五项，逐条对应资料「注意事项」，全部用实验田开关。 */
const CHECK_KEYS: (keyof InstallChecks)[] = ['level', 'vertical', 'sameSpot', 'centerOrigin', 'noFriction'];

/**
 * 第 5.3 节演示层：三套装置 + 五项安装检查 + 实验田滑块 + 故障预设。
 * 2D 与 3D 共用 projectile.ts 同一组参数；切换装置时材质清单同步更新。
 */
export function useProjectileExperiment(theme: M3ThemeTokens) {
  const [p, setP] = useState<ProjectileParams>(DEFAULT_PARAMS);
  const [real3D, setReal3D] = useState(false);
  const [preset, setPreset] = useState<string | null>(null);
  const [critical, setCritical] = useState(false);
  const patch = (x: Partial<ProjectileParams>) => setP(v => ({ ...v, ...x }));
  const patchCheck = (k: keyof InstallChecks, v: boolean) =>
    setP(s => ({ ...s, checks: { ...s.checks, [k]: v } }));

  const S = projectileState(p);
  // LabPlayer 的 stages 是「时间点（秒）」，不是序号：按频闪周期给出等时曝光时刻
  const stages = useMemo(() => {
    const n = Math.min(24, Math.max(1, Math.floor(S.duration / p.T)));
    return Array.from({ length: n }, (_, i) => Math.min(S.duration, (i + 1) * p.T));
  }, [S.duration, p.T]);
  const P = useLabPlayback(S.duration, stages, p.apparatus);
  const now: ProjectileParams = { ...p, t: P.t };

  const switchApparatus = (a: Apparatus) => { patch({ apparatus: a }); P.reset(); setPreset(null); setCritical(false); };
  const pickFault = (id: string) => {
    const f = FAULT_PRESETS.find(x => x.id === id);
    if (!f) return;
    setPreset(id); setCritical(true); P.reset();
    setP(v => ({ ...v, tiltDeg: f.tiltDeg, checks: { ...DEFAULT_CHECKS, [f.fault]: false } }));
  };
  const resetAll = () => { setP({ ...DEFAULT_PARAMS, apparatus: p.apparatus }); setPreset(null); setCritical(false); P.reset(); };

  const demo = real3D
    ? <ProjectileLab3D params={now} theme={theme} />
    : <ProjectileLab2D params={now} theme={theme} />;

  const player = <LabPlayer t={P.timeSec} duration={P.duration} playing={P.playing} speed={P.speed}
    stages={stages} theme={theme} onPlay={P.play} onPause={P.pause} onSeek={P.seek}
    onStep={P.stepOnce} onReset={P.reset} onSpeed={P.setSpeed} />;

  const spec = APPARATUS_SPECS[p.apparatus];
  const statusHtml = p.apparatus === 'flash'
    ? `$\\Delta x = v_0T = ${S.horizontalStep.toFixed(3)}\\,\\mathrm{m}$，$\\Delta y = gT^2 = ${S.deltaY.toFixed(3)}\\,\\mathrm{m}$`
    : p.apparatus === 'compare'
      ? `$y = \\frac{1}{2}gt^2$，$t = \\sqrt{\\frac{2y}{g}}$，两球 $t$ 相同与 $v_0$ 无关`
      : `$y, 4y, 9y \\Rightarrow t = T, 2T, 3T$，$x = v_0t = ${S.horizontalStep.toFixed(3)}n\\,\\mathrm{m}$`;

  const controls = <>
    <div className="ctrl-row exp-apps">
      {APPARATUS_IDS.map(id => (
        <M3Button key={id} act={`apparatus-${id}`} variant={p.apparatus === id ? 'filled' : 'tonal'}
          theme={theme} onClick={() => switchApparatus(id)}>{APPARATUS_SPECS[id].label}</M3Button>
      ))}
      <M3Button act="exp-reset" variant="outlined" theme={theme} onClick={resetAll}>重置</M3Button>
      <span className="ctrl-note">{real3D ? '3D 虚拟装置（真实材质）' : '2D 坐标纸示意'}</span>
    </div>

    <div className="exp-checks" data-exp-checks aria-label="安装检查">
      <span className="exp-checks-lead">安装检查</span>
      {CHECK_KEYS.map(k => (
        <label key={k} className={`exp-check${p.checks[k] ? '' : ' off'}`} data-check={k}>
          <LabSwitch checked={p.checks[k]} onChange={v => patchCheck(k, v)} label={checkLabel(k)} theme={theme} />
          <span>{checkLabel(k)}</span>
        </label>
      ))}
    </div>

    <div className="ctrl-sliders exp-sliders">
      {spec.params.map(v => (
        <LabSlider key={v.key} label={v.label} value={(p as unknown as Record<string, number>)[v.key]}
          min={v.min} max={v.max} step={v.step} unit={v.unit} theme={theme}
          onChange={x => patch({ [v.key]: x } as Partial<ProjectileParams>)} />
      ))}
      <CriticalPills items={FAULT_PRESETS.map((f, i) => ({ v: i, label: f.label, tip: `演示：${checkLabel(f.fault)}被破坏` }))}
        onPick={i => pickFault(FAULT_PRESETS[i].id)} />
    </div>

    <StatusBox html={statusHtml}
      keyLine={S.valid ? S.conclusion : `安装检查未通过（${S.faults.length} 项）：${S.faults[0]}`} />
    <FoldCard title="实验器材 / 读数表">
      <StepsList items={['调斜槽末端切线水平', '铅垂线检查背板与 y 轴', '同一位置由静止释放、逐次描点', '以球心投影为原点连平滑曲线']}
        current={Math.min(3, Math.floor(P.timeSec / Math.max(P.duration / 4, .01)))} />
      <ReadTable head={['量', '数值', '单位']} rows={[
        ['$v_0$', p.v0.toFixed(2), '$\\mathrm{m/s}$'],
        ['$T$', p.T.toFixed(2), '$\\mathrm{s}$'],
        ['$\\Delta y=gT^2$', S.deltaY.toFixed(3), '$\\mathrm{m}$'],
        ['$g$', G.toFixed(1), '$\\mathrm{m/s^2}$'],
      ]} highlight={2} />
    </FoldCard>
  </>;

  return { demo, controls, player, mode: (
    <div className="mode-switch">
      <LabSwitch checked={real3D} onChange={setReal3D} label="3D 虚拟实验" theme={theme} />
      <span>实物实验替代</span>
    </div>
  ) };
}
