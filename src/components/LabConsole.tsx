import { useState, type ReactNode } from 'react';
import { AospExpressiveSlider } from '../drop-in/components/AospExpressiveSlider';
import { M3Button } from './Controls';
import { mathHtml } from '../blackboard/mathText';
import { MathText } from './MathText';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';
import { LabIcon } from './LabIcons';
import type { DisplayFlags } from './LabCanvas';

/* ───────────── 播放器：播放 / 单步 / 回到开始 / 倍速 / 时间轴刻度 ───────────── */
export const LabPlayer: React.FC<{
  t: number; duration: number; playing: boolean; speed: number; stages: number[]; theme: M3ThemeTokens;
  onPlay: () => void; onPause: () => void; onSeek: (v: number) => void; onStep: () => void;
  onReset: () => void; onSpeed: (v: number) => void;
}> = ({ t, duration, playing, speed, stages, theme, onPlay, onPause, onSeek, onStep, onReset, onSpeed }) => {
  const done = t >= duration - 1e-6 && t > 0;
  return (
    <div className="lab-player" data-player>
      <div className="player-btns">
        <M3Button act="toggle-play" variant="filled" theme={theme} onClick={() => playing ? onPause() : onPlay()}>
          <span className="btn-ico-row"><LabIcon name={playing ? 'pause' : done ? 'reset' : 'play'} />
            {playing ? '暂停' : done ? '重播' : '播放'}</span>
        </M3Button>
        <M3Button act="player-step" variant="outlined" theme={theme} onClick={onStep}>
          <span className="btn-ico-row"><LabIcon name="step" />单步</span>
        </M3Button>
        <M3Button act="player-reset" variant="outlined" theme={theme} onClick={onReset}>
          <span className="btn-ico-row"><LabIcon name="reset" />回到开始</span>
        </M3Button>
        <span className="player-time"><MathText text={`$t=${t.toFixed(2)} / ${duration.toFixed(2)}\\,\\mathrm{s}$`} /></span>
      </div>
      <div className="player-track">
        <AospExpressiveSlider label="时间轴" value={Math.round(t / Math.max(duration, .001) * 1000)}
          min={0} max={1000} step={1} unit="‰" size="xs" compact showStops
          accentHex={theme.primary} theme={theme} onChange={v => { onPause(); onSeek(v / 1000 * duration); }} />
        <div className="player-ticks" aria-hidden="true">
          {stages.map((s, i) => <i key={i} style={{ left: `${s / Math.max(duration, .001) * 100}%` }} />)}
        </div>
      </div>
      <div className="player-speed" aria-label="播放倍速">
        <span>倍速</span>
        {[.25, .5, 1, 2].map(v => (
          <button key={v} type="button" data-speed={v} aria-pressed={speed === v}
            onClick={() => onSpeed(v)}><MathText text={`$${v}\\times$`} /></button>
        ))}
      </div>
    </div>
  );
};

/* ───────────── 显示选项 chips ───────────── */
const DISPLAY_DEFS: { k: keyof DisplayFlags; label: string }[] = [
  { k: 'strobe', label: '频闪位置' }, { k: 'proj', label: '分运动投影' },
  { k: 'vec', label: '速度合成' }, { k: 'num', label: '数值与公式' }, { k: 'pred', label: '先预测' },
];
export const DisplayChips: React.FC<{ value: DisplayFlags; onChange: (d: DisplayFlags) => void }> = ({ value, onChange }) => (
  <div className="chips2" data-display-chips>
    <span className="chips2-lead"><LabIcon name="eye" /><span>显示</span></span>
    {DISPLAY_DEFS.map(d => (
      <button key={d.k} type="button" className="chip2" data-display={d.k} aria-pressed={value[d.k]}
        onClick={() => onChange({ ...value, [d.k]: !value[d.k] })}>{d.label}</button>
    ))}
  </div>
);

