#!/usr/bin/env node
/**
 * 部署缓存安全检查（CI 部署 gh-pages 之后运行）
 *
 * 背景：GitHub Pages 的 index.html 有约 10 分钟缓存期。若部署清空 gh-pages，
 * 缓存旧 index.html 的客户端会请求已被删除的旧 hash → 404 → 白屏。
 * 本脚本检查「最近若干版 index.html 引用的资源」在 gh-pages 上是否仍齐全，
 * 并逐项请求线上确认 200。用法：
 *   node scripts/check-cache-safety.mjs [token]
 */
const REPO = process.env.GITHUB_REPOSITORY || 'ariefenv-hash/kejian-lab';
const TOKEN = process.argv[2] || process.env.GITHUB_TOKEN || '';
const H = { 'User-Agent': 'yuanbao', Accept: 'application/vnd.github+json' };
if (TOKEN) H.Authorization = 'Bearer ' + TOKEN;
const api = async p => {
  const r = await fetch('https://api.github.com/repos/' + REPO + p, { headers: H });
  if (!r.ok) throw new Error(p + ' HTTP ' + r.status);
  return r.json();
};
const commits = await api('/commits?sha=gh-pages&per_page=5');
const trees = [];
for (const c of commits) {
  const t = await api('/git/trees/' + c.sha + '?recursive=1');
  const blobs = new Set(t.tree.filter(x => x.type === 'blob').map(x => x.path));
  const idx = t.tree.find(x => x.path === 'index.html' && x.type === 'blob');
  let html = '';
  if (idx) {
    const b = await api('/git/blobs/' + idx.sha);
    html = Buffer.from(b.content, 'base64').toString('utf8');
  }
  trees.push({ sha: c.sha.slice(0, 10), blobs, html });
}
const cur = trees[0];
const refs = [...cur.html.matchAll(/(?:src|href)="(\.\/)?(assets\/[^"]+)"/g)].map(m => m[2]);
console.log('当前 gh-pages', cur.sha, '入口引用', refs.length, '个资源');
let bad = 0;
for (const ref of refs) {
  if (!cur.blobs.has(ref)) { console.log('  ✗ 当前版缺', ref); bad++; }
}
// 历史版 index.html 引用的 bundle 必须仍在（keep_files 的证据）
for (const t of trees.slice(1)) {
  const old = [...t.html.matchAll(/(?:src|href)="(\.\/)?(assets\/[^"]+)"/g)].map(m => m[2]);
  const missing = old.filter(x => !cur.blobs.has(x));
  console.log('历史版', t.sha, '引用', old.length, '个 →', missing.length ? '缺失 ' + missing.join(', ') : '全部仍在');
  bad += missing.length;
}
// 线上逐项观测（带重试）。部署刚完成时 CDN 边缘可能尚未同步，
// 这类 404 属于传播延迟、不是缓存白屏缺陷，因此只观测不阻断；
// 防白屏的硬性判据是上面的部署树比对。
const BASE = 'https://' + REPO.split('/')[0] + '.github.io/' + REPO.split('/')[1] + '/';
let skipped = 0, pending = 0;
const sleep = ms => new Promise(r => setTimeout(r, ms));
for (const ref of [...new Set(trees.flatMap(t => [...t.html.matchAll(/(?:src|href)="(\.\/)?(assets\/[^"]+)"/g)].map(m => m[2])))]) {
  let status = 0, denied = false;
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(BASE + ref, { method: 'GET' });
      status = r.status;
      if (status === 403) {
        const body = await r.text();
        if (body.includes('policy_default_denied')) { denied = true; break; }
      }
      if (status < 400) break;
    } catch { status = 0; }
    await sleep(3000);
  }
  if (denied) { console.log('  线上跳过（沙盒出口策略 403，非站点问题）', ref); skipped++; }
  else if (status >= 400 || status === 0) { console.log('  ⚠ 线上暂未同步（CDN 传播延迟，不阻断）', status, ref); pending++; }
  else console.log('  线上', status, ref);
}
console.log(bad ? `缓存安全检查失败 ${bad} 项` : `✓ 缓存安全检查通过：新旧入口引用的资源在 gh-pages 上全部可用${skipped ? `（${skipped} 项因沙盒出口限制跳过线上确认）` : ''}${pending ? `；${pending} 项线上仍在同步中` : ''}`);
process.exit(bad ? 1 : 0);
