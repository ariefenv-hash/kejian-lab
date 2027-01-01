import { useEffect, useMemo, useState } from 'react';
import { M3Button } from './Controls';
import { FoldCard } from './LabConsole';
import { MathText } from './MathText';
import type { QuizItem } from '../lessonTypes';
import type { M3ThemeTokens } from '../drop-in/aosp/dynamicColor';

export interface NumQ { q: string; answer: number; unit: string; tol?: number; why: string }

/** 数值小题：容差判定 + 回车提交（自编，不依赖原生 range）。 */
const DEFAULT_NUM_QUESTIONS: NumQ[] = [
  { q: '河宽 200 m，船在静水中 5 m/s，船头正对对岸，求最短渡河时间。', answer: 40, unit: 's', tol: .01, why: '$t_{\\min}=d/v_{\\text{船}}=200/5=40\\,\\mathrm{s}$，与水流速度无关。' },
  { q: '绳端以 4 m/s 收绳，绳与水平面夹角 60°，求船的实际速度。', answer: 8, unit: 'm/s', tol: .01, why: '$v_{\\text{物}}=v_{\\text{绳}}/\\cos 60^{\\circ}=4/0.5=8\\,\\mathrm{m/s}$。' },
];

const DEFAULT_HINT_STEPS = [
  '先判断哪个是合速度、哪个是分速度。',
  '画出平行四边形或矢量圆，找出几何关系。',
  '把已知量代入结论式，再核对单位与方向。',
];

/**
 * 分层练习面板（自编 · 逐题递进版）
 */
