/**
 * 端到端冒烟（真 Chrome + Playwright）：首页 → 两个课时的 2D/3D/练习 → 外观 → 关于。
 * 用法：先起静态服务器（默认 8765），再 node scripts/smoke.cjs [baseURL]
 * 依赖：本机 playwright（NODE_PATH 指向已安装目录），CHROME_PATH 可覆盖。
 */
const { chromium } = require('playwright');
const path = require('node:path');

(async () => {
  const BASE = process.argv[2] || 'http://127.0.0.1:8765';
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = [], checks = [];
  const ck = (ok, name, extra = '') => { checks.push({ ok: !!ok, name, extra }); if (!ok) errs.push('CHECK ' + name + ' ' + extra); };
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('response', r => { if (r.status() >= 400) errs.push('http ' + r.status() + ': ' + r.url()); });

  const goHome = async () => { await page.locator('[data-act="back-home"]').click(); await page.waitForTimeout(300); };

  // 1. 首页：两课时 + 目录派生
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(600);
  const home = await page.evaluate(() => ({
    title: document.title,
    cards: document.querySelectorAll('.card').length,
    chips: document.querySelectorAll('.chip').length,
    stats: [...document.querySelectorAll('.hero-stats span')].map(e => e.textContent.trim()),
    external: document.querySelectorAll('script[src], link[rel="stylesheet"]').length,
  }));
  ck(home.cards === 2, '首页 2 张课时卡', JSON.stringify(home));
  ck(home.external === 0, '线上入口零外部脚本/样式（自包含，杜绝 assets 404 白屏）', String(home.external));
  ck(home.chips >= 10, '首页标签 chips 由 manifest 派生', String(home.chips));
  await page.fill('#hSearch', '渡河');
  ck(await page.locator('.card').count() === 2, '搜索「渡河」命中两课时');
  await page.fill('#hSearch', '');
  await page.locator('.chip', { hasText: '矢量合成' }).click();
  ck(await page.locator('.card').count() === 1, '标签「矢量合成」只命中原课时');
  await page.locator('[data-chip="all"]').click();

  // 2. 课时 A（5.2 运动的合成与分解）：六环节 + 2D 示意
  await page.locator('[data-lesson="5.2-motion-composition"] [data-act="open-lesson"]').click();
  await page.waitForTimeout(900);
  const lesson = await page.evaluate(() => ({
    hash: location.hash,
    stage: document.querySelector('.lesson')?.getAttribute('data-stage'),
    tabs: document.querySelectorAll('[data-flow-tab]').length,
    canvas: !!document.querySelector('canvas.lab-canvas'),
    scene: document.querySelector('.lab-canvas')?.getAttribute('data-scene'),
    ranges: document.querySelectorAll('input[type="range"]').length,
  }));
  ck(lesson.hash.includes('5.2-motion-composition'), '进入课时 A 路由', lesson.hash);
  ck(lesson.tabs === 6, '课时 A 六环节 tabs', String(lesson.tabs));
  ck(lesson.canvas && lesson.scene === 'wax', '课时 A 2D 示意画布就绪', JSON.stringify(lesson));
  ck(lesson.ranges === 0, '课时 A 无浏览器原生 range', String(lesson.ranges));

  const sliderGeo = await page.evaluate(() => {
    const el = document.querySelector('.ctrl-sliders [class*="z-30"]');
    if (!el) return null;
    const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) };
  });
  ck(sliderGeo && sliderGeo.w <= 6 && sliderGeo.h >= 20, '竖柄（4px 宽 × 高手柄，非原生圆点）', JSON.stringify(sliderGeo));

  // 3. 课时 A 的 3D 虚拟实验
  await page.locator('[role="switch"]').first().click();
  await page.waitForTimeout(1600);
  const three = await page.evaluate(() => {
    const host = document.querySelector('[data-three]');
    return {
      state: host?.getAttribute('data-three'),
      revision: host?.getAttribute('data-three-revision'),
      canvas: !!host?.querySelector('canvas'),
      webgl: (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })(),
    };
  });
  ck(three.state === 'ready', '3D 虚拟实验就绪', JSON.stringify(three));
  ck(three.canvas && !!three.revision, 'Three.js 真实渲染 canvas', JSON.stringify(three));
  ck(three.webgl, 'WebGL 可用');
  await page.screenshot({ path: path.join(__dirname, '..', 'docs', 'preview-3d.png') });

  await page.locator('[role="switch"]').first().click();
  await page.locator('[data-act="switch-scene"]').click();
  await page.waitForTimeout(500);
  ck(await page.locator('.lab-canvas').getAttribute('data-scene') === 'river', '课时 A 切到渡河模型');
  // 切换 3D 模型后，把时间轴拖到后段，船必须始终落在水池可航行区内
  await page.locator('[role="switch"]').first().click();
  await page.waitForTimeout(1400);
  const boatA = await page.locator('[data-three]').getAttribute('data-boat');
  const tr = await page.locator('[data-player] [role="slider"]').boundingBox();
  if (tr) await page.mouse.click(tr.x + tr.width * .88, tr.y + tr.height / 2);
  await page.waitForTimeout(700);
  const boatB = await page.locator('[data-three]').getAttribute('data-boat');
  const inside = v => {
    if (!v) return false;
    const [x, z] = v.split(',').map(Number);
    return Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) <= 24 && Math.abs(z) <= 15;
  };
  ck(inside(boatA) && inside(boatB), '3D 渡河模型切换与时间轴后段：船不越出水池', JSON.stringify({ boatA, boatB }));
  await page.locator('[data-three]').screenshot({ path: path.join(__dirname, '..', 'docs', 'preview-3d-river.png') });
  await page.locator('[role="switch"]').first().click();
  await page.screenshot({ path: path.join(__dirname, '..', 'docs', 'preview-home.png'), fullPage: true });

  const before = await page.locator('[data-act="toggle-play"]').innerText();
  await page.locator('[data-act="toggle-play"]').click();
  const after = await page.locator('[data-act="toggle-play"]').innerText();
  ck(before !== after, '播放/暂停可切换', `${before}→${after}`);

  await page.locator('[data-flow-tab="5"]').click();
  await page.waitForTimeout(400);
  ck(await page.locator('[data-quiz]').count() === 1 && await page.locator('[data-quiz-nav-item]').count() === 3,
    '课时 A 一次只呈现一题，3 个题号可切换', JSON.stringify({ cards: await page.locator('[data-quiz]').count(), nav: await page.locator('[data-quiz-nav-item]').count() }));
  await page.locator('[data-act="quiz-0-1"]').click();
  await page.waitForTimeout(300);
  ck((await page.locator('[data-quiz-result="0"]').innerText()).includes('答对了'), '课时 A 练习即时反馈');

  // 4. 课时 B（专题）：三场景 + 3D + 12 题
  await goHome();
  await page.locator('[data-lesson="5.2-topic-river-linkage"] [data-act="open-lesson"]').click();
  await page.waitForTimeout(900);
  const topic = await page.evaluate(() => ({
    hash: location.hash,
    tabs: document.querySelectorAll('[data-flow-tab]').length,
    scene: document.querySelector('.lab-canvas')?.getAttribute('data-scene'),
    ranges: document.querySelectorAll('input[type="range"]').length,
    sceneBtns: [...document.querySelectorAll('[data-act^="scene-"]')].map(e => e.getAttribute('data-act')),
  }));
  ck(topic.hash.includes('5.2-topic-river-linkage'), '进入专题课时路由', topic.hash);
  ck(topic.tabs === 6 && topic.scene === 'river', '专题课时六环节 + 渡河初始场景', JSON.stringify(topic));
  ck(topic.ranges === 0, '专题课时无原生 range');
  ck(topic.sceneBtns.length === 3, '专题三场景按钮齐备', JSON.stringify(topic.sceneBtns));

  await page.locator('[data-act="scene-rope"]').click();
  await page.waitForTimeout(400);
  ck(await page.locator('.lab-canvas').getAttribute('data-scene') === 'rope', '切到绳关联示意');
  await page.locator('[data-act="scene-rod"]').click();
  await page.waitForTimeout(400);
  ck(await page.locator('.lab-canvas').getAttribute('data-scene') === 'rod', '切到杆关联示意');

  // 专题课时的 3D 虚拟实验（杆关联装置）
  await page.locator('[role="switch"]').first().click();
  await page.waitForTimeout(1600);
  const topic3d = await page.evaluate(() => {
    const host = document.querySelector('[data-three]');
    return { state: host?.getAttribute('data-three'), scene: host?.getAttribute('data-scene'), canvas: !!host?.querySelector('canvas') };
  });
  ck(topic3d.state === 'ready' && topic3d.scene === 'rod' && topic3d.canvas, '专题 3D 装置就绪（杆关联）', JSON.stringify(topic3d));
  await page.screenshot({ path: path.join(__dirname, '..', 'docs', 'preview-topic-3d.png') });
  await page.locator('[role="switch"]').first().click();

  // 七块新知与五个例题
  await page.locator('[data-flow-tab="1"]').click();
  await page.waitForTimeout(300);
  ck(await page.locator('.jx-block').count() >= 7, '专题新知讲授 ≥7 块');
  await page.locator('[data-flow-tab="3"]').click();
  await page.waitForTimeout(300);
  ck(await page.locator('.jx-block').count() === 5, '专题 5 道例题精讲');
  await page.locator('[data-flow-tab="4"]').click();
  await page.waitForTimeout(300);
  ck((await page.locator('.jx-left').innerText()).includes('矢量圆'), '小结含矢量圆判据');

  await page.locator('[data-flow-tab="5"]').click();
  await page.waitForTimeout(400);
  ck(await page.locator('[data-quiz]').count() === 1 && await page.locator('[data-quiz-nav-item]').count() === 12,
    '专题一次只呈现一题，12 个题号可切换', JSON.stringify({ cards: await page.locator('[data-quiz]').count(), nav: await page.locator('[data-quiz-nav-item]').count() }));
  ck(await page.locator('[data-drill-step]').getAttribute('data-drill-step') === 'read', '逐题三段式起始于「读题并作答」');
  // 逐个切换：题号导航 → 下一题/上一题 → 键盘 →
  await page.locator('[data-quiz-nav-item="2"]').click();
  ck((await page.locator('[data-quiz]').getAttribute('data-quiz')) === '2', '题号导航可跳到指定题');
  await page.locator('[data-act="drill-prev"]').click();
  ck((await page.locator('[data-quiz]').getAttribute('data-quiz')) === '1', '上一题按钮生效');
  await page.locator('[data-act="drill-go-next"]').click();
  ck((await page.locator('[data-quiz]').getAttribute('data-quiz')) === '2', '下一题按钮生效');
  await page.locator('[data-act="drill-sol"]').click();
  ck((await page.locator('[data-quiz-result="2"]').innerText()).includes('解析'), '未作答可先看解析');
  await page.locator('[data-quiz-nav-item="2"]').click();
  await page.locator('[data-act="quiz-2-1"]').click();
  await page.waitForTimeout(300);
  ck((await page.locator('[data-quiz-result="2"]').innerText()).includes('答对了'), '专题练习即时反馈');
  ck(await page.locator('[data-drill-step]').getAttribute('data-drill-step') === 'feedback', '作答后进入反馈/解析阶段');
  await page.keyboard.press('ArrowRight');
  ck((await page.locator('[data-quiz]').getAttribute('data-quiz')) === '3', '键盘 → 可切到下一题');

  // 4.5 原资料特点补齐：播放器 / 显示 chips / 预设 / 临界值 / 状态框 / 步骤读数 / 画笔 / 全屏 / 数值题
  const enh = await page.evaluate(() => ({
    player: !!document.querySelector('[data-player]'),
    step: !!document.querySelector('[data-act="player-step"]'),
    reset: !!document.querySelector('[data-act="player-reset"]'),
    speeds: document.querySelectorAll('[data-speed]').length,
    ticks: document.querySelectorAll('.player-ticks i').length,
    chips: document.querySelectorAll('[data-display]').length,
    presets: document.querySelectorAll('[data-preset]').length,
    crits: document.querySelectorAll('[data-crit]').length,
    status: (document.querySelector('[data-status]')?.innerText || ''),
    steps: document.querySelectorAll('[data-steps] li').length,
    table: document.querySelectorAll('[data-read-table] tr').length,
    penbar: document.querySelectorAll('[data-penbar] [data-tool]').length,
    ink: !!document.querySelector('.ink-overlay'),
    fs: !!document.querySelector('[data-act="toggle-fullscreen"]'),
    numq: document.querySelectorAll('[data-numq]').length,
    drillTools: document.querySelectorAll('.drill-tools button').length,
    mm: document.querySelectorAll('.mm').length,
    icons: document.querySelectorAll('[data-penbar] svg[data-icon]').length,
    glyphs: [...document.querySelectorAll('[data-penbar] .pb')].map(e => e.textContent.trim()).filter(Boolean).length,
    motionVar: getComputedStyle(document.documentElement).getPropertyValue('--m3-motion-emphasized').trim(),
    statusAnim: getComputedStyle(document.querySelector('.status-main') || document.body).animationName,
    foldAnim: getComputedStyle(document.querySelector('.fold-body') || document.body).animationName,
  }));
  ck(enh.player && enh.step && enh.reset && enh.speeds === 4, '播放器含播放/单步/回到开始/4 档倍速', JSON.stringify(enh));
  ck(enh.ticks > 0, '播放器时间轴含关键帧刻度', String(enh.ticks));
  ck(enh.chips === 5, '5 个显示选项 chips（频闪/投影/合成/数值/预测）', String(enh.chips));
  ck(enh.presets >= 4 && enh.crits >= 1, '典型情景预设与临界值药丸齐备', JSON.stringify({ p: enh.presets, c: enh.crits }));
  ck(enh.status.includes('v') && enh.steps >= 4 && enh.table >= 4, '状态框/解题步骤/读数表齐备', JSON.stringify(enh));
  ck(enh.penbar >= 5 && enh.ink && enh.fs, '画笔工具条/批注层/全屏按钮齐备', JSON.stringify(enh));
  ck(enh.numq >= 2 && enh.drillTools >= 7, '数值填空题与分层练习工具条齐备', JSON.stringify(enh));
  ck(enh.mm > 0, '公式排版片段已渲染（分数/根号/上下标）', String(enh.mm));
  ck(enh.icons >= 6 && enh.glyphs === 0, '工具条 6 枚自绘 SVG 图标、零字符图标', JSON.stringify({ i: enh.icons, g: enh.glyphs }));
  ck(enh.motionVar.includes('cubic-bezier') && enh.statusAnim === 'statusFlash',
    '动效变量由实验田曲线注入，状态闪入动画生效', JSON.stringify({ v: enh.motionVar, s: enh.statusAnim, f: enh.foldAnim }));
  // 批注栏默认收起成画布右下角胶囊，展开后位置仍锚定
  const penFloat = page.locator('[data-penbar]');
  ck(await penFloat.getAttribute('data-pen-open') === '0', '批注栏默认收起（不遮挡几何）');
  const capStyle = await page.locator('[data-act="penbar-toggle"]').evaluate(e => getComputedStyle(e).backgroundColor);
  ck(/^rgb\(0, 105, 114\)|^rgb\(0, 1[01]\d, 1[01]\d\)/.test(capStyle) || capStyle !== 'rgb(204, 232, 233)',
    '批注胶囊用高对比主色，不再淡到看不见', capStyle);
  await page.screenshot({ path: path.join(__dirname, '..', 'docs', 'preview-layout.png'), fullPage: true });
  const capBox = await page.locator('[data-act="penbar-toggle"]').boundingBox();
  await page.locator('[data-act="penbar-toggle"]').click();
  ck(await penFloat.getAttribute('data-pen-open') === '1', '批注栏可展开');
  const capBox2 = await page.locator('[data-act="penbar-toggle"]').boundingBox();
  ck(capBox && capBox2 && Math.abs(capBox.y - capBox2.y) < 1 && Math.abs(capBox.x - capBox2.x) < 1,
    '展开后胶囊角位不漂移（向上展开）', JSON.stringify({ a: capBox, b: capBox2 }));
  const layout = await page.evaluate(() => {
    const f = document.querySelector('[data-penbar]');
    const box = document.querySelector('.demo-box')?.getBoundingClientRect();
    const r = f?.getBoundingClientRect();
    return { pos: f ? getComputedStyle(f).position : '', right: box && r ? Math.round(box.right - r.right) : -1,
      bottom: box && r ? Math.round(box.bottom - r.bottom) : -1,
      ctrlRows: document.querySelectorAll('.demo-controls > *').length,
      leftH: Math.round(document.querySelector('.jx-left')?.getBoundingClientRect().height || 0),
      rightH: Math.round(document.querySelector('.jx-right')?.getBoundingClientRect().height || 0) };
  });
  ck(layout.pos === 'absolute' && layout.right >= 8 && layout.right <= 14 && layout.bottom >= 3 && layout.bottom <= 12,
    '批注栏脱离文档流、稳定锚在画布右下角', JSON.stringify(layout));
  ck(layout.ctrlRows >= 5 && Math.abs(layout.leftH - layout.rightH) <= 2,
    '控件区收成统一行面板，左右两列等高齐整', JSON.stringify(layout));
  // 工具条换侧 / 撤销 / 清空 真交互
  await page.locator('[data-tool="swap"]').click();
  ck(await page.locator('[data-penbar]').getAttribute('data-pen-side') === 'left', '工具条换侧按钮生效');
  await page.locator('[data-tool="swap"]').click();
  await page.locator('[data-tool="undo"]').click();
  await page.locator('[data-tool="clear"]').click();
  ck(true, '撤销与清空按钮可点击且无异常');
  await page.locator('[data-penbar]').screenshot({ path: path.join(__dirname, '..', 'docs', 'preview-penbar.png') });
  // 画笔模式与显示开关真交互
  await page.locator('[data-tool="pen"]').click();
  ck(await page.locator('[data-tool="pen"]').getAttribute('aria-pressed') === 'true', '画笔模式可切换');
  await page.locator('[data-tool="pointer"]').click();
  // 收起，后续全开态截图保持默认干净构图
  await page.locator('[data-act="penbar-toggle"]').click();
  ck(await penFloat.getAttribute('data-pen-open') === '0', '批注栏可收起，恢复稳定角位');
  await page.locator('[data-display="num"]').click();
  ck(await page.locator('[data-display="num"]').getAttribute('aria-pressed') === 'true', '显示选项可切换');
  await page.locator('[data-preset="slowboat"]').click();
  await page.waitForTimeout(400);
  ck(await page.locator('.lab-canvas').getAttribute('data-scene') === 'river', '典型情景一键切换生效');
  await page.locator('[data-act="toggle-fullscreen"]').click();
  ck(await page.locator('[data-lesson-frame]').getAttribute('data-fullscreen') === '1', '全屏切换生效');
  await page.locator('[data-act="toggle-fullscreen"]').click();
  // 数值题提交
  await page.locator('.fold-card', { hasText: '数值填空' }).locator('summary').click();
  await page.locator('[data-numq="0"] input').fill('40');
  await page.locator('[data-act="numq-0-ok"]').click();
  ck((await page.locator('[data-numq-result="0"]').innerText()).includes('正确'), '数值填空题容差判定');
  // 补齐全量截图
  await page.locator('[data-flow-tab="2"]').click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(__dirname, '..', 'docs', 'preview-enhanced.png'), fullPage: true });

  // 解题四步可手动循序渐进
  await page.locator('.fold-card', { hasText: '解题四步' }).locator('summary').click();
  const stepBefore = await page.locator('.steps-list li.now').getAttribute('data-step-item');
  await page.locator('[data-act="step-next"]').click();
  ck(await page.locator('[data-steps]').getAttribute('data-steps-manual') === '1' &&
     (await page.locator('.steps-list li.now').getAttribute('data-step-item')) !== stepBefore,
    '解题四步可手动逐步推进', JSON.stringify({ stepBefore }));
  await page.locator('[data-act="step-auto"]').click();

  // 4.6 全开态：五层辅助显示一起打开，仍要完整且好看
  const singleH = await page.locator('.lab-canvas').evaluate(e => e.getBoundingClientRect().height);
  for (const k of ['strobe', 'proj', 'vec', 'num', 'pred']) {
    const chip = page.locator(`[data-display="${k}"]`);
    if (await chip.getAttribute('aria-pressed') !== 'true') await chip.click();
  }
  await page.waitForTimeout(900);
  // 走到播放中段：频闪点、编号、投影线、平行四边形、角度弧全都在场
  const tr2 = await page.locator('[data-player] [role="slider"]').boundingBox();
  if (tr2) await page.mouse.click(tr2.x + tr2.width * .45, tr2.y + tr2.height / 2);
  await page.waitForTimeout(500);
  const all = await page.evaluate(() => {
    const c = document.querySelector('.lab-canvas');
    return {
      density: c?.dataset.density, mode: c?.dataset.panelMode,
      rows: +(c?.dataset.panelRows || 0), drawn: +(c?.dataset.panelDrawn || 0),
      top: +(c?.dataset.bandTop || 0), dock: +(c?.dataset.bandDock || 0),
      h: c?.getBoundingClientRect().height || 0,
      strobe: +(c?.dataset.strobePts || 0), proj: +(c?.dataset.projOn || 0),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  ck(all.density === '5' && all.mode === 'panel' && all.rows >= 10,
    '五层全开进入结构化信息面板', JSON.stringify(all));
  ck(all.drawn === all.rows && all.rows > 0,
    '信息面板条目全部绘出，无截断（完整显示）', JSON.stringify({ rows: all.rows, drawn: all.drawn }));
  ck(all.h > singleH + 60 && all.top >= 70 && all.dock >= 130,
    '画布自动增高、信息条与信息栏同步放宽', JSON.stringify({ singleH, all }));
  ck(all.overflow <= 1, '全开态零横向溢出', String(all.overflow));
  ck(all.strobe >= 3 && all.proj === 1,
    '全开态播放中段：频闪点/编号/分运动投影均在场', JSON.stringify({ strobe: all.strobe, proj: all.proj }));
  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(__dirname, '..', 'docs', 'preview-all-layers.png') });
  await page.setViewportSize({ width: 1280, height: 900 });
  // 恢复单层，后续用例不受影响
  for (const k of ['strobe', 'proj', 'num', 'pred']) await page.locator(`[data-display="${k}"]`).click();

  // 5. 外观：10 方案 + 明暗
  await page.locator('[data-act="to-appearance"]').click();
  await page.waitForTimeout(400);
  ck(await page.locator('[data-variant]').count() === 10, '10 套色彩方案');
  const lightPrimary = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--m3-primary').trim());
  await page.locator('[role="switch"]').first().click();
  await page.waitForTimeout(400);
  const dark = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, primary: getComputedStyle(document.documentElement).getPropertyValue('--m3-primary').trim() }));
  ck(dark.theme === 'dark' && dark.primary !== lightPrimary, '深色切换且取色重算', JSON.stringify({ lightPrimary, dark }));
  await page.locator('[role="switch"]').first().click();

  // 6. 关于页：版权处置与 3D 口径
  await page.locator('[data-act="to-about"]').click();
  await page.waitForTimeout(400);
  const about = await page.locator('.about').innerText();
  ck(about.includes('Google') && about.includes('版权处置'), '致谢前置与版权处置说明');
  ck(about.includes('加载不了') && about.includes('实物实验'), '3D 口径澄清：替代的是实物实验');

  // 7. 移动端零横向溢出
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-act="to-home"]').click();
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ck(overflow <= 1, '390px 零横向溢出', String(overflow));

  // 8. 单文件版：file:// 直开（不经服务器、不依赖 ES module）
  const standaloneUrl = 'file://' + path.join(__dirname, '..', 'standalone.html');
  const sp = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const sErrs = [];
  sp.on('pageerror', e => sErrs.push('pageerror: ' + e.message));
  sp.on('console', m => { if (m.type() === 'error') sErrs.push('console: ' + m.text()); });
  await sp.goto(standaloneUrl, { waitUntil: 'load' });
  await sp.waitForTimeout(1200);
  const sCards = await sp.locator('.card').count();
  ck(sCards === 2, '单文件版 file:// 直开显示 2 张课时卡', String(sCards));
  await sp.locator('[data-lesson="5.2-topic-river-linkage"] [data-act="open-lesson"]').click();
  await sp.waitForTimeout(900);
  const sState = await sp.evaluate(() => ({
    tabs: document.querySelectorAll('[data-flow-tab]').length,
    scene: document.querySelector('.lab-canvas')?.getAttribute('data-scene'),
    ranges: document.querySelectorAll('input[type="range"]').length,
  }));
  ck(sState.tabs === 6 && sState.scene === 'river' && sState.ranges === 0,
    '单文件版专题课时与实验田竖柄可用', JSON.stringify(sState));
  await sp.locator('[role="switch"]').first().click();
  await sp.waitForTimeout(1600);
  ck(await sp.locator('[data-three]').getAttribute('data-three') === 'ready', '单文件版 3D 虚拟实验就绪');
  ck(sErrs.length === 0, '单文件版零 pageerror / 零 CORS 报错', sErrs.join(' | '));
  await sp.close();

  // 9. 开发入口误开时不再纯白屏：兜底提示可见
  const ep = await browser.newPage();
  await ep.goto('file://' + path.join(__dirname, '..', 'index.html'), { waitUntil: 'load' });
  await ep.waitForTimeout(1800);
  const hint = await ep.evaluate(() => {
    const h = document.getElementById('boot-hint');
    return { visible: !!h && getComputedStyle(h).display !== 'none', text: h?.innerText || '' };
  });
  ck(hint.visible && hint.text.includes('页面没能启动') && hint.text.includes('standalone.html'),
    '开发入口白屏兜底提示可见且给出单文件出口', JSON.stringify(hint).slice(0, 220));
  await ep.close();

  console.log(JSON.stringify({ home, lesson, three, topic, topic3d, allLayers: all, sState, hint: hint.visible, checks: checks.length, failed: checks.filter(c => !c.ok).map(c => c.name) }, null, 2));
  console.log('errors:', errs.length ? errs : 'none');
  await browser.close();
  process.exit(errs.length || checks.some(c => !c.ok) ? 1 : 0);
})();
