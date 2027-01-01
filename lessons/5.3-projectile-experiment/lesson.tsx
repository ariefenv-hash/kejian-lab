import { useState } from 'react';
import { LessonFrame } from '../../src/components/LessonFrame';
import { DrillPanel, type NumQ } from '../../src/components/DrillPanel';
import { useProjectileExperiment } from '../../src/components/ProjectileExperiment';
import type { LessonProps } from '../../src/lessonTypes';
import { content } from './content';

const PROJECTILE_NUM_QUESTIONS: NumQ[] = [
  {
    q: '在频闪照片中，方格边长 $L = 2.5\\,\\mathrm{cm}$，若已知当地 $g = 10\\,\\mathrm{m/s^2}$，连续三点在竖直方向分别跨过 $1$ 格和 $2$ 格，求频闪周期 $T$。',
    answer: 0.05,
    unit: 's',
    tol: 0.02,
    why: '由 $\\Delta y = L = gT^2$ 得 $T = \\sqrt{0.025 / 10} = 0.05\\,\\mathrm{s}$。',
  },
  {
    q: '接上题，若相邻曝光点在水平方向均相距 $3$ 格，求钢球平抛的初速度 $v_0$。',
    answer: 1.5,
    unit: 'm/s',
    tol: 0.02,
    why: '$v_0 = \\dfrac{3L}{T} = \\dfrac{3 \\times 0.025}{0.05} = 1.5\\,\\mathrm{m/s}$。',
  },
];

const PROJECTILE_HINTS = [
  '先检查实验条件：末端是否水平、背板是否竖直、释放点是否同一位置、原点是否取球心投影。',
  '利用频闪或等时点判据：水平方向看 $\\Delta x$ 是否相等，竖直方向看 $\\Delta y = gT^2$ 是否恒定。',
  '若第一点不是抛出点，不能用 $1:3:5$，应改用逐差法 $\\Delta y = gT^2$ 与中间时刻平均速度法。',
];

/** 课时层：框架 + 自编内容 + 升级版平抛实验演示层 */
const Lesson: React.FC<LessonProps> = ({ theme }) => {
  const [stage, setStage] = useState(0);
  const [, setFigure] = useState('');
  const E = useProjectileExperiment(theme);

  return (
    <LessonFrame
      content={content}
      theme={theme}
      stage={stage}
      onStage={setStage}
      demo={E.demo}
      dock={E.player}
      controls={E.controls}
      quizPanel={
        <DrillPanel
          items={content.quiz}
          theme={theme}
          heading="分层练习"
          onFigure={setFigure}
          numQuestions={PROJECTILE_NUM_QUESTIONS}
          hintSteps={PROJECTILE_HINTS}
        />
      }
      topExtras={E.mode}
    />
  );
};

export default Lesson;