/* ───────────── 典型情景预设 ───────────── */
export const PresetSeg: React.FC<{
  presets: { id: string; label: string }[]; value: string | null; onPick: (id: string) => void;
}> = ({ presets, value, onPick }) => (
  <div className="seg2" data-preset-seg>
    <span className="seg2-lab"><LabIcon name="sparkle" /><span>典型情景</span></span>
    {presets.map(p => (
      <button key={p.id} type="button" data-preset={p.id} aria-pressed={value === p.id} onClick={() => onPick(p.id)}>{p.label}</button>
    ))}
  </div>
);

/* ───────────── 临界值：滑块下方三角 + 一键设为临界值药丸 ───────────── */
export const CriticalPills: React.FC<{ items: { v: number; label: string; tip?: string }[]; onPick: (v: number) => void }> = ({ items, onPick }) => (
  <div className="critpills" data-critpills>
    <div className="critbar"><LabIcon name="target" /><i style={{ left: '50%' }} /></div>
    {items.map(c => <button key={c.label} className="cpill" type="button" data-crit={c.v} title={c.tip || c.label}
      onClick={() => onPick(c.v)}><LabIcon name="target" /><MathText text={c.label} /></button>)}
  </div>
);

/* ───────────── 状态框：随参数实时变化的关键结论 ───────────── */
export const StatusBox: React.FC<{ html: string; keyLine?: string }> = ({ html, keyLine }) => (
  <div className="status-box" data-status>
    <div key={html} className="status-main" dangerouslySetInnerHTML={{ __html: mathHtml(html) }} />
    {keyLine && <div className="status-key" dangerouslySetInnerHTML={{ __html: mathHtml(keyLine) }} />}
  </div>
);

/* ───────────── 步骤条（带完成态） ───────────── */
/** 解题四步：默认跟随播放进度高亮，也可点击任一步 / 用「下一步」手动循序渐进。 */
export const StepsList: React.FC<{ items: string[]; current: number }> = ({ items, current }) => {
  const [manual, setManual] = useState<number | null>(null);
  const cur = Math.min(items.length - 1, Math.max(0, manual ?? current));
  return <>
    <ol className="steps-list" data-steps data-steps-manual={manual === null ? '0' : '1'}>
      {items.map((s, i) => <li key={i} role="button" tabIndex={0} data-step-item={i}
        className={i < cur ? 'done' : i === cur ? 'now' : ''}
        onClick={() => setManual(i)}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') setManual(i); }}>
        {i < cur && <span className="step-check"><LabIcon name="check" /></span>}
        <span dangerouslySetInnerHTML={{ __html: mathHtml(s) }} />
      </li>)}
    </ol>
    <div className="steps-pager">
      <button type="button" data-act="step-prev" onClick={() => setManual(Math.max(0, cur - 1))}>上一步</button>
      <span>第 {cur + 1} / {items.length} 步</span>
      <button type="button" data-act="step-next" onClick={() => setManual(Math.min(items.length - 1, cur + 1))}>下一步</button>
      {manual !== null && <button type="button" data-act="step-auto" onClick={() => setManual(null)}>跟随播放</button>}
    </div>
  </>;
};

/* ───────────── 读数表（带高亮行） ───────────── */
export const ReadTable: React.FC<{ head: string[]; rows: (string | number)[][]; highlight?: number }> = ({ head, rows, highlight }) => (
  <table className="read-table" data-read-table>
    <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => (
      <tr key={i} className={highlight === i ? 'hl' : ''}>{r.map((c, j) => <td key={j}><MathText text={String(c)} /></td>)}</tr>
    ))}</tbody>
  </table>
);

/* ───────────── 折叠侧栏卡 ───────────── */
export const FoldCard: React.FC<{ title: string; children: ReactNode; open?: boolean }> = ({ title, children, open = false }) => {
  const [o, setO] = useState(open);
  return (
    <details className="fold-card" open={o} onToggle={e => setO((e.target as HTMLDetailsElement).open)}>
      <summary><LabIcon name="chevron" className="fold-chevron" />{title}</summary>
      <div className="fold-body">{children}</div>
    </details>
  );
};
