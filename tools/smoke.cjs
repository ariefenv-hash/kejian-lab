// 端到端冒烟测试：主菜单 → 课时页，在真实浏览器里验证（无 3D 依赖）
// 用法：先起静态服务器，再 node tools/smoke.cjs [baseURL]；可设 CHROME_PATH
const { chromium } = require('playwright');

(async () => {
  const BASE = process.argv[2] || 'http://127.0.0.1:8765';
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || '/usr/local/bin/chromium',
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('response', r => { if (r.status() >= 400) errs.push('http ' + r.status() + ': ' + r.url()); });

  // ---- 主菜单 ----
  await page.goto(BASE + '/', { waitUntil: 'load' });
  await page.waitForTimeout(300);
  const home = await page.evaluate(() => ({
    title: document.title,
    stats: [...document.querySelectorAll('.h-stat')].map(e => e.textContent.trim()),
    feats: document.querySelectorAll('.h-feat').length,
    chips: document.querySelectorAll('.h-chip').length,
    cards: document.querySelectorAll('.h-card').length,
    firstHref: document.querySelector('.h-card')?.getAttribute('href'),
  }));
  await page.fill('#hSearch', '渡河');
  const searchHit = await page.locator('.h-card').count();
  await page.fill('#hSearch', '');
  await page.locator('.h-chip', { hasText: '渡河' }).click();
  const chipHit = await page.locator('.h-card').count();
  await page.locator('.h-chip', { hasText: '渡河' }).click();
  await page.screenshot({ path: __dirname + '/preview-home.png' });

  // ---- 进入课时 ----
  await page.locator('.h-card').first().click();
  await page.waitForLoadState('load');
  await page.waitForTimeout(1000);
  const lesson = await page.evaluate(() => ({
    url: location.pathname,
    title: document.title,
    app: !!document.querySelector('#app'),
    tabs: [...document.querySelectorAll('#tabs .tab')].map(b => b.textContent.trim()),
    canvas: (() => { const c = document.querySelector('#cv'); return c ? [c.width, c.height] : null; })(),
    teachLayer: !!document.querySelector('#jx'),
    no3d: document.documentElement.classList.contains('no3d'),
    three: typeof window.THREE,
    jxFields: window.__JX && Object.keys(window.__JX).length,
  }));
  await page.screenshot({ path: __dirname + '/preview-lesson.png' });

  console.log(JSON.stringify({ home, searchHit, chipHit, lesson }, null, 2));
  console.log('errors:', errs.length ? errs : 'none');
  await browser.close();
  const okFlow = home.cards > 0 && searchHit === 1 && chipHit === 1 && lesson.app && lesson.teachLayer && lesson.three === 'undefined';
  process.exit(errs.length || !okFlow ? 1 : 0);
})();