export const DrillPanel: React.FC<{
  items: QuizItem[];
  theme: M3ThemeTokens;
  heading?: string;
  onFigure?: (s: string) => void;
  numQuestions?: NumQ[];
  hintSteps?: string[];
}> = ({
  items,
  theme,
  heading = '分层练习',
  onFigure,
  numQuestions = DEFAULT_NUM_QUESTIONS,
  hintSteps = DEFAULT_HINT_STEPS,
}) => {
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [numAnswers, setNumAnswers] = useState<Record<number, string>>({});
  const [numDone, setNumDone] = useState<Record<number, boolean>>({});
  const [tier, setTier] = useState<'自动' | '基础' | '进阶' | '挑战'>('自动');
  const [hint, setHint] = useState(0);
  const [showSol, setShowSol] = useState(false);
  const [current, setCurrent] = useState(0);
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const [streak, setStreak] = useState(0);
  const [justRight, setJustRight] = useState(false);

  const levelOf = (l: string) => l === '基础' ? 0 : l === '进阶' ? 1 : 2;
  /** 难度档过滤后仍按原顺序（由易到难）排列，保证循序递进，不打乱。 */
  const queue = useMemo(() => (tier === '自动'
    ? items.map((_, i) => i)
    : items.map((_, i) => i).filter(i => items[i].level === tier)), [items, tier]);
  const safeQueue = queue.length ? queue : [0];
  const pos = Math.min(current, safeQueue.length - 1);
  const i = safeQueue[pos];
  const q = items[i];
  const answered = answers[i] !== undefined;
  const right = useMemo(() => Object.entries(answers).filter(([k, j]) => j === items[Number(k)].answer).length, [answers, items]);
  const doneCount = safeQueue.filter(k => answers[k] !== undefined).length;
  const progress = queue.length ? Math.round(doneCount / queue.length * 100) : 0;

  const goto = (n: number) => {
    const p = (n + safeQueue.length) % safeQueue.length;
    setCurrent(p); setHint(0); setShowSol(false); setJustRight(false);
    onFigure?.('');
  };
  const choose = (j: number) => {
    if (answered) return;
    const ok = j === q.answer;
    setAnswers(a => ({ ...a, [i]: j }));
    setScore(([r, n]) => [r + (ok ? 1 : 0), n + 1]);
    setStreak(s => ok ? s + 1 : 0);
    setJustRight(ok);
    onFigure?.(q.level + '·' + q.q.slice(0, 8));
  };
  const nextQ = () => goto(pos + 1);
  const revealAll = () => { setShowSol(true); setHint(3); };

  // 键盘 ← → 切题（输入框内不拦截），提升可操作性
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') goto(pos + 1);
      if (e.key === 'ArrowLeft') goto(pos - 1);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [pos, safeQueue.length]);

  return (
    <div className="drill-panel" data-drill-tier={tier} data-drill-step={answered ? 'feedback' : 'read'} data-drill-current={i}>
      <div className="drill-head">
        <h3>{heading}（{items.length} 题 · 改编与摘取）</h3>
        <span className="drill-score">答对 {right} / {score[1]} · 连对 {streak}</span>
      </div>

      {/* 进度：已答 / 本档总数 */}
      <div className="drill-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="本档答题进度">
        <i style={{ width: `${progress}%` }} />
        <span>{doneCount} / {queue.length} 题已作答</span>
      </div>

      {/* 题号导航：逐个切换，状态一眼可见 */}
      <div className="quiz-nav" role="tablist" aria-label="题目切换" data-quiz-nav>
        {safeQueue.map((k, n) => (
          <button key={k} type="button" role="tab" data-quiz-nav-item={k}
            aria-selected={n === pos}
            className={`quiz-nav-dot${n === pos ? ' now' : ''}${answers[k] === items[k].answer ? ' ok' : answers[k] !== undefined ? ' bad' : ''}`}
            title={`第 ${k + 1} 题（${items[k].level}）`} onClick={() => goto(n)}>
            {k + 1}
          </button>
        ))}
      </div>

      <div className="drill-tools">
        {(['自动', '基础', '进阶', '挑战'] as const).map(t => (
          <button key={t} type="button" data-tier={t} aria-pressed={tier === t}
            onClick={() => { setTier(t); setCurrent(0); setHint(0); setShowSol(false); }}>{t}</button>
        ))}
        <span className="drill-tool-sep" />
        <button type="button" data-act="drill-hint" onClick={() => setHint(h => Math.min(3, h + 1))}>提示一步</button>
        <button type="button" data-act="drill-sol" onClick={revealAll}>看解析</button>
        <button type="button" data-act="drill-next" onClick={nextQ}>换一题</button>
      </div>

      {/* 三段式：① 读题 ② 作答 ③ 反馈/解析 */}
      <div className={`quiz-item drill-card${answered ? ' done' : ''}`} data-quiz={i}>
        <div className="quiz-step">第 {pos + 1} / {queue.length} 层 · {answered ? '③ 反馈与解析' : '① 读题并作答'}</div>
        <div className="quiz-q"><span className="quiz-lv">{q.level}</span><MathText text={q.q} /></div>
        {hint > 0 && <div className="drill-hints" data-drill-hints>
          {hintSteps.slice(0, hint).map((h, n) => <p key={n}><b>第 {n + 1} 步</b> {h}</p>)}
        </div>}
        <div className="quiz-opts">
          {q.opts.map((o, j) => (
            <M3Button key={j} act={`quiz-${i}-${j}`} theme={theme}
              variant={answers[i] === j ? (j === q.answer ? 'filled' : 'outlined') : 'tonal'}
              onClick={() => choose(j)}>
              {String.fromCharCode(65 + j)}. <MathText text={o} />
            </M3Button>
          ))}
        </div>
        {(answered || showSol) && (
          <p className={`quiz-why${answers[i] === q.answer ? ' right' : ' wrong'}`} data-quiz-result={i}>
            {!answered ? '解析 · ' : answers[i] === q.answer ? '答对了 · ' : '再想想 · '}<MathText text={q.why} />
          </p>
        )}
        {justRight && <p className="quiz-next-hint">答对了，点「继续 · 播放下一题」，或按 → 键。</p>}
      </div>
      <div className="drill-pager">
        <M3Button act="drill-prev" variant="tonal" theme={theme} onClick={() => goto(pos - 1)}>上一题</M3Button>
        <span className="drill-next-wrap" data-reveal-next="1">
          <M3Button act="drill-go-next" variant="filled" theme={theme} onClick={nextQ}>继续 · 播放下一题</M3Button>
        </span>
      </div>
      <FoldCard title="数值填空（带容差判定 · 附加关）">
        {numQuestions.map((n, k) => (
          <div key={k} className="numq" data-numq={k}>
            <p><MathText text={n.q} /></p>
            <div className="numq-row">
              <input className="numq-in" type="text" inputMode="decimal" placeholder="填数值" value={numAnswers[k] ?? ''}
                disabled={numDone[k]} onChange={e => setNumAnswers(a => ({ ...a, [k]: e.target.value }))}
                onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).form?.requestSubmit?.(); }} />
              <span><MathText text={`$\\mathrm{${n.unit}}$`} /></span>
              <M3Button act={`numq-${k}-ok`} theme={theme} variant="filled" onClick={() => {
                const v = parseFloat((numAnswers[k] || '').replace('−', '-'));
                if (Number.isFinite(v)) setNumDone(d => ({ ...d, [k]: true }));
              }}>提交</M3Button>
            </div>
            {numDone[k] && <p className="numq-fb" data-numq-result={k}>
              {Math.abs(parseFloat(numAnswers[k]) - n.answer) <= Math.abs(n.answer) * (n.tol ?? .02) + 1e-9 ? '正确。' : '不对。'}<MathText text={n.why} />
            </p>}
          </div>
        ))}
      </FoldCard>
    </div>
  );
};
