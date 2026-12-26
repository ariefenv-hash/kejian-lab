#!/usr/bin/env node
/**
 * 生成「一个文件就能跑」的 standalone.html。
 *
 * 解决两类白屏：
 *  ① 直接打开 Vite 开发入口 index.html 时 /src/main.tsx 404（源文件需经 Vite 编译）；
 *  ② 直接 file:// 打开构建产物时，ES module 被 Chrome 的 CORS 策略拦下。
 *
 * 做法：额外的 IIFE 构建（所有动态 import 内联、CSS 合并），再把 JS/CSS 内联进
 * 一个 HTML。产物不引用任何外部资源，file:// 双击可用、复制一个文件即可迁移。
 *
 * 用法：node scripts/build-standalone.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dist-standalone');
const TARGET = path.join(ROOT, 'standalone.html');

execFileSync(process.execPath, [
  path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'),
  'build', '--config', 'scripts/vite-standalone.config.mjs',
], { cwd: ROOT, stdio: 'inherit' });

const js = fs.readFileSync(path.join(OUT, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(OUT, 'app.css'), 'utf8');
// 内联脚本里的 </script 会提前结束标签；只替换这一处字面串，不改 JS 语义
const safeJs = js.replace(/<\/script/gi, '<\\/script');

const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="description" content="交互课件库 · 单文件版：无需安装、无需服务器，双击即可使用" />
    <title>交互课件库 · 单文件版</title>
    <link rel="icon" href="data:," />
    <style>${css}</style>
  </head>
  <body>
    <div id="root"></div>
    <script>
      setTimeout(function () {
        var r = document.getElementById('root');
        if (r && r.children.length === 0) {
          r.innerHTML = '<div style="max-width:520px;margin:12vh auto;padding:24px;border-radius:20px;background:#f3f5f8;font:14px/1.8 system-ui,sans-serif"><h2>单文件版没能启动</h2><p>内联脚本未执行。请确认文件完整（约 957 KB），或重新获取 <code>standalone.html</code>；也可改用 <a href="https://ariefenv-hash.github.io/kejian-lab/">线上课件库</a>。</p></div>';
        }
      }, 1400);
    </script>
    <script>${safeJs}</script>
  </body>
</html>
`;
fs.writeFileSync(TARGET, html);
fs.rmSync(OUT, { recursive: true, force: true });
console.log(`✓ standalone.html ${Buffer.byteLength(html)} B · JS ${js.length} 字符 · CSS ${css.length} 字符 · 零外链`);
