#!/usr/bin/env node
/**
 * LaTeX 贯彻验证
 *
 * 静态层：KaTeX 依赖、内联字体 CSS（零外部 url / 20 个 woff2）、
 *         全库无自编 @f/@r/@s/@k/@o 残留、内容层 $ 成对；
 * 片段层：把内容层与展示文案里的 $...$ 抽出来，逐段交给 KaTeX 真解析
 *         （模板插值 ${...} 先换成 0，避免把插值语法误当定界）。
 * 浏览器端另行在 smoke.cjs 里检查 .katex-error 为 0。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import katex from 'katex';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEXT_FILES = [
  'lessons/5.2-motion-composition/content.ts', 'lessons/5.2-topic-river-linkage/content.ts',
  'lessons/5.2-motion-composition/lesson.tsx', 'lessons/5.2-topic-river-linkage/lesson.tsx',
  'lessons/5.3-projectile-experiment/content.ts', 'lessons/5.3-projectile-experiment/lesson.tsx',
  'src/components/ProjectileExperiment.tsx', 'src/components/ProjectileLab2D.tsx',
  'src/components/ProjectileLab3D.tsx', 'src/experiment/projectile.ts', 'src/experiment/projectileSpec.ts',
  'src/components/DrillPanel.tsx', 'src/components/LabCanvas.tsx',
  'src/components/LabConsole.tsx', 'lessons/5.2-motion-composition/lesson.tsx',
  'lessons/5.2-topic-river-linkage/lesson.tsx',
];
const SOURCE_DIRS = ['lessons', 'src', 'scripts'];
const errs = [];
let snippets = 0;

// 全库：自编微型标记必须清零
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx|mjs|cjs|css)$/.test(e.name)) {
      if (/@[fsokr]\{/.test(fs.readFileSync(p, 'utf8'))) errs.push(`${path.relative(ROOT, p)}: 残留自编公式标记`);
    }
  }
}
for (const d of SOURCE_DIRS) walk(path.join(ROOT, d));

const css = fs.readFileSync(path.join(ROOT, 'src/blackboard/katex-inline.css'), 'utf8');
if (/url\((?!data:)/.test(css)) errs.push('katex-inline.css 存在非 data: 的 url()');
if ((css.match(/url\(data:font\/woff2;base64/g) || []).length !== 20) errs.push('内联字体不是 20 个 woff2');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
if (!pkg.dependencies?.katex) errs.push('package.json 未声明 katex');
const mt = fs.readFileSync(path.join(ROOT, 'src/blackboard/mathText.ts'), 'utf8');
if (!/katex\.renderToString/.test(mt)) errs.push('mathText 未走 KaTeX');
// canvas 侧：所有文字出口统一过 LaTeX 降级，且调用点不残留裸记号
const draw = fs.readFileSync(path.join(ROOT, 'src/blackboard/draw.ts'), 'utf8');
const cv = fs.readFileSync(path.join(ROOT, 'src/components/LabCanvas.tsx'), 'utf8');
const canvasExits = ['str = latexText(str)', "this.items.push({ str: latexText(str)", 'label: latexText(label)'];
if (!canvasExits.every(x => draw.includes(x))) errs.push('canvas 文字出口未全部过 latexText');
if (/tag\('vₓ|tag\('vᵧ|tag\('v 合|halo\(g, `合速度 \$\{/.test(cv)) errs.push('LabCanvas 仍有裸数学记号');
if (!/\\text\{/.test(cv) || !/\\mathrm\{/.test(cv)) errs.push('LabCanvas 未以 LaTeX 书写标注');

for (const f of TEXT_FILES) {
  const rel = path.relative(ROOT, path.join(ROOT, f));
  const raw = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (f.endsWith('content.ts') && (raw.match(/\$/g) || []).length % 2) errs.push(`${rel}: $ 定界不配对`);
  // TS 字面量里 LaTeX 反斜杠写成 \\，还原成运行时字符串再校验
  if (/(?<!\\)\\(?:text|frac|sqrt|cos|sin|tan|min|perp|circ|times|approx|mathrm|Rightarrow|to|prime)\b/.test(raw))
    errs.push(`${rel}: 存在未转义的单反斜杠 LaTeX 命令（运行时会变成控制字符）`);
  const runtime = raw.replace(/\\\\/g, '\\');
  const clean = runtime.replace(/\$\{[^}]*\}/g, '0'); // 模板插值换成可解析的数值
  for (const m of clean.matchAll(/\$([^$\n]{1,240})\$/g)) {
    const tex = m[1];
    if (!/[\\_^]/.test(tex)) continue;
    snippets++;
    try {
      const out = katex.renderToString(tex, { throwOnError: true, strict: 'ignore', output: 'html', trust: false });
      if (/katex-error/.test(out)) errs.push(`${rel}: KaTeX 报错 ${tex.slice(0, 60)}`);
    } catch (err) {
      errs.push(`${rel}: ${String(err.message).slice(0, 120)} :: ${tex.slice(0, 70)}`);
    }
  }
}

// 降级单测：canvas 侧不能漏出命令碎片 / 丢下标 / 少单位空格
const { latexText } = await import('../src/blackboard/latexText.ts');
const CASES = [
  ['$\\text{合速度 } v_{\\text{合}}=1.00\\,\\mathrm{m/s}\\quad\\theta=53^\\circ$', '合速度', 'm/s', '53°'],
  ['$v_{\\text{船}}\\perp v_{\\text{合}}$', 'v船', '⊥', 'v合'],
  ['$v_A\\cos\\theta=v_B\\sin\\theta$', 'v_A', 'cosθ', 'v_B'],
  ['$t_{\\min}=40.0\\,\\mathrm{s}$', 'ₘᵢₙ', 's', ''],
];
const BAD = /\\text|\\mathrm|\\frac|\\cos|circ|perp|\{\}/;
for (const [tex, ...want] of CASES) {
  const got = latexText(tex);
  if (BAD.test(got)) errs.push(`latexText 漏出命令碎片: ${got}`);
  for (const w of want) if (w && !got.includes(w)) errs.push(`latexText 丢失内容 ${w}: ${got}`);
}

console.log(`LaTeX 片段 ${snippets} 段 / 文案文件 ${TEXT_FILES.length} 份 / canvas 降级单测 ${CASES.length} 例 / 内联字体 20 个`);
if (errs.length) { for (const e of errs.slice(0, 30)) console.log('  ✗ ' + e); console.log(`失败 ${errs.length} 项`); process.exit(1); }
console.log('  ✓ 全部片段 KaTeX 可渲染，零外链字体，无自编标记残留');
