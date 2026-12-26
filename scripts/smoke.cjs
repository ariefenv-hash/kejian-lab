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
  await page.screenshot({ path: path.join(__dirname, '..', 'docs', 'preview-home.png'), fullPage: true });

  const before = await page.locator('[data-act="toggle-play"]').innerText();
  await page.locator('[data-act="toggle-play"]').click();
  const after = await page.locator('[data-act="toggle-play"]').innerText();
  ck(before !== after, '播放/暂停可切换', `${before}→${after}`);

  await page.locator('[data-flow-tab="5"]').click();
  await page.waitForTimeout(400);
  ck(await page.locator('[data-quiz]').count() === 3, '课时 A 3 道分层练习');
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
  ck(await page.locator('[data-quiz]').count() === 12, '专题 12 道分层练习');
  await page.locator('[data-act="quiz-2-1"]').click();
  await page.waitForTimeout(300);
  ck((await page.locator('[data-quiz-result="2"]').innerText()).includes('答对了'), '专题练习即时反馈');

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

  console.log(JSON.stringify({ home, lesson, three, topic, topic3d, sState, hint: hint.visible, checks: checks.length, failed: checks.filter(c => !c.ok).map(c => c.name) }, null, 2));
  console.log('errors:', errs.length ? errs : 'none');
  await browser.close();
  process.exit(errs.length || checks.some(c => !c.ok) ? 1 : 0);
})();
