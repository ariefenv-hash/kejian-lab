/**
 * 端到端冒烟（真 Chrome + Playwright）：首页 → 课时 2D/3D → 练习 → 外观 → 关于。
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

  // 1. 首页
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(600);
  const home = await page.evaluate(() => ({
    title: document.title,
    cards: document.querySelectorAll('.card').length,
    chips: document.querySelectorAll('.chip').length,
    stats: [...document.querySelectorAll('.hero-stats span')].map(e => e.textContent.trim()),
  }));
  ck(home.cards === 1, '首页 1 张课时卡', JSON.stringify(home));
  ck(home.chips >= 6, '首页标签 chips 由 manifest 派生', String(home.chips));
  await page.fill('#hSearch', '渡河');
  ck(await page.locator('.card').count() === 1, '搜索命中');
  await page.fill('#hSearch', '');
  await page.locator('.chip', { hasText: '矢量合成' }).click();
  ck(await page.locator('.card').count() === 1, '标签筛选命中');
  await page.locator('[data-chip="all"]').click();

  // 2. 课时页：六环节 + 2D 示意
  await page.locator('[data-act="open-lesson"]').first().click();
  await page.waitForTimeout(900);
  const lesson = await page.evaluate(() => ({
    hash: location.hash,
    stage: document.querySelector('.lesson')?.getAttribute('data-stage'),
    tabs: document.querySelectorAll('[data-flow-tab]').length,
    canvas: !!document.querySelector('canvas.lab-canvas'),
    scene: document.querySelector('.lab-canvas')?.getAttribute('data-scene'),
    ranges: document.querySelectorAll('input[type="range"]').length,
    handles: document.querySelectorAll('[data-expressive-handle], .expressive-handle').length,
  }));
  ck(lesson.hash.includes('5.2-motion-composition'), '进入课时路由', lesson.hash);
  ck(lesson.tabs === 6, '六环节 tabs', String(lesson.tabs));
  ck(lesson.canvas && lesson.scene === 'wax', '2D 示意画布就绪', JSON.stringify(lesson));
  ck(lesson.ranges === 0, '无浏览器原生 range（实验田竖柄）', String(lesson.ranges));

  const sliderGeo = await page.evaluate(() => {
    const el = document.querySelector('.ctrl-sliders [class*="z-30"]');
    if (!el) return null;
    const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) };
  });
  ck(sliderGeo && sliderGeo.w <= 6 && sliderGeo.h >= 20, '竖柄（4px 宽 × 高手柄，非原生圆点）', JSON.stringify(sliderGeo));

  // 3. 3D 虚拟实验：必须真的加载并渲染（不是降级）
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

  // 切回 2D，换场景
  await page.locator('[role="switch"]').first().click();
  await page.locator('[data-act="switch-scene"]').click();
  await page.waitForTimeout(500);
  ck(await page.locator('.lab-canvas').getAttribute('data-scene') === 'river', '切到渡河模型');
  await page.screenshot({ path: path.join(__dirname, '..', 'docs', 'preview-home.png'), fullPage: true });

  // 4. 探究滑块可拖动
  const before = await page.locator('[data-act="toggle-play"]').innerText();
  await page.locator('[data-act="toggle-play"]').click();
  const after = await page.locator('[data-act="toggle-play"]').innerText();
  ck(before !== after, '播放/暂停可切换', `${before}→${after}`);

  // 5. 课堂练习
  await page.locator('[data-flow-tab="5"]').click();
  await page.waitForTimeout(400);
  ck(await page.locator('[data-quiz]').count() === 3, '3 道分层练习');
  await page.locator('[data-act="quiz-0-1"]').click();
  await page.waitForTimeout(300);
  ck((await page.locator('[data-quiz-result="0"]').innerText()).includes('答对了'), '练习题即时反馈');

  // 6. 外观：10 方案 + 明暗
  await page.locator('[data-act="to-appearance"]').click();
  await page.waitForTimeout(400);
  ck(await page.locator('[data-variant]').count() === 10, '10 套色彩方案');
  const lightPrimary = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--m3-primary').trim());
  await page.locator('[role="switch"]').first().click();
  await page.waitForTimeout(400);
  const dark = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, primary: getComputedStyle(document.documentElement).getPropertyValue('--m3-primary').trim() }));
  ck(dark.theme === 'dark' && dark.primary !== lightPrimary, '深色切换且取色重算', JSON.stringify({ lightPrimary, dark }));
  await page.locator('[role="switch"]').first().click();

  // 7. 关于页：版权处置与 3D 口径
  await page.locator('[data-act="to-about"]').click();
  await page.waitForTimeout(400);
  const about = await page.locator('.about').innerText();
  ck(about.includes('Google') && about.includes('版权处置'), '致谢前置与版权处置说明');
  ck(about.includes('加载不了') && about.includes('实物实验'), '3D 口径澄清：替代的是实物实验');

  // 8. 移动端零横向溢出
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-act="to-home"]').click();
  await page.waitForTimeout(400);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ck(overflow <= 1, '390px 零横向溢出', String(overflow));

  console.log(JSON.stringify({ home, lesson, three, checks: checks.length, failed: checks.filter(c => !c.ok).map(c => c.name) }, null, 2));
  console.log('errors:', errs.length ? errs : 'none');
  await browser.close();
  process.exit(errs.length || checks.some(c => !c.ok) ? 1 : 0);
})();
