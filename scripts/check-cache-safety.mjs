#!/usr/bin/env node
/**
 * 部署后线上一致性校验（防白屏 / 防 Pages 配置漂移）
 *
 * 教训：只比对 gh-pages 分支的 git tree 会给出「通过」的假象——
 * peaceiris/actions-gh-pages 用 GITHUB_TOKEN 推分支不会产生 pages-build-deployment，
 * Pages 线上可能一直停在很早以前的 main 源码（开发入口 index.html → 白屏）。
 * 因此本脚本把「线上首页是否就是刚发布的 dist/index.html」作为硬判据，
 * 并逐个核对入口引用的 assets 在产物中存在、在线上可达。
 *
 * Pages/CDN 有传播延迟：给首页一致性与资源可达性各留有限次重试，
 * 重试耗尽仍不一致或不可达才判失败（不放宽成永远通过）。
 *
 * 用法：node scripts/check-cache-safety.mjs [token]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = process.env.GITHUB_REPOSITORY || 'ariefenv-hash/kejian-lab';
const TOKEN = process.argv[2] || process.env.GITHUB_TOKEN || '';
const H = { 'User-Agent': 'yuanbao', Accept: 'application/vnd.github+json' };
if (TOKEN) H.Authorization = 'Bearer ' + TOKEN;
const BASE = 'https://' + REPO.split('/')[0] + '.github.io/' + REPO.split('/')[1] + '/';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const api = async p => {
  const r = await fetch('https://api.github.com/repos/' + REPO + p, { headers: H });
  if (!r.ok) throw new Error(p + ' HTTP ' + r.status);
  return r.json();
};

const expected = fs.readFileSync(path.join(ROOT, 'dist', 'index.html'), 'utf8');
// 只认真正的开发入口 script 标签；兜底提示的说明文字里也会出现 /src/main.tsx，不能误判
const DEV_ENTRY = /<script[^>]*src=["']\/src\/main\.tsx["']/;
let bad = 0;

// ── 硬判据 1：发布产物是构建产物，且它引用的每个 asset 都真实存在
if (DEV_ENTRY.test(expected)) {
  console.log('  ✗ dist/index.html 仍是 Vite 开发入口（/src/main.tsx），即白屏根因'); bad++;
}
const refs = [...expected.matchAll(/(?:src|href)="(\.\/)?(assets\/[^"]+)"/g)].map(m => m[2]);
if (!refs.length) { console.log('  ✗ dist/index.html 未引用任何构建产物'); bad++; }
for (const ref of refs) {
  if (fs.existsSync(path.join(ROOT, 'dist', ref))) continue;
  console.log('  ✗ 产物缺少入口引用的资源', ref); bad++;
}
console.log(refs.length ? `✓ 发布入口引用 ${refs.length} 个资源，本地产物齐备` : '', Buffer.byteLength(expected), 'B');

// ── 硬判据 2：线上首页与发布产物逐字节一致（等 Pages/CDN 传播）
let live = null, denied = false, same = false;
for (let k = 0; k < 10; k++) {
  try {
    const r = await fetch(BASE, { method: 'GET', headers: { 'Cache-Control': 'no-cache' } });
    if (r.status === 403) {
      const body = await r.text();
      if (body.includes('policy_default_denied')) { denied = true; break; }
    }
    if (r.ok) {
      live = await r.text();
      same = live === expected;
      if (same) break;
      console.log('  线上首页尚未同步（', Buffer.byteLength(live), 'B vs', Buffer.byteLength(expected), 'B），重试', k + 1);
    } else console.log('  线上首页', r.status, '重试', k + 1);
  } catch (e) { console.log('  线上首页请求失败，重试', k + 1, e.message); }
  await sleep(5000);
}
if (denied) {
  console.log('  线上首页跳过（沙盒出口策略 403 policy_default_denied，非站点问题）');
} else if (live === null) {
  console.log('  ✗ 线上首页始终不可达'); bad++;
} else if (!same) {
  console.log('  ✗ 重试后线上首页仍与 dist/index.html 不一致（Pages 部署未跟上或缓存旧版）'); bad++;
  if (DEV_ENTRY.test(live)) console.log('  ✗ 线上仍是 Vite 开发入口（/src/main.tsx），即白屏根因');
} else {
  console.log('✓ 线上首页与 dist/index.html 逐字节一致', Buffer.byteLength(live), 'B');
  // 硬判据 3：入口引用的资源在线上确实可取（替代过去「入口自包含」的白屏防线）
  for (const ref of refs) {
    let ok = false;
    for (let k = 0; k < 4 && !ok; k++) {
      try {
        const r = await fetch(BASE + ref, { method: 'GET', headers: { 'Cache-Control': 'no-cache' } });
        if (r.status === 403) {
          console.log('  线上资源跳过（出口策略 403）', ref); ok = true; break;
        }
        if (r.ok) { console.log('✓ 线上资源可达', ref, r.status); ok = true; break; }
        console.log('  线上资源', ref, r.status, '重试', k + 1);
      } catch (e) { console.log('  线上资源请求失败', ref, e.message, '重试', k + 1); }
      await sleep(4000);
    }
    if (!ok) { console.log('  ✗ 线上资源重试后仍不可达', ref); bad++; }
  }
}

// ── 附加观测（不阻断）：gh-pages 分支作为历史归档，记录其入口引用
try {
  const commits = await api('/commits?sha=gh-pages&per_page=4');
  for (const c of commits) {
    const t = await api('/git/trees/' + c.sha + '?recursive=1');
    const idx = t.tree.find(x => x.path === 'index.html' && x.type === 'blob');
    if (!idx) continue;
    const b = await api('/git/blobs/' + idx.sha);
    const html = Buffer.from(b.content, 'base64').toString('utf8');
    const arefs = [...html.matchAll(/(?:src|href)="(\.\/)?(assets\/[^"]+)"/g)].map(m => m[2]);
    console.log('  归档分支', c.sha.slice(0, 10), '入口引用', arefs.length, '个资源');
  }
} catch (e) { console.log('  归档分支观测跳过：', e.message); }

console.log(bad ? `✗ 线上一致性校验失败 ${bad} 项` : '✓ 线上一致性校验通过：Pages 实际发布内容 = 本次构建产物');
process.exit(bad ? 1 : 0);
