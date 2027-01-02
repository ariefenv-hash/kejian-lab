import { useMemo, useState } from 'react';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { LabSlider, LabSwitch, M3Button } from './Controls';
import { ProjectileLab2D } from './ProjectileLab2D';
import { ProjectileLab3D } from './ProjectileLab3D';
import { CriticalPills, FoldCard, LabPlayer, ReadTable, StatusBox, StepsList } from './LabConsole';
import { useLabPlayback } from './useLabPlayback';
import {
  DEFAULT_CHECKS,
  DEFAULT_PARAMS,
  checkDetail,
  checkLabel,
  projectileState,
  releaseHeightFromV0,
  simulateSingleDropAtStop,
  v0FromReleaseHeight,
  type Apparatus,
  type InstallChecks,
  type ProjectileParams,
  type RecordedMark,
} from '../experiment/projectile';
import { APPARATUS_IDS, APPARATUS_SPECS, FAULT_PRESETS } from '../experiment/projectileSpec';

const CHECK_KEYS: (keyof InstallChecks)[] = ['level', 'vertical', 'sameSpot', 'centerOrigin', 'noFriction'];
/** 斜槽滚下阶段的真实演示时长：让「沿斜槽由静止滚下」看得见，而不是 0.1s 一闪而过 */
const ROLL_SEC = 0.72;

/**
 * 第 5.3 节演示控制层：
 * - 物理耦合（释放高度 h 与出口初速度 v₀ 双向守恒关联）
 * - 三套方案（斜槽描迹 / 频闪照相 / 对比实验）
 * - 斜槽描迹支持手动「放球留痕」、一键「自动扫点」、清除印迹与挡板 N 拖拽
 * - 逐差法数据表与最小二乘法拟合读数
 */
