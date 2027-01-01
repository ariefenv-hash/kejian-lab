import { Fragment, useEffect, useState } from 'react';
import { LabIcon } from './LabIcons';
import { MathText } from './MathText';

/**
 * 课堂小结 · 仿真黑板（扁平主题版）
 *
 * 表现形式与其余环节不同：整块「黑板」占满左右，点击黑板空白区域让知识点
 * 总结逐条出现；知识点用**小框从左到右排列**（分组标题占整行），不再自上而下平铺。
 * 不使用木框、纹理、阴影等拟物效果，明暗仅由 M3 变量派生。
 * 环节切换时组件卸载，布局由 LessonFrame 的 data-stage 自动回到半屏分布。
 */
export const BlackboardSummary: React.FC<{
  sum: string[]; warn: string[]; label: string;
}> = ({ sum, warn, label }) => {
  /** 两类条目依次呈现：知识点总结在前，易错警示在后。 */
  const items = [
    ...sum.map((text, i) => ({ key: `s${i}`, group: '知识点总结', text })),
    ...warn.map((text, i) => ({ key: `w${i}`, group: '易错警示', text })),
  ];
  const total = items.length;
  const [shown, setShown] = useState(1);
  const n = Math.min(shown, total);
  const done = n >= total;

  const advance = () => setShown(s => Math.min(total, s + 1));
  const replay = () => setShown(1);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === ' ' || e.key.toLowerCase() === 'n') { e.preventDefault(); advance(); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [total]);

  return (
    <div className="bb-board" data-bb data-bb-shown={n} data-bb-total={total}
      data-bb-done={done ? '1' : '0'} aria-label="课堂小结黑板，点击空白处逐条呈现">
      <div className="bb-head" data-bb-head>
        <span className="bb-title"><LabIcon name="sparkle" />{label} · 板书</span>
        <span className="bb-count">{n} / {total} 条</span>
      </div>
      <div className="bb-progress" aria-hidden="true"><i style={{ width: `${n / total * 100}%` }} /></div>

      {/* 点击整块黑板（含空白区域）：一次出现一条；条目本身不吞点击 */}
      <div className="bb-surface" data-bb-surface onClick={advance} role="button" tabIndex={0}
        onKeyDown={e => { if (e.key === 'Enter') advance(); }} aria-label="点击空白处呈现下一条">
        {items.slice(0, n).map((it, i) => (
          <Fragment key={it.key}>
            {/* 分组标题是整行，不放进小框里，避免框内标题挤压文字 */}
            {(i === 0 || items[i - 1].group !== it.group) && <div className="bb-group">{it.group}</div>}
            <div className={`bb-item${i === n - 1 ? ' fresh' : ''}${it.group === '易错警示' ? ' warn' : ''}`}
              data-bb-item={i} data-bb-group={it.group}>
              <span className="bb-no">{String(i + 1).padStart(2, '0')}</span>
              <span className="bb-text"><MathText text={it.text} /></span>
            </div>
          </Fragment>
        ))}
        <div className="bb-blank" data-bb-blank>
          {done
            ? <span className="bb-done-note"><LabIcon name="check" />小结完成 · 切到下一环节恢复半屏分布</span>
            : <span className="bb-tap"><LabIcon name="pointer" />点击黑板空白处 · 呈现第 {n + 1} 条（空格 / N 键）</span>}
        </div>
      </div>

      <div className="bb-foot" data-bb-foot>
        <span>知识点总结 {sum.length} 条 · 易错警示 {warn.length} 条</span>
        <button type="button" data-act="bb-all" onClick={e => { e.stopPropagation(); setShown(total); }}>全部展开</button>
        <button type="button" data-act="bb-replay" onClick={e => { e.stopPropagation(); replay(); }}>重新播放</button>
      </div>
    </div>
  );
};
