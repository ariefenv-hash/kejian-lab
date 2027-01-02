/**
 * 第 5.3 节专项实测（真 Chrome + Playwright + 截图）
 *
 * 覆盖：升级后的高精矢量 2D 实验台、物理耦合参数、三套装置与材质清单、
 * 五项安装细致项与六个故障预设、3D PBR 虚拟实验台、公式与字符级显示、
 * 屏幕空间分配、三课时黑板小框横排、手机端批注胶囊动态避让。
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
  ck(await home.locator('.card').count() === 3, '首页 3 张课时卡（含第 5.3 节）');
  await home.fill('#hSearch', '平抛');
  ck(await home.locator('.card').count() === 1, '搜索「平抛」只命中新课时');
  await home.fill('#hSearch', ''); await home.locator('[data-chip="all"]').click();
  ck(hErrs.length === 0, '首页零报错', hErrs.slice(0, 3));
  await home.close();

  // ── B. 新课时主体：高精矢量台 + 物理耦合 ──
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  const errs = errsOf(page);
  await page.goto(BASE + '/#/lesson/5.3-projectile-experiment', { waitUntil: 'load' });
  await page.locator('.exp-svg-shell').waitFor(); await page.waitForTimeout(700);
  const base = await page.evaluate(() => ({
    title: document.querySelector('.lesson-title')?.innerText || '',
    tabs: document.querySelectorAll('[data-flow-tab]').length,
    svg: !!document.querySelector('.exp-svg-shell'),
    scene: document.querySelector('[data-scene]')?.dataset.scene,
    checks: document.querySelectorAll('[data-check]').length,
    checkKeys: [...document.querySelectorAll('[data-check]')].map(e => e.dataset.check),
    sliders: document.querySelectorAll('.exp-sliders [role="slider"]').length,
    ranges: document.querySelectorAll('input[type="range"]').length,
    apps: [...document.querySelectorAll('.exp-apps [data-act]')].map(e => e.dataset.act),
    crits: document.querySelectorAll('[data-crit]').length,
    katex: document.querySelectorAll('.katex').length,
    katexErr: document.querySelectorAll('.katex-error,.latex-error').length,
    formula: document.querySelector('.exp-formula')?.innerText.replace(/\s+/g, ''),
    mini: document.querySelectorAll('.exp-mini-card').length,
    overflow: document.documentElement.scrollWidth - innerWidth,
    bodyH: document.documentElement.scrollHeight, vh: innerHeight,
  }));
  ck(/探究平抛运动的特点/.test(base.title), '新课时标题正确', base.title.slice(0, 60));
  ck(base.tabs === 6 && base.svg && base.scene === 'chute', '六环节 + 2D 高精矢量台就位', base);
  ck(base.checks === 5 && ['level', 'vertical', 'sameSpot', 'centerOrigin', 'noFriction']
    .every(k => base.checkKeys.includes(k)), '五项安装检查逐条落地', base.checkKeys);
  ck(base.sliders >= 5 && base.ranges === 0, '实验田滑块按契约齐备、无浏览器原生 range', { sliders: base.sliders, ranges: base.ranges });
  ck(['apparatus-chute', 'apparatus-flash', 'apparatus-compare'].every(a => base.apps.includes(a)), '三套装置按钮齐备', base.apps);
  ck(base.crits === 6, '六个故障预设齐备（含背板倾斜与纸面摩擦）', base.crits);
  ck(base.katex >= 8 && base.katexErr === 0, '公式 KaTeX 真排版且无解析错误', { n: base.katex, err: base.katexErr });
  ck(/v0|v/.test(base.formula) && /R2=1\.0000/.test(base.formula), '读数条含速度分量与 R² 拟合判据', base.formula?.slice(0, 100));
  ck(base.mini >= 2, '矢量/拟合小卡就位', base.mini);
  ck(base.overflow <= 1, '桌面零横向溢出', base.overflow);
  ck(base.bodyH < base.vh * 2.2, '版面不过长', { bodyH: base.bodyH, vh: base.vh });
  await shot(page, '2d-chute');

  // ── B2. 斜槽滚下 → 槽口水平飞出（球不再凭空出现在坐标纸顶端）──
  const seekFrac = async (pg, f) => {
    const sl = pg.locator('.player-track [role="slider"]').first();
    await sl.scrollIntoViewIfNeeded();
    const bx = await sl.boundingBox();
    await pg.mouse.click(bx.x + bx.width * f, bx.y + Math.min(10, bx.height / 2));
    await pg.waitForTimeout(220);
  };
  const ballGeo = pg => pg.evaluate(() => {
    const svg = document.querySelector('.exp-svg-stage'), r = svg.getBoundingClientRect(), sc = r.width / 880;
    const g = document.querySelector('[data-ball-phase]'), c = g.querySelector('circle'), b = c.getBoundingClientRect();
    return { phase: g.dataset.ballPhase, x: +((b.x + b.width / 2 - r.x) / sc).toFixed(1),
      y: +((b.y + b.height / 2 - r.y) / sc).toFixed(1),
      t: document.querySelector('.exp-formula')?.innerText.replace(/\s+/g, '') || '',
      total: document.querySelector('.player-time')?.innerText || '' };
  });
  ck(/1\.33s/.test((await ballGeo(page)).total), '总演示时长含 0.72s 斜槽滚下段', (await ballGeo(page)).total);
  await seekFrac(page, 0); const g0 = await ballGeo(page);
  ck(g0.phase === 'rolling' && g0.x < 230 && g0.x > 65 && g0.y < 150,
    '进度 0：球在斜槽释放点上，而非坐标纸原点/顶端', g0);
  await seekFrac(page, 0.30); const g1 = await ballGeo(page);
  ck(g1.phase === 'rolling' && g1.x > g0.x + 5 && g1.y >= g0.y && /t=0\.000s/.test(g1.t),
    '滚下中段：球沿斜槽加速靠近槽口，飞行时间仍为 0', { g0, g1 });
  await shot(page, '2d-roll');
  await seekFrac(page, 0.54); const g2 = await ballGeo(page);
  ck(g2.phase === 'rolling' && Math.abs(g2.x - 230) <= 8 && Math.abs(g2.y - 150) <= 8,
    '滚下末段：球恰好到达槽口原点 (230,150)', g2);
  await seekFrac(page, 0.62); const g3 = await ballGeo(page);
  ck(g3.phase === 'flight' && g3.x > 230 && g3.y >= 150 && !/t=0\.000s/.test(g3.t),
    '飞出后：球沿平抛轨迹运动且飞行计时开始', g3);
  await page.locator('[data-act="player-reset"]').first().click(); await page.waitForTimeout(200);

  // 装置切换（2D）：场景标记 / 参数滑块 / 读数同步
  for (const [id, label] of [['flash', '频闪照相'], ['compare', '对比实验'], ['chute', '斜槽描迹']]) {
    await page.locator(`[data-act="apparatus-${id}"]`).first().click();
    await page.waitForFunction(a => document.querySelector('[data-scene]')?.dataset.scene === a, id, { timeout: 15000 });
    const st = await page.evaluate(() => ({
      scene: document.querySelector('[data-scene]')?.dataset.scene,
      sliders: document.querySelectorAll('.exp-sliders [role="slider"]').length,
      legend: document.querySelector('.exp-stage-title')?.innerText || '',
      katexErr: document.querySelectorAll('.katex-error,.latex-error').length,
      formula: document.querySelector('.exp-formula')?.innerText.replace(/\s+/g, '') || '',
    }));
    ck(st.scene === id, `切换装置：${label} (${id})`, st.scene);
    ck(st.sliders >= 3, `${label} 参数滑块按契约显示`, st.sliders);
    ck(st.formula.length > 20 && st.katexErr === 0, `${label} 读数条有内容且公式正常`, st);
    report.cases.push({ apparatus: id, sliders: st.sliders });
    if (id === 'flash') await shot(page, '2d-flash');
  }

  // 安装检查：关闭「末端切线水平」应给出斜抛故障
  await page.locator('[data-check="level"] [role="switch"]').click(); await page.waitForTimeout(350);
  const fault = await page.evaluate(() => ({
    off: document.querySelector('[data-check="level"]')?.classList.contains('off') ||
      document.querySelector('[data-check="level"] [role="switch"]')?.getAttribute('aria-checked') === 'false',
    key: document.querySelector('.status-key')?.innerText || '',
    faults: document.querySelector('.exp-fault-strip')?.innerText || '',
  }));
  ck(fault.off && /末端切线不水平|未调平|斜抛/.test(fault.key + fault.faults),
    '关闭末端切线水平：给出斜抛故障提示', fault);
  await shot(page, 'fault-level');
  await page.locator('[data-act="exp-reset"]').first().click(); await page.waitForTimeout(300);
  ck(await page.locator('[data-check="level"] [role="switch"]').getAttribute('aria-checked') === 'true',
    '重置恢复五项安装检查');

  // 六个故障预设：点击后对应检查项关闭且读数条反映破坏
  const CRIT_MAP = ['level', 'level', 'sameSpot', 'centerOrigin', 'vertical', 'noFriction'];
  for (let i = 0; i < 6; i++) {
    await page.locator('[data-crit]').nth(i).click(); await page.waitForTimeout(260);
    const st = await page.evaluate(k => ({
      checked: document.querySelector(`[data-check="${k}"] [role="switch"]`)?.getAttribute('aria-checked'),
      formula: document.querySelector('.exp-formula')?.innerText.replace(/\s+/g, '') || '',
      katexErr: document.querySelectorAll('.katex-error,.latex-error').length,
    }), CRIT_MAP[i]);
    ck(st.checked === 'false' && st.katexErr === 0,
      `故障预设 ${i} 关闭 ${CRIT_MAP[i]} 且公式仍正常`, st);
    if (i === 2) await shot(page, 'fault-spot');
    await page.locator('[data-act="exp-reset"]').first().click(); await page.waitForTimeout(180);
  }

  // 放球留痕：真交互，落点读数随试次增加
  await page.locator('[data-act="drop-trial"]').first().click(); await page.waitForTimeout(320);
  const trial = await page.evaluate(() => ({
    label: document.querySelector('[data-act="drop-trial"]')?.innerText,
    formula: document.querySelector('.exp-formula')?.innerText.replace(/\s+/g, '') || '',
  }));
  ck(/\(1\)/.test(trial.label) && trial.formula.length > 20, '放球留痕累计试次并刷新读数', trial);

  // ── C. 3D：PBR 真实材质与装置切换 ──
  await page.locator('.mode-switch [role="switch"]').click();
  await page.waitForFunction(() => document.querySelector('[data-three]')?.dataset.three === 'ready', null, { timeout: 30000 });
  const d3 = await page.evaluate(() => {
    const e = document.querySelector('[data-three]');
    return { st: e?.dataset.three, app: e?.dataset.apparatus, mat: e?.dataset.materials,
      ball: e?.dataset.ball, rev: e?.getAttribute('data-three-revision'),
      cams: [...document.querySelectorAll('.lab-3d-cams button')].map(b => b.innerText.trim()),
      legend: document.querySelector('.lab-3d-legend')?.innerText.replace(/\s+/g, '') || '',
      svg: document.querySelectorAll('.exp-svg-shell').length };
  });
  ck(d3.st === 'ready' && d3.rev === '180', '3D WebGL 就绪（Three.js r180）', d3);
  ck(d3.svg === 0 && /^[\d.,-]+$/.test(d3.ball || ''), '切到 3D 后 2D 台卸载、钢球坐标可核查', d3);
  ck(/chute/.test(d3.mat || '') && /ball/.test(d3.mat || '') && /board/.test(d3.mat || ''),
    '金属斜槽/镀铬钢球/木质背板材质清单同步', d3.mat);
  ck(/拉丝金属/.test(d3.legend) && /桦木背板/.test(d3.legend) && /镀铬钢球/.test(d3.legend), '材质图例就位', d3.legend);
  ck(d3.cams.length >= 3, '三种相机视角齐备', d3.cams);
  await seekFrac(page, 0);
  const d3roll = await page.evaluate(() => document.querySelector('[data-three]')?.dataset.ball);
  ck(typeof d3roll === 'string' && /^-0\.\d+/.test(d3roll),
    '3D 进度 0：钢球位于背板左上方的 U 形斜槽内', d3roll);
  await shot(page, '3d-roll');
  await shot(page, '3d-chute');
  for (const [id, must] of [['flash', 'camera'], ['compare', 'spring']]) {
    await page.locator(`[data-act="apparatus-${id}"]`).first().click();
    await page.waitForFunction(a => {
      const e = document.querySelector('[data-three]');
      return e?.dataset.apparatus === a && e?.dataset.materials?.includes(a === 'flash' ? 'camera' : 'spring');
    }, id, { timeout: 30000 });
    const m = await page.evaluate(() => {
      const e = document.querySelector('[data-three]');
      return { app: e?.dataset.apparatus, mat: e?.dataset.materials, inside: e?.dataset.ball !== '' };
    });
    ck(m.app === id && m.mat.includes(must) && !m.mat.includes('stop'),
      `3D 切换到 ${id}：材质清单同步更新、不串场`, m);
    ck(m.inside, `3D ${id} 钢球坐标仍在自检数据里`, m);
    await shot(page, `3d-${id}`);
  }
  // 相机视角切换不报错
  await page.locator('.lab-3d-cams button').nth(1).click(); await page.waitForTimeout(300);
  ck(await page.locator('[data-three]').count() === 1, '3D 相机视角切换后渲染仍就绪');
  await shot(page, '3d-camera');
  // 2D ↔ 3D 往返
  await page.locator('.mode-switch [role="switch"]').click(); await page.waitForTimeout(500);
  ck(await page.locator('.exp-svg-shell').count() === 1, '退回 2D 高精矢量台');
  ck(await page.evaluate(() => document.querySelector('.exp-formula')?.querySelectorAll('.katex').length) >= 4,
    '2D 读数条仍由 KaTeX 渲染');

  // ── D. 字符级与空间分配 ──
  const glyph = await page.evaluate(() => {
    const SELS = ['.exp-checks-lead', '.exp-check > span', '.exp-formula .katex',
      '.status-main', '.status-key', '.cpill', '.exp-stage-title', '.ctrl-note'];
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
    return { rows, leftY: Math.round(l?.y || 0), rightY: Math.round(rr?.y || 0),
      leftW: Math.round(l?.width || 0), rightW: Math.round(rr?.width || 0),
      bodyH: document.documentElement.scrollHeight, vh: innerHeight,
      barBottom: Math.round(document.querySelector('.reveal-controls')?.getBoundingClientRect().bottom || 0),
      cap: (() => { const e = document.querySelector('[data-penbar]'); return e ? { pos: getComputedStyle(e).position, gapR: Math.round(innerWidth - e.getBoundingClientRect().right), gapB: Math.round(innerHeight - e.getBoundingClientRect().bottom) } : null; })() };
  });
  const bad = glyph.rows.filter(r => !r.text || r.clippedX || r.clippedY || r.transparent ||
    !r.insideParent || parseFloat(r.size) < 9 || r.w < 4 || r.h < 4);
  ck(bad.length === 0, '字符级显示：无空文本/裁切/透明色/越出容器', bad.slice(0, 5));
  ck(Math.abs(glyph.leftY - glyph.rightY) <= 2 && glyph.rightW > glyph.leftW,
    '左右两列顶端对齐、演示台占更宽一列', { l: glyph.leftW, r: glyph.rightW, y: [glyph.leftY, glyph.rightY] });
  ck(glyph.bodyH < glyph.vh * 2.2, '整页不过长', { bodyH: glyph.bodyH, vh: glyph.vh });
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
        return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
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

  // ── F. 手机视口 + 批注胶囊动态避让 ──
  const mob = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const mErrs = errsOf(mob);
  await mob.goto(BASE + '/#/lesson/5.3-projectile-experiment', { waitUntil: 'load' });
  await mob.locator('.exp-svg-shell').waitFor(); await mob.waitForTimeout(700);
  const m = await mob.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    bar: Math.round(document.querySelector('.reveal-controls')?.getBoundingClientRect().bottom || 0),
    vh: innerHeight, katexErr: document.querySelectorAll('.katex-error,.latex-error').length,
    svgH: Math.round(document.querySelector('.exp-svg-shell').getBoundingClientRect().height),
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
  ck(m.bar <= m.vh + 2 && m.svgH <= 400, '手机端工具条贴底、矢量台限高', m);
  ck(m.capPlayerOverlap === 0, '手机端批注胶囊不遮挡播放器按钮与时间轴', m);
  // 按当前视口几何注入一次「必然相交」的位移：不同机器字体/画布高度差异很大，
  // 固定 -60px 在 CI 上可能仍不相交，无法验证避让逻辑是否响应。
  await mob.evaluate(() => {
    const d = document.querySelector('.lesson-dock'),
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
  ck(avoid.px > 212 && avoid.overlap === 0, '播放器几何变化后胶囊动态避让仍不遮挡', avoid);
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
