import { useAppearance, useTheme } from '../App';
import { VARIANTS } from '../theme';
import { LabSwitch, M3Button } from './Controls';

export const AppearancePage: React.FC = () => {
  const { a, set } = useAppearance();
  const theme = useTheme();
  return (
    <main className="sub-page">
      <h1>外观与取色</h1>
      <p className="sub-lead">主题由实验田的 HCT 取色引擎现场生成，不写死任何一套色板；切换方案时整站（含演示画布与 3D 装置）一起变。</p>

      <section className="setting-block" data-setting="theme">
        <h2>深浅与单色</h2>
        <label className="switch-row"><LabSwitch checked={a.isDark} onChange={v => set({ isDark: v })} label="深色主题" theme={theme} /><span>深色主题</span></label>
        <label className="switch-row"><LabSwitch checked={a.isMonochrome} onChange={v => set({ isMonochrome: v })} label="单色方案" theme={theme} /><span>单色方案</span></label>
      </section>

      <section className="setting-block" data-setting="variants">
        <h2>色彩方案（10 套）</h2>
        <p className="sub-lead">前 4 套为基线，后 6 套为拓展变体；名字指的是配色规则，不是某个固定颜色。</p>
        <div className="variant-grid">
          {VARIANTS.map(v => (
            <button key={v.id} className={`variant${a.variant === v.id ? ' on' : ''}`}
              data-variant={v.id} data-group={v.group} onClick={() => set({ variant: v.id })}>
              <span className="variant-dot" style={{ background: theme.primary }} />{v.label}
              <small>{v.group === 'baseline' ? '基线' : '拓展'}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="setting-block" data-setting="seed">
        <h2>种子色</h2>
        <div className="seed-grid">
          {['#00696E', '#6750A4', '#B3261E', '#3E6837', '#8B5000', '#00639B'].map(hex => (
            <button key={hex} className={`seed${a.seed === hex ? ' on' : ''}`} data-seed={hex}
              style={{ background: hex }} aria-label={`种子色 ${hex}`} onClick={() => set({ seed: hex })} />
          ))}
        </div>
      </section>

      <M3Button act="to-home" variant="filled" theme={theme} onClick={() => { location.hash = '#/'; }}>返回课件库</M3Button>
    </main>
  );
};
