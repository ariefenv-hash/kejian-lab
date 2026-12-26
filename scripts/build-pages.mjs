#!/usr/bin/env node
/**
 * 线上入口自包含化（彻底消除白屏的外部依赖）
 *
 * 背景：GitHub Pages 的 index.html 有约 10 分钟 CDN 缓存；客户端可能长期持有一份
 * 旧 index.html，再去请求 ./assets/<hash>.js。一旦这个子资源因 CDN 传播、缓存
 * 或网络策略拿不到，#root 就是空的 → 纯白屏（连兜底提示也随旧 HTML 一起丢失）。
 *
 * 解决：把零外链的 standalone.html 直接作为 dist/index.html 发布。线上入口不再
 * 发起任何 assets 请求，不受 module CORS、chunk 404、旧 bundle 缓存影响；
 * dist/assets/ 仍然保留发布，供仍持有旧 index.html 的客户端使用（keep_files）。
 *
 * 用法：node scripts/build-pages.mjs（在 npm run build 之后）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const standalone = path.join(ROOT, 'standalone.html');
const entry = path.join(ROOT, 'dist', 'index.html');

execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-standalone.mjs')], { cwd: ROOT, stdio: 'inherit' });
if (!fs.existsSync(path.join(ROOT, 'dist'))) throw new Error('请先运行 npm run build 生成 dist/');
fs.copyFileSync(standalone, entry);
const html = fs.readFileSync(entry, 'utf8');
if (/<script[^>]+src=|<link[^>]+rel="stylesheet"/.test(html)) {
  throw new Error('线上入口仍有外部脚本/样式，自包含化失败');
}
console.log(`✓ 线上入口已自包含化：dist/index.html ${Buffer.byteLength(html)} B · 零外部请求`);
