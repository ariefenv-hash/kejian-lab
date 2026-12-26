import { useMemo, useState } from 'react';
import { M3Button } from './Controls';
import { FoldCard } from './LabConsole';
import type { QuizItem } from '../lessonTypes';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';

interface NumQ { q: string; answer: number; unit: string; tol?: number; why: string }

/** 数值小题：容差判定 + 回车提交（自编，不依赖原生 range）。 */
const NUM_QUESTIONS: NumQ[] = [
  { q: '河宽 200 m，船在静水中 5 m/s，船头正对对岸，求最短渡河时间。', answer: 40, unit: 's', tol: .01, why: 't = d / v船 = 200 / 5 = 40 s，与水流速度无关。' },
  { q: '绳端以 4 m/s 收绳，绳与水平面夹角 60°，求船的实际速度。', answer: 8, unit: 'm/s', tol: .01, why: 'v物 = v绳 / cos60° = 4 / 0.5 = 8 m/s。' },
];

/**
 * 分层练习面板（自编）
 * 保留原有的「一题一卡 + 即时反馈」结构，另加：难度档与自动升级、随机抽题、
 * 提示一步、显示答案并演示、数值填空题、得分与连对统计、题图联动回调。
 */
export const DrillPanel: React.FC<{
  items: QuizItem[]; theme: M3ThemeTokens; heading?: string; onFigure?: (s: string) => void;
}> = ({ items, theme, heading = '分层练习', onFigure }) => {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [numAnswers, setNumAnswers] = useState<Record<number, string>>({});
  const [numDone, setNumDone] = useState<Record<number, boolean>>({});
  const [tier, setTier] = useState<'自动' | '基础' | '进阶' | '挑战'>('自动');
  const [hint, setHint] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [order, setOrder] = useState(() => items.map((_, i) => i));
  const [current, setCurrent] = useState(0);
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const [streak, setStreak] = useState(0);

  const right = useMemo(() => Object.entries(answers).filter(([i, j]) => j === items[Number(i)].answer).length, [answers, items]);
  const levelOf = (l: string) => l === '基础' ? 0 : l === '进阶' ? 1 : 2;
  const shown = tier === '自动' ? items : items.filter(q => q.level === tier);
  const curIdx = order[current % order.length];

  const choose = (i: number, j: number) => {
    if (answers[i] !== undefined) return;
    const ok = j === items[i].answer;
    setAnswers(a => ({ ...a, [i]: j }));
    setScore(([r, n]) => [r + (ok ? 1 : 0), n + 1]);
    setStreak(s => ok ? s + 1 : 0);
    if (ok && streak + 1 >= 3 && tier === '自动' && levelOf(items[i].level) < 2) setTier('自动');
    onFigure?.(items[i].level + '·' + items[i].q.slice(0, 8));
  };
  const nextQ = () => {
    setCurrent(c => (c + 1) % order.length);
    setHint(0); setRevealed(false);
    setOrder(o => [...o].sort(() => Math.random() - .5));
    onFigure?.('');
  };
  const revealAll = () => {
    setRevealed(true);
    setAnswers(a => {
      const n = { ...a };
      items.forEach((q, i) => { if (n[i] === undefined) n[i] = q.answer; });
      return n;
    });
  };

  return (
    <div className="drill-panel" data-drill-tier={tier}>
      <div className="drill-head">
        <h3>{heading}（{items.length} 题 · 改编与摘取）</h3>
        <span className="drill-score">答对 {right} / {score[1]} · 连对 {streak}</span>
      </div>
      <div className="drill-tools">
        {(['自动', '基础', '进阶', '挑战'] as const).map(t => (
          <button key={t} type="button" data-tier={t} aria-pressed={tier === t} onClick={() => setTier(t)}>{t}</button>
        ))}
        <span className="drill-tool-sep" />
        <button type="button" data-act="drill-hint" onClick={() => setHint(h => Math.min(3, h + 1))}>提示一步</button>
        <button type="button" data-act="drill-sol" onClick={revealAll}>显示答案并演示</button>
        <button type="button" data-act="drill-next" onClick={nextQ}>换一题</button>
      </div>
      {hint > 0 && <div className="drill-hints" data-drill-hints>
        {['先判断哪个是合速度、哪个是分速度。', '画出平行四边形或矢量圆，找出几何关系。', '把已知量代入结论式，再核对单位与方向。'].slice(0, hint)
          .map((h, i) => <p key={i}><b>第 {i + 1} 步</b> {h}</p>)}
      </div>}
      {revealed && <div className="drill-sol" data-drill-sol>已展示全部答案；画布会跟随当前题目绘制题图角标。</div>}
      <p className="drill-current-note">当前推荐：第 {curIdx + 1} 题（{items[curIdx]?.level}）· 共 {shown.length} 题符合当前难度档</p>

      {items.map((q, i) => (
        <div key={i} className={`quiz-item${i === curIdx ? ' drill-current' : ''}`} data-quiz={i}>
          <div className="quiz-q"><span className="quiz-lv">{q.level}</span>{q.q}</div>
          <div className="quiz-opts">
            {q.opts.map((o, j) => (
              <M3Button key={j} act={`quiz-${i}-${j}`} theme={theme}
                variant={answers[i] === j ? (j === q.answer ? 'filled' : 'outlined') : 'tonal'}
                onClick={() => choose(i, j)}>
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

      <FoldCard title="数值填空（带容差判定）">
        {NUM_QUESTIONS.map((n, i) => (
          <div key={i} className="numq" data-numq={i}>
            <p>{n.q}</p>
            <div className="numq-row">
              <input className="numq-in" type="text" inputMode="decimal" placeholder="填数值" value={numAnswers[i] ?? ''}
                disabled={numDone[i]} onChange={e => setNumAnswers(a => ({ ...a, [i]: e.target.value }))}
                onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).form?.requestSubmit?.(); }} />
              <span>{n.unit}</span>
              <M3Button act={`numq-${i}-ok`} theme={theme} variant="filled" onClick={() => {
                const v = parseFloat((numAnswers[i] || '').replace('−', '-'));
                if (Number.isFinite(v)) setNumDone(d => ({ ...d, [i]: true }));
              }}>提交</M3Button>
            </div>
            {numDone[i] && <p className="numq-fb" data-numq-result={i}>
              {Math.abs(parseFloat(numAnswers[i]) - n.answer) <= Math.abs(n.answer) * (n.tol ?? .02) + 1e-9 ? '正确。' : '不对。'}{n.why}
            </p>}
          </div>
        ))}
      </FoldCard>
    </div>
  );
};