export function useProjectileExperiment(theme: M3ThemeTokens) {
  const [p, setP] = useState<ProjectileParams>(DEFAULT_PARAMS);
  const [real3D, setReal3D] = useState(false);
  const [preset, setPreset] = useState<string | null>(null);
  const [recordedMarks, setRecordedMarks] = useState<RecordedMark[]>([]);

  /** 更新参数：当在斜槽或频闪模式下修改 release 或 v0 时，真实物理耦合另一量 */
  const patch = (x: Partial<ProjectileParams>) => {
    setP((prev) => {
      const next = { ...prev, ...x };
      const g = next.g || 9.8;
      if (prev.apparatus !== 'compare') {
        if ('release' in x && !('v0' in x)) {
          next.v0 = Number(Math.min(3.2, Math.max(0.6, v0FromReleaseHeight(next.release, g))).toFixed(2));
        } else if ('v0' in x && !('release' in x)) {
          next.release = Number(Math.min(0.6, Math.max(0.05, releaseHeightFromV0(next.v0, g))).toFixed(3));
        }
      }
      return next;
    });
  };

  const patchCheck = (k: keyof InstallChecks, v: boolean) => {
    setPreset(null);
    setP((s) => ({ ...s, checks: { ...s.checks, [k]: v } }));
  };

  const S = useMemo(() => projectileState(p), [p]);

  const stages = useMemo(() => {
    const n = Math.min(24, Math.max(1, Math.floor(S.duration / p.T)));
    return Array.from({ length: n }, (_, i) => Math.min(S.duration, (i + 1) * p.T));
  }, [S.duration, p.T]);

  const rollSec = p.apparatus === 'chute' ? ROLL_SEC : 0;
  const totalDuration = S.duration + rollSec;
  // 时间轴刻度与单步关键帧按「总演示时间」定位，飞行段整体后移滚下时长
  const playStages = useMemo(() => stages.map((v) => v + rollSec), [stages, rollSec]);
  const P = useLabPlayback(totalDuration, playStages, p.apparatus);
  const rollFrac = totalDuration > 0 ? rollSec / totalDuration : 0;
  // 前段播放「沿斜槽滚下」，后段才把归一化进度交给平抛飞行内核
  const rollProgress = rollFrac > 0 ? Math.min(1, P.t / rollFrac) : 1;
  const flightT = rollFrac > 0 ? Math.max(0, (P.t - rollFrac) / (1 - rollFrac)) : P.t;
  const now: ProjectileParams = { ...p, t: flightT };

  const switchApparatus = (a: Apparatus) => {
    setP((prev) => ({
      ...prev,
      apparatus: a,
      release: a === 'compare' ? 1.4 : Number(releaseHeightFromV0(prev.v0, prev.g).toFixed(3)),
    }));
    P.reset();
    setPreset(null);
  };

  const pickFault = (id: string) => {
    const f = FAULT_PRESETS.find((x) => x.id === id);
    if (!f) return;
    setPreset(id);
    P.reset();
    setP((v) => ({
      ...v,
      tiltDeg: f.tiltDeg,
      checks: { ...DEFAULT_CHECKS, [f.fault]: false },
    }));
  };

  const dropSingleTrial = () => {
    const mark = simulateSingleDropAtStop(p, recordedMarks.length + 1);
    if (mark) {
      setRecordedMarks((prev) => [...prev.slice(-19), mark]);
    }
  };

  const autoTraceMarks = () => {
    const heights = [0.22, 0.42, 0.65, 0.92, 1.22, 1.5];
    const nextMarks: RecordedMark[] = [];
    heights.forEach((sy, idx) => {
      const m = simulateSingleDropAtStop({ ...p, stopY: sy }, idx + 1);
      if (m) nextMarks.push(m);
    });
    setRecordedMarks(nextMarks);
  };

  const clearMarks = () => setRecordedMarks([]);

  const resetAll = () => {
    setP({ ...DEFAULT_PARAMS, apparatus: p.apparatus, release: p.apparatus === 'compare' ? 1.4 : DEFAULT_PARAMS.release });
    setPreset(null);
    setRecordedMarks([]);
    P.reset();
  };

  const demo = real3D ? (
    <ProjectileLab3D params={now} theme={theme} recordedMarks={recordedMarks} rollProgress={rollProgress} />
  ) : (
    <ProjectileLab2D
      params={now}
      theme={theme}
      recordedMarks={recordedMarks}
      rollProgress={rollProgress}
      onPatch={patch}
      onDropTrial={dropSingleTrial}
    />
  );

  const player = (
    <LabPlayer
      t={P.timeSec}
      duration={P.duration}
      playing={P.playing}
      speed={P.speed}
      stages={playStages}
      theme={theme}
      onPlay={P.play}
      onPause={P.pause}
      onSeek={P.seek}
      onStep={P.stepOnce}
      onReset={P.reset}
      onSpeed={P.setSpeed}
    />
  );

  const spec = APPARATUS_SPECS[p.apparatus];
  // 单独算好落点串：公式模板里不再嵌模板，LaTeX 片段才可被静态逐段解析
  const stopHitTex = S.stopHit
    ? `${S.stopHit.x.toFixed(2)},\\,${S.stopHit.y.toFixed(2)}`
    : '-';

  const statusHtml =
    p.apparatus === 'flash'
      ? `$\\Delta x = v_0 T = ${S.horizontalStep.toFixed(3)}\\,\\mathrm{m}$，$\\Delta^2 y = ${S.measuredDeltaY.toFixed(4)}\\,\\mathrm{m}$，$g_{\\text{反演}} = ${S.gMeasured.toFixed(2)}\\,\\mathrm{m/s^2}$`
      : p.apparatus === 'compare'
        ? `$H = ${S.boardHeight.toFixed(2)}\\,\\mathrm{m}$，$t_{\\text{落地}} = \\sqrt{\\frac{2H}{g}} = ${S.duration.toFixed(3)}\\,\\mathrm{s}$，射程 $x = ${S.range.toFixed(3)}\\,\\mathrm{m}$`
        : `$v_0 = \\sqrt{\\frac{10}{7}gh\\eta} = ${p.v0.toFixed(2)}\\,\\mathrm{m/s}$，挡板落点 $(${stopHitTex})\\,\\mathrm{m}$`;

  const controls = (
    <>
      <div className="ctrl-row exp-apps">
        <div className="exp-app-seg" role="group" aria-label="实验方案切换">
          {APPARATUS_IDS.map((id) => (
            <M3Button
              key={id}
              act={`apparatus-${id}`}
              variant={p.apparatus === id ? 'filled' : 'tonal'}
              theme={theme}
              onClick={() => switchApparatus(id)}
            >
              {APPARATUS_SPECS[id].label}
            </M3Button>
          ))}
        </div>

        {p.apparatus === 'chute' && (
          <div className="exp-trial-actions">
            <M3Button act="drop-trial" variant="tonal" theme={theme} onClick={dropSingleTrial}>
              放球留痕 ({recordedMarks.length})
            </M3Button>
            <M3Button act="auto-trace" variant="outlined" theme={theme} onClick={autoTraceMarks}>
              扫点描迹
            </M3Button>
            {recordedMarks.length > 0 && (
              <M3Button act="clear-marks" variant="text" theme={theme} onClick={clearMarks}>
                清点
              </M3Button>
            )}
          </div>
        )}

        <M3Button act="exp-reset" variant="outlined" theme={theme} onClick={resetAll}>
          重置
        </M3Button>
        <span className="ctrl-note">{real3D ? '3D PBR 虚拟实验台' : '2D 高精矢量实验台'}</span>
      </div>

      <div className="exp-checks" data-exp-checks aria-label="安装与操作规范检查">
        <span className="exp-checks-lead">安装检查</span>
        {CHECK_KEYS.map((k) => (
          <label
            key={k}
            className={`exp-check${p.checks[k] ? '' : ' off'}`}
            data-check={k}
            title={checkDetail(k)}
          >
            <LabSwitch
              checked={p.checks[k]}
              onChange={(v) => patchCheck(k, v)}
              label={checkLabel(k)}
              theme={theme}
            />
            <span>{checkLabel(k)}</span>
          </label>
        ))}
      </div>

      <div className="ctrl-sliders exp-sliders">
        {spec.params.map((v) => (
          <LabSlider
            key={v.key}
            label={v.label}
            value={p[v.key]}
            min={v.min}
            max={v.max}
            step={v.step}
            unit={v.unit}
            theme={theme}
            onChange={(x) => patch({ [v.key]: x } as Partial<ProjectileParams>)}
          />
        ))}
      </div>

      <div className="exp-fault-strip">
        <span className="exp-fault-lead">故障模拟</span>
        <CriticalPills
          items={FAULT_PRESETS.map((f, i) => ({
            v: i,
            label: f.label,
            tip: `一键破坏：${checkLabel(f.fault)}`,
          }))}
          onPick={(i) => pickFault(FAULT_PRESETS[i].id)}
        />
        {preset && (
          <button
            type="button"
            className="fault-clear-btn"
            onClick={() => {
              setPreset(null);
              setP((v) => ({ ...v, tiltDeg: 0, checks: { ...DEFAULT_CHECKS } }));
            }}
          >
            恢复规范安装
          </button>
        )}
      </div>

      <StatusBox
        html={statusHtml}
        keyLine={
          S.valid
            ? `● 规范 · ${S.conclusion}`
            : `▲ 偏差（${S.faults.length} 项）· ${S.faults[0]}`
        }
      />

      <FoldCard title="实验步骤 / 频闪逐差读数表">
        <StepsList
          items={[
            '用铅垂线校准背板竖直，复写纸与白纸压平固定',
            '把钢球放斜槽末端能静止，确认末端切线水平',
            '选定同一释放高度 h 由静止释放，上下调节挡板 N 逐点留痕',
            '取槽口球心投影为原点 O，用平滑曲线连接印迹并检验 y ∝ x²',
          ]}
          current={Math.min(3, Math.floor(P.timeSec / Math.max(P.duration / 4, 0.01)))}
        />
        <ReadTable
          head={['帧 i', 't (s)', 'x (m)', 'y (m)', 'Δx (m)', 'Δy (m)']}
          rows={S.marks.slice(1, 7).map((m) => [
            `P${m.i}`,
            m.t.toFixed(2),
            m.x.toFixed(3),
            m.y.toFixed(3),
            m.dx.toFixed(3),
            m.dy.toFixed(3),
          ])}
          highlight={Math.min(5, Math.max(0, Math.floor(P.timeSec / Math.max(p.T, 0.02)) - 1))}
        />
      </FoldCard>
    </>
  );

  return {
    demo,
    controls,
    player,
    mode: (
      <div className="mode-switch">
        <LabSwitch checked={real3D} onChange={setReal3D} label="3D 虚拟实验" theme={theme} />
        <span>{real3D ? '3D 虚拟实验台' : '切到 3D 虚拟实验'}</span>
      </div>
    ),
  };
}
