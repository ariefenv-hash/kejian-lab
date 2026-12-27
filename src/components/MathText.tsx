import { mathHtml } from '../blackboard/mathText';

/**
 * 全站文本出口：凡可能出现公式的展示文本都经此组件，$...$ 由 KaTeX 排版。
 * 不带公式时只是普通转义文本，不改变原渲染语义。
 */
export const MathText: React.FC<{ text: string; as?: 'span' | 'p' | 'li'; className?: string }> = ({
  text, as = 'span', className,
}) => {
  const html = mathHtml(text);
  const Tag = as;
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
};
