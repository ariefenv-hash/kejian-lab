import { AospExpressiveSlider } from '../drop-in/components/AospExpressiveSlider';
import { AospExpressiveSwitch } from '../drop-in/components/AospExpressiveSwitch';
import { AospRippleSurface } from '../drop-in/components/AospRippleSurface';
import { hexToRgb01, type M3ThemeTokens } from '../drop-in/aosp/dynamicColor';

/** 本站只通过这一层消费实验田组件，避免各课时各写一套参数。 */

export const LabSwitch: React.FC<{
  checked: boolean; onChange: (v: boolean) => void; label: string; theme: M3ThemeTokens; disabled?: boolean;
}> = ({ checked, onChange, label, theme, disabled }) => {
  const [r, g, b] = hexToRgb01(theme.primary);
  return (
    <AospExpressiveSwitch
      checked={checked} onChange={onChange} ariaLabel={label} disabled={disabled}
      mode="framework" waveColor={{ r, g, b, a: 0.24 }}
      sparkleColor={{ r: 1, g: 1, b: 1, a: 0.55 }} sparkleStrength={0.3}
      distortionStrength={1} systemUiShape="circle" speedMultiplier={1}
      densityScale={2.1} accentHex={theme.primary}
    />
  );
};

export const LabSlider: React.FC<{
  label: string; value: number; min: number; max: number; step?: number;
  unit?: string; theme: M3ThemeTokens; onChange: (v: number) => void;
}> = ({ label, value, min, max, step = 1, unit = '', theme, onChange }) => (
  <AospExpressiveSlider
    label={label} value={value} min={min} max={max} step={step} unit={unit}
    size="xs" compact showStops accentHex={theme.primary} theme={theme} onChange={onChange}
  />
);

export const M3Button: React.FC<{
  act: string; variant?: 'filled' | 'tonal' | 'outlined' | 'text';
  onClick?: () => void; children: React.ReactNode; theme: M3ThemeTokens; disabled?: boolean;
}> = ({ act, variant = 'tonal', onClick, children, theme, disabled }) => {
  const [r, g, b] = hexToRgb01(theme.primary);
  return (
    <AospRippleSurface
      className={`m3-btn m3-btn-${variant}`}
      data-act={act}
      role="button" tabIndex={disabled ? -1 : 0}
      ariaLabel={typeof children === 'string' ? children : act}
      aria-disabled={disabled || undefined}
      mode="framework" color={{ r, g, b, a: 0.16 }}
      hasMask maskRadius={999} speedMultiplier={1} densityScale={2.1}
      onClick={disabled ? undefined : onClick}
    >
      {/* data-act 钩子放在内层：AospRippleSurface 不透传自定义属性，
          点击冒泡到宿主 div 仍由上面的 onClick 处理，涟漪不受影响。 */}
      <span data-act={act}>{children}</span>
    </AospRippleSurface>
  );
};
