/**
 * 第 5.3 节专项实测（真 Chrome + Playwright + 截图）
 *
 * 覆盖：三套装置切换与材质清单、五项安装细致项、三个故障预设、
 * 2D/3D 共用物理、公式与字符级显示、屏幕空间分配、三课时黑板小框横排。
 * 用法：先起静态服务，再 node scripts/verify-projectile.cjs [baseURL]
 * 输出：docs/verify-projectile.json + docs/preview-p53-*.png
 */
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');

(async () => {
  const BASE = process.argv[2] || 'http://127.0.0.1:8765';
  const OUT = path.join(__dirname, '..', 'docs');
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'],
  });
  const report = { checks: 0, failed: [], screenshots: [], cases: [] };
  const ck = (ok, name, extra = '') => {
    report.checks++;
    if (!ok) report.failed.push(`${name} ${JSON.stringify(extra)}`);
  };
  const shot = async (page, name) => {
    const f = path.join(OUT, `preview-p53-${name}.png`);
    await page.screenshot({ path: f }); report.screenshots.push(path.basename(f));
  };
  const errsOf = page => {
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    return errs;
  };

  // ── A. 首页目录派生 ──
  const home = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  const hErrs = errsOf(home);
  await home.goto(BASE + '/', { waitUntil: 'load' }); await home.waitForTimeout(600);
  ck(await home.locator('.card').count() === 3, '首页 3 张课时卡（新增第 5.3 节）');
  await home.fill('#hSearch', '平抛');
  ck(await home.locator('.card').count() === 1, '搜索「平抛」只命中新课时');
  await home.fill('#hSearch', ''); await home.locator('[data-chip="all"]').click();
  ck(hErrs.length === 0, '首页零报错', hErrs.slice(0, 3));
  await home.close();

  // ── B. 新课时主体 ──
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  const errs = errsOf(page);
  await page.goto(BASE + '/#/lesson/5.3-projectile-experiment', { waitUntil: 'load' });
  await page.locator('.exp-canvas').waitFor(); await page.waitForTimeout(700);
  const base = await page.evaluate(() => ({
    title: document.querySelector('.lesson-title b')?.textContent,
    tabs: document.querySelectorAll('[data-flow-tab]').length,
    canvas: !!document.querySelector('.exp-canvas'),
    checks: document.querySelectorAll('[data-check]').length,
    checkKeys: [...document.querySelectorAll('[data-check]')].map(e => e.dataset.check),
    sliders: document.querySelectorAll('.exp-sliders [role="slider"]').length,
    ranges: document.querySelectorAll('input[type="range"]').length,
    apps: [...document.querySelectorAll('.exp-apps [data-act]')].map(e => e.dataset.act),
    katex: document.querySelectorAll('.katex').length,
    katexErr: document.querySelectorAll('.katex-error,.latex-error').length,
    formula: document.querySelector('[data-exp-formula]')?.innerText.replace(/\s+/g, ''),
    overflow: document.documentElement.scrollWidth - innerWidth,
    bodyH: document.documentElement.scrollHeight, vh: innerHeight,
  }));
  ck(base.title.includes('探究平抛运动的特点'), '新课时标题正确', base.title);
  ck(base.tabs === 6 && base.canvas, '六环节 + 2D 坐标纸画布就位');
  ck(base.checks === 5 && ['level', 'vertical', 'sameSpot', 'centerOrigin', 'noFriction']
    .every(k => base.checkKeys.includes(k)), '五项安装检查逐条落地', base.checkKeys);
  ck(base.sliders >= 2 && base.ranges === 0, '实验田滑块、无浏览器原生 range');
  ck(['apparatus-chute', 'apparatus-flash', 'apparatus-compare'].every(a => base.apps.includes(a)), '三套装置按钮齐备');
  ck(base.katex >= 8 && base.katexErr === 0, '公式覆盖层 KaTeX 真排版且无解析错误', { n: base.katex, err: base.katexErr });
  ck(/x=v/.test(base.formula) && /Δy=/.test(base.formula), '公式条含 $x=v_0t$ 与 $\\Delta y$ 判据', base.formula);
  ck(base.overflow <= 1, '桌面零横向溢出', base.overflow);
  ck(base.bodyH < base.vh * 2, '版面不过长（文档高 < 2 屏）', { bodyH: base.bodyH, vh: base.vh });
  await shot(page, '2d-chute');

  // 装置切换（2D）
  for (const [id, label, expect] of [
    ['flash', '频闪照相', 2], ['compare', '对比法', 2], ['chute', '斜槽描迹', 4],
  ]) {
    await page.locator(`[data-act="apparatus-${id}"]`).first().click(); await page.waitForTimeout(420);
    const st = await page.evaluate(() => ({
      scene: document.querySelector('.exp-canvas')?.dataset.scene,
      sliders: document.querySelectorAll('.exp-sliders [role="slider"]').length,
      status: document.querySelector('[data-status]')?.innerText.replace(/\s+/g, ''),
      katexErr: document.querySelectorAll('.katex-error,.latex-error').length,
    }));
    ck(st.scene === id, `切换装置：${label} (${id})`, st.scene);
    ck(st.sliders === expect, `${label} 参数滑块按契约显示 ${expect} 个`, st.sliders);
    ck(st.status.length > 0 && st.katexErr === 0, `${label} 状态框有内容且公式正常`, st);
    report.cases.push({ apparatus: id, sliders: st.sliders });
    if (id === 'flash') await shot(page, '2d-flash');
  }

  // 安装检查：关闭「末端切线水平」应给出斜抛故障，且末端倾角生效
  await page.locator('[data-check="level"] [role="switch"]').click(); await page.waitForTimeout(350);
  const fault = await page.evaluate(() => ({
    off: document.querySelector('[data-check="level"]')?.classList.contains('off'),
    key: document.querySelector('.status-key')?.innerText,
    conclusion: document.querySelector('[data-status]')?.innerText,
  }));
  ck(fault.off && /安装检查未通过/.test(fault.key) && /末端切线不水平/.test(fault.key),
    '关闭末端切线水平：状态框给出斜抛故障', fault);
  await shot(page, 'fault-level');
  await page.locator('[data-act="exp-reset"]').first().click(); await page.waitForTimeout(300);
  ck(await page.locator('[data-check="level"]').getAttribute('class') === 'exp-check',
    '重置恢复五项安装检查');

  // 三个故障预设
  for (const [i, key, text] of [[0, 'level', '末端'], [1, 'sameSpot', '释放'], [2, 'centerOrigin', '原点']]) {
    await page.locator('[data-crit]').nth(i).click(); await page.waitForTimeout(320);
    const st = await page.evaluate(k => ({
      off: document.querySelector(`[data-check="${k}"]`)?.classList.contains('off'),
      key: document.querySelector('.status-key')?.innerText,
    }), key);
    ck(st.off && /安装检查未通过/.test(st.key), `故障预设 ${i} 关闭 ${key} 并给出提示`, st);
    if (i === 1) await shot(page, 'fault-spot');
  }
  await page.locator('[data-act="exp-reset"]').first().click(); await page.waitForTimeout(300);

  // ── C. 3D：真实材质与装置切换 ──
  await page.locator('[role="switch"]').first().click();
  // 显式等自检数据，别赌固定 sleep：CI 上 swiftshader 帧率可能只有本地的几分之一
  await page.waitForFunction(() => {
    const e = document.querySelector('[data-three]');
    return e?.dataset.three === 'ready' && e?.dataset.ballInside === '1' && e?.dataset.metalRough;
  }, null, { timeout: 30000 });
  const d3 = await page.evaluate(() => {
    const e = document.querySelector('[data-three]');
    return { st: e?.dataset.three, app: e?.dataset.apparatus, mat: e?.dataset.materials,
      mr: e?.dataset.metalRough, sh: e?.dataset.shadows, ball: e?.dataset.ball,
      inside: e?.dataset.ballInside, rev: e?.getAttribute('data-three-revision'),
      legend: document.querySelector('.lab-3d-legend')?.innerText.replace(/\s+/g, '') };
  });
  ck(d3.st === 'ready' && d3.rev === '180', '3D WebGL 就绪（Three.js r180）', d3);
  ck(d3.sh === 'true' && d3.inside === '1', '软阴影开启，钢球落在装置边界内', d3);
  ck(/chute:0.9\/0.28/.test(d3.mr) && /ball:1\/0.09/.test(d3.mr) && /board:0\/0.86/.test(d3.mr),
    '金属/镀铬/木纹材质 metalness-roughness 与契约一致', d3.mr);
  ck(/拉丝金属/.test(d3.legend) && /木质背板/.test(d3.legend) && /坐标纸/.test(d3.legend),
    '材质图例就位', d3.legend);
  await shot(page, '3d-chute');
  for (const [id, must] of [['flash', 'camera'], ['compare', 'spring']]) {
    await page.locator(`[data-act="apparatus-${id}"]`).first().click();
    await page.waitForFunction(a => {
      const e = document.querySelector('[data-three]');
      return e?.dataset.apparatus === a && e?.dataset.ballInside === '1' &&
        e?.dataset.materials?.includes(a === 'flash' ? 'camera' : 'spring');
    }, id, { timeout: 30000 });
    const m = await page.evaluate(() => {
      const e = document.querySelector('[data-three]');
      return { app: e?.dataset.apparatus, mat: e?.dataset.materials, mr: e?.dataset.metalRough, inside: e?.dataset.ballInside };
    });
    ck(m.app === id && m.mat.includes(must) && !m.mat.includes('stop'),
      `3D 切换到 ${id}：材质清单同步更新、不串场`, m);
    ck(m.inside === '1', `3D ${id} 钢球在界内`, m.inside);
    await shot(page, `3d-${id}`);
  }
  // 2D ↔ 3D 往返
  await page.locator('[role="switch"]').first().click(); await page.waitForTimeout(500);
  ck(await page.locator('.exp-canvas').count() === 1, '退回 2D 示意坐标纸');
  ck(await page.evaluate(() => document.querySelector('[data-exp-formula]').querySelectorAll('.katex').length) >= 4,
    '2D 公式覆盖层仍由 KaTeX 渲染');

  // ── D. 字符级与空间分配 ──
  const glyph = await page.evaluate(() => {
    const SELS = ['.exp-checks-lead', '.exp-check > span', '[data-exp-formula] .latex-inline',
      '.status-main', '.status-key', '.cpill', '.read-table td', '.m3-btn', '.ctrl-note'];
    const rows = [];
    for (const sel of SELS) for (const e of [...document.querySelectorAll(sel)].slice(0, 4)) {
      const cs = getComputedStyle(e), r = e.getBoundingClientRect(), p = e.parentElement;
      const pr = p?.getBoundingClientRect();
      rows.push({ sel, text: (e.innerText || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40),
        w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y),
        clippedX: e.scrollWidth > e.clientWidth + 1 && cs.overflow !== 'visible',
        clippedY: e.scrollHeight > e.clientHeight + 1 && cs.overflow !== 'visible',
        transparent: cs.color === 'rgba(0, 0, 0, 0)', size: cs.fontSize,
        insideParent: pr ? (r.x >= pr.x - 3 && r.y >= pr.y - 3 && r.right <= pr.right + 3) : true });
    }
    const l = document.querySelector('.jx-left')?.getBoundingClientRect();
    const rr = document.querySelector('.jx-right')?.getBoundingClientRect();
    return { rows, leftH: Math.round(l?.height || 0), rightH: Math.round(rr?.height || 0),
      bodyH: document.documentElement.scrollHeight, vh: innerHeight,
      barBottom: Math.round(document.querySelector('.reveal-controls')?.getBoundingClientRect().bottom || 0),
      cap: (() => { const e = document.querySelector('[data-penbar]'); return e ? { pos: getComputedStyle(e).position, gapR: Math.round(innerWidth - e.getBoundingClientRect().right), gapB: Math.round(innerHeight - e.getBoundingClientRect().bottom) } : null; })() };
  });
  const bad = glyph.rows.filter(r => !r.text || r.clippedX || r.clippedY || r.transparent ||
    !r.insideParent || parseFloat(r.size) < 9 || r.w < 4 || r.h < 4);
  ck(bad.length === 0, '字符级显示：无空文本/裁切/透明色/越出容器', bad.slice(0, 5));
  ck(Math.abs(glyph.leftH - glyph.rightH) <= 2, '左右两列等高齐整（空间分配均衡）', { l: glyph.leftH, r: glyph.rightH });
  ck(glyph.bodyH < glyph.vh * 2, '整页不过长', { bodyH: glyph.bodyH, vh: glyph.vh });
  ck(glyph.barBottom <= glyph.vh + 2, '翻页工具条固定在视口内', glyph.barBottom);
  ck(glyph.cap && glyph.cap.pos === 'fixed' && glyph.cap.gapR <= 20, '全局批注锚在右下角', glyph.cap);
  console.log(`  字符样本 ${glyph.rows.length} 个：` + glyph.rows.slice(0, 5).map(r => `${r.sel}"${r.text}"[${r.w}x${r.h}]`).join(' '));

  // ── E. 三课时黑板小框从左到右 ──
  const lessons = ['5.2-motion-composition', '5.2-topic-river-linkage', '5.3-projectile-experiment'];
  for (const id of lessons) {
    const lp = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    const lErrs = errsOf(lp);
    await lp.goto(BASE + `/#/lesson/${id}`, { waitUntil: 'load' }); await lp.waitForTimeout(600);
    await lp.locator('[data-flow-tab="4"]').click();
    await lp.locator('[data-act="bb-all"]').click(); await lp.waitForTimeout(450);
    const bb = await lp.evaluate(() => {
      const its = [...document.querySelectorAll('[data-bb-item]')].map(e => {
        const r = e.getBoundingClientRect();
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w || r.width), h: Math.round(r.height),
          clipped: e.scrollHeight > e.clientHeight + 1 };
      });
      const groups = [...document.querySelectorAll('.bb-group')].map(e => {
        const r = e.getBoundingClientRect(); const p = e.parentElement.getBoundingClientRect();
        return { w: Math.round(r.width), full: Math.abs(r.width - p.width) < 24, text: e.textContent };
      });
      return { its, groups, board: Math.round(document.querySelector('.bb-board').getBoundingClientRect().height),
        sameRow: its.length >= 3 && Math.abs(its[0].y - its[1].y) <= 2 && Math.abs(its[1].y - its[2].y) <= 2,
        leftToRight: its.length >= 3 && its[0].x < its[1].x && its[1].x < its[2].x,
        overflow: document.documentElement.scrollWidth - innerWidth };
    });
    ck(bb.sameRow && bb.leftToRight, `[${id}] 黑板知识点小框同一行、从左到右排列`, bb.its.slice(0, 3));
    ck(bb.its.every(i => i.h < 200 && i.w >= 140 && !i.clipped), `[${id}] 小框高度克制、无文字裁切`, bb.its.slice(0, 3));
    ck(bb.groups.length >= 2 && bb.groups.every(g => g.full), `[${id}] 分组标题占整行、不挤进小框`, bb.groups);
    ck(bb.board < 900 && bb.overflow <= 1, `[${id}] 黑板版面不过长且零横向溢出`, { board: bb.board, overflow: bb.overflow });
    ck(lErrs.length === 0, `[${id}] 黑板零报错`, lErrs.slice(0, 3));
    if (id === '5.3-projectile-experiment') await shot(lp, 'blackboard');
    await lp.close();
  }

  // ── F. 手机视口 ──
  const mob = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const mErrs = errsOf(mob);
  await mob.goto(BASE + '/#/lesson/5.3-projectile-experiment', { waitUntil: 'load' });
  await mob.locator('.exp-canvas').waitFor(); await mob.waitForTimeout(700);
  const m = await mob.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    bar: Math.round(document.querySelector('.reveal-controls')?.getBoundingClientRect().bottom || 0),
    vh: innerHeight, katexErr: document.querySelectorAll('.katex-error,.latex-error').length,
    canvasH: Math.round(document.querySelector('.exp-canvas').getBoundingClientRect().height),
    capPlayerOverlap: (() => {
      const a = document.querySelector('[data-penbar]')?.getBoundingClientRect(),
        b = document.querySelector('.lab-player')?.getBoundingClientRect();
      if (!a || !b) return -1;
      const w = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)),
        h = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      return Math.round(w * h);
    })(),
  }));
  ck(m.overflow <= 1 && m.katexErr === 0, '手机 390px 零横向溢出、公式无误', m);
  ck(m.bar <= m.vh + 2 && m.canvasH <= 400, '手机端工具条贴底、画布限高', m);
  ck(m.capPlayerOverlap === 0, '手机端批注胶囊不遮挡播放器按钮与时间轴', m);
  // 按当前视口几何注入一次「必然相交」的位移：不同机器字体/画布高度差异很大，
  // 固定 -60px 在 CI 上可能仍不相交，无法验证避让逻辑是否响应。
  // 让播放器底边越过胶囊顶边约 20px，无论初始布局如何都产生交叠。
  await mob.evaluate(() => {
    const e = document.querySelector('[data-penbar]'),
      d = document.querySelector('.lesson-dock'),
      p = document.querySelector('.lab-player');
    const capBottom = innerHeight - 212;
    const pr = p.getBoundingClientRect();
    // 播放器顶边落在胶囊底边上方 10px：产生 10px 的确定交叠，
    // 且胶囊上抬约 24px 即可完全避开（不会撞到视口 45% 的抬升上限）。
    d.style.transform = `translateY(${capBottom - 10 - pr.top}px)`;
  });
  await mob.waitForFunction(() => {
    const e = document.querySelector('[data-penbar]'), b = document.querySelector('.lab-player')?.getBoundingClientRect();
    if (!e || !b) return false;
    const a = e.getBoundingClientRect();
    const w = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)),
      h = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return w * h < 1 && +e.dataset.penAvoid > 212;
  }, null, { timeout: 15000 });
  const avoid = await mob.evaluate(() => ({
    px: +document.querySelector('[data-penbar]')?.dataset.penAvoid,
    overlap: (() => {
      const a = document.querySelector('[data-penbar]').getBoundingClientRect(),
        b = document.querySelector('.lab-player').getBoundingClientRect();
      return Math.round(Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
        Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)));
    })(),
  }));
  ck(avoid.px > 212 && avoid.overlap === 0, '播放器上移 60px 后胶囊动态避让仍不遮挡', avoid);
  await mob.evaluate(() => { document.querySelector('.lesson-dock').style.transform = ''; });
  ck(mErrs.length === 0, '手机端零报错', mErrs.slice(0, 3));
  await shot(mob, 'mobile');
  await mob.close();

  ck(errs.length === 0, '新课时全程零 pageerror / console error', errs.slice(0, 5));
  fs.writeFileSync(path.join(OUT, 'verify-projectile.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ checks: report.checks, failed: report.failed, screenshots: report.screenshots }, null, 2));
  await browser.close();
  process.exit(report.failed.length ? 1 : 0);
})();
