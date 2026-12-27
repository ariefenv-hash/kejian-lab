#!/usr/bin/env node
/**
 * 把 KaTeX 官方 CSS 与 20 个 woff2 字体压成一份「零外链」内联 CSS。
 *
 * 背景：课件库有单文件版 standalone.html 与「线上首页零外部请求」硬约束，
 * 而 katex.min.css 默认以 url(fonts/*.woff2) 发起字体请求。这里把每个
 * woff2 以 data:font/woff2;base64 内联，并删掉 woff / ttf 回退（现代浏览器
 * 只需 woff2），产物随源码提交，CI 用 --check 防漂移。
 *
 * 用法：node scripts/gen-katex.mjs [--check]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'node_modules', 'katex', 'dist');
const TARGET = path.join(ROOT, 'src', 'blackboard', 'katex-inline.css');
const check = process.argv.includes('--check');

const css = fs.readFileSync(path.join(DIST, 'katex.min.css'), 'utf8');
let count = 0;
const inlined = css
  // 删除 woff / ttf 回退引用，避免生成无意义的外部请求
  .replace(/,\s*url\(fonts\/[^)]+\.(?:woff|ttf)\)\s*format\("[^"]+"\)/g, '')
  .replace(/url\(fonts\/([^)]+\.woff2)\)/g, (_, name) => {
    const file = path.join(DIST, 'fonts', name);
    const b64 = fs.readFileSync(file).toString('base64');
    count++;
    return `url(data:font/woff2;base64,${b64})`;
  });

if (count !== 20) throw new Error(`期望 20 个 woff2 字体，实际 ${count} 个（KaTeX 版本或字体集有变）`);
if (/url\(fonts\//.test(inlined)) throw new Error('仍残留相对字体引用，单文件版会发起外部请求');
if (/url\((?!data:)/.test(inlined)) throw new Error('仍残留非 data: 的 url()');

const out = `/* 由 scripts/gen-katex.mjs 从 katex 0.16.22 官方 dist 生成，勿手改。
   20 个 woff2 以 data: 内联，woff/ttf 回退已删：单文件版 / file:// 下零外链。 */\n${inlined}\n`;

if (check) {
  const cur = fs.readFileSync(TARGET, 'utf8');
  if (cur !== out) {
    console.error('✗ katex-inline.css 与 node_modules/katex 不一致，请重跑 node scripts/gen-katex.mjs');
    process.exit(1);
  }
  console.log(`✓ katex-inline.css 与官方 dist 一致（${count} 个内联字体，${Buffer.byteLength(out)} B）`);
} else {
  fs.writeFileSync(TARGET, out);
  console.log(`✓ 已生成 katex-inline.css：${count} 个内联字体，${Buffer.byteLength(out)} B，零外部 url`);
}
