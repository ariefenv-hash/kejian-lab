/** 课时层契约：框架层只认这个接口，新增课时不用改框架。 */
export interface QuizItem {
  q: string; opts: string[]; answer: number; why: string; level: '基础' | '进阶' | '挑战';
}

export interface LessonContent {
  title: string; sub: string;
  goals: string[]; prior: string[];
  intro: { text: string; predict: string; opts: string[]; answer: number; reveal: string };
  teach: { h: string; t: string; n?: string }[];
  explore: { vars: { key: string; label: string; min: number; max: number; step: number; unit: string }[]; note: string };
  examples: { stem: string; steps: string[]; ans: string }[];
  sum: string[]; warn: string[];
  quiz: QuizItem[];
}

export interface LessonProps { theme: import('./drop-in/aosp/dynamicColor').M3ThemeTokens }
