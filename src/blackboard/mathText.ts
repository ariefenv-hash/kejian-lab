/**
 * LaTeX 排版（贯彻）
 *
 * 全站公式统一以 LaTeX 书写、由 KaTeX 官方实现渲染，不再使用此前自编的
 * @f / @s / @r / 上下标微型标记。行内公式用 $...$ 定界，\frac \sqrt \text{}
 * 等直接用标准语法；中文下标一律写 \text{船} 这类形式。
 *
 * KaTeX 的 20 个 woff2 字体由 scripts/gen-katex.mjs 内联成 data: URI，
 * 因此单文件版 / file:// / 线上首页都不发起字体请求（零外链）。
 */
import katex from 'katex';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 单段 LaTeX → KaTeX HTML（严格模式关掉，让 \text{中文} 正常输出）。 */
export function latexHtml(tex: string): string {
  try {
    return `<span class="latex-inline">${katex.renderToString(tex, {
      throwOnError: false, strict: 'ignore', output: 'html', trust: false,
    })}</span>`;
  } catch {
    return `<span class="latex-inline latex-error">${esc(tex)}</span>`;
  }
}

/** 把含 $...$ 的混合文本转成 HTML：$ 内走 LaTeX，其余按纯文本转义。 */
export function mathHtml(input: string): string {
  let out = '', i = 0;
  while (i < input.length) {
    const a = input.indexOf('$', i);
    if (a < 0) { out += esc(input.slice(i)); break; }
    out += esc(input.slice(i, a));
    const b = input.indexOf('$', a + 1);
    if (b < 0) { out += esc(input.slice(a)); break; }
    out += latexHtml(input.slice(a + 1, b));
    i = b + 1;
  }
  return out;
}

/** 纯文本（aria-label / 断言文本）：去掉 LaTeX 命令，保留可读内容。 */
export function mathPlain(input: string): string {
  return input
    .replace(/\$([^$]*)\$/g, (_, tex: string) => tex
      .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2')
      .replace(/\\sqrt\{([^{}]*)\}/g, '√$1')
      .replace(/\\text\{([^{}]*)\}/g, '$1')
      .replace(/\\mathrm\{([^{}]*)\}/g, '$1')
      .replace(/\\[a-zA-Z]+/g, '')
      .replace(/[{} _^]/g, ''))
    .replace(/\$/g, '');
}
