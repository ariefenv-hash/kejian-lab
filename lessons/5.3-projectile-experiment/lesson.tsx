import { useState } from 'react';
import { LessonFrame } from '../../src/components/LessonFrame';
import { DrillPanel } from '../../src/components/DrillPanel';
import { useProjectileExperiment } from '../../src/components/ProjectileExperiment';
import type { LessonProps } from '../../src/lessonTypes';
import { content } from './content';

/** 课时层：框架 + 自编内容 + 平抛实验演示层；框架层不动。 */
const Lesson: React.FC<LessonProps> = ({ theme }) => {
  const [stage, setStage] = useState(0);
  const [figure, setFigure] = useState('');
  const E = useProjectileExperiment(theme);
  return (
    <LessonFrame
      content={content} theme={theme} stage={stage} onStage={setStage}
      demo={E.demo} dock={E.player} controls={E.controls}
      quizPanel={<DrillPanel items={content.quiz} theme={theme} heading="分层练习" onFigure={setFigure} />}
      topExtras={E.mode}
    />
  );
};

export default Lesson;
