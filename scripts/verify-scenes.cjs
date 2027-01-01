/**
 * 演示模型矩阵巡检（真 Chrome + Playwright）
 *
 * 目的：以后每加一个物理演示模型，不需要手工逐个截图确认「显示无虞」。
 * 只要它在 sceneContract.ts 注册，这里就自动按
 *   场景 × 参数两端 × 五层全开 × 2D/3D × 明暗 × 视口
 * 逐格跑，并用渲染层暴露的自检数据核对：
 *   - 3D 主体是否落在契约声明的世界边界内（inside=1）
 *   - 全开态信息面板条目是否全部绘出（drawn=rows）
 *   - 五层元素是否都在场、注册清单是否完整
 *   - 零横向溢出 / 零 pageerror / 零 HTTP≥400
 * 结果写 docs/verify-scenes.json；任一格失败即退出 1，CI 会红。
 *
 * 用法：先起静态服务器，再 node scripts/verify-scenes.cjs [baseURL]
 */
const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs');

const BASE = process.argv[2] || 'http://127.0.0.1:8765';
const ROOT = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const cases = [], failed = [], pageErrors = [], badHttp = [];
// 旧四场景契约（wax/river/rope/rod）只适用于矢量演示课时；
// 第 5.3 节走实验方案契约，由 verify-projectile.cjs 单独矩阵巡检。
const vectorLessons = manifest.lessons.filter(l => l.demo !== 'experiment');

const ck = (ok, label, detail = {}) => {
  cases.push({ ok: !!ok, label, detail });
  if (!ok) failed.push({ label, detail });
};

const readCanvas = page => page.evaluate(() => {
  const c = document.querySelector('.lab-canvas');
  const d = c?.dataset || {};
  const els = (d.elements || '').split(',').map(Number);
  return {
    scene: d.scene || c?.getAttribute('data-scene') || '',
    density: +(d.density || 0), mode: d.panelMode || '',
    rows: +(d.panelRows || 0), drawn: +(d.panelDrawn || 0),
    top: +(d.bandTop || 0), dock: +(d.bandDock || 0),
    elements: els, contract: d.contract || '', principle: d.principle || '',
    strobe: +(d.strobePts || 0), proj: +(d.projOn || 0),
    h: c?.getBoundingClientRect().height || 0,
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  };
});

const read3D = page => page.evaluate(() => {
  const h = document.querySelector('[data-three]');
  const d = h?.dataset || {};
  const [ax, az] = (d.actor || '').split(',').map(Number);
  const [bx, bz, ar] = (d.bounds || '').split(',').map(Number);
  return { state: h?.getAttribute('data-three'), scene: d.scene || '',
    actor: [ax, az], bounds: [bx, bz, ar], inside: d.inside || '0',
    revision: h?.getAttribute('data-three-revision') || '' };
});

/** 收集该课时真正可达的场景：scene-<id> 按钮 + switch-scene 轮换可达态。 */
async function availableScenes(page) {
  const ids = await page.$$eval('[data-act^="scene-"]',
    els => els.map(e => e.getAttribute('data-act').slice(6)));
  const set = new Set(ids);
  const sw = page.locator('[data-act="switch-scene"]');
  if (await sw.count()) {
    for (let i = 0; i < 4; i++) {
      set.add((await readCanvas(page)).scene);
      await sw.click(); await page.waitForTimeout(200);
    }
    set.add((await readCanvas(page)).scene);
  }
  return [...set].filter(Boolean);
}

/** 把某个滑块拖到比例位置（AospExpressiveSlider 是 div[role=slider]，用鼠标点轨道）。 */
async function setSlider(page, locator, frac) {
  const b = await locator.boundingBox();
  if (!b) return false;
  await page.mouse.click(b.x + Math.max(6, b.width * frac), b.y + b.height / 2);
  await page.waitForTimeout(140);
  return true;
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  page.on('pageerror', e => pageErrors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') pageErrors.push('console: ' + m.text()); });
  page.on('response', r => { if (r.status() >= 400) badHttp.push(`${r.status()} ${r.url()}`); });

  const allScenes = new Set(), reachable = new Set();

  for (const lesson of vectorLessons) {
    await page.goto(`${BASE}/#/lesson/${lesson.id}`, { waitUntil: 'load' });
    await page.locator('.lab-canvas').first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(600);

    const initial = await readCanvas(page);
    const contract = initial.contract ? initial.contract.split(',') : [];
    contract.forEach(s => allScenes.add(s));
    ck(contract.length >= 4 && initial.principle.length > 0,
      `${lesson.id} 课时挂载契约清单`, { contract, principle: initial.principle.slice(0, 40) });

    // 五层全开（全开态是最考验「完整显示」的构型）
    for (const k of ['strobe', 'proj', 'vec', 'num', 'pred']) {
      const chip = page.locator(`[data-display="${k}"]`);
      if (await chip.count() && await chip.getAttribute('aria-pressed') !== 'true') await chip.click();
    }
    await page.waitForTimeout(500);

    const sceneIds = await availableScenes(page);
    sceneIds.forEach(s => reachable.add(s));
    ck(sceneIds.length > 0, `${lesson.id} 至少一个可达场景`, { sceneIds });
    for (const sid of sceneIds) {
      // 两种课时约定都兼容：scene-<id> 按钮 / switch-scene 轮换
      const btn = page.locator(`[data-act="scene-${sid}"]`);
      if (await btn.count()) await btn.click();
      else {
        const sw = page.locator('[data-act="switch-scene"]');
        for (let i = 0; i < 4 && (await readCanvas(page)).scene !== sid; i++) {
          if (await sw.count()) await sw.click(); else break;
          await page.waitForTimeout(180);
        }
      }
      await page.waitForTimeout(400);

      const sliders = page.locator('.ctrl-sliders [role="slider"]');
      const n = await sliders.count();
      // 参数两端 + 中点，覆盖极端构型（船慢于水、大偏角、长管…）
      for (const frac of [.05, .95, .5]) {
        for (let i = 0; i < n; i++) await setSlider(page, sliders.nth(i), frac);
        await page.waitForTimeout(220);
        const c = await readCanvas(page);
        const label = `${lesson.id}/${sid}@${frac} 2D全开`;
        ck(c.density === 5 && c.mode === 'panel', `${label} 五层进入面板`, c);
        ck(c.drawn === c.rows && c.rows >= 8, `${label} 面板条目无截断`, { rows: c.rows, drawn: c.drawn });
        ck(c.elements.length === 6 && c.elements[2] === 1 && c.elements[3] === 1 && c.elements[4] === 1,
          `${label} 速度合成/数值/预测均在场`, { elements: c.elements });
        ck(c.top >= 70 && c.dock >= 130 && c.h >= 560, `${label} 分区与画布高度足够`, c);
        ck(c.overflow <= 1, `${label} 零横向溢出`, { overflow: c.overflow });
        ck(c.contract.split(',').length >= 4 && c.principle.length > 0,
          `${label} 契约信息在场`, { contract: c.contract, principle: c.principle.slice(0, 30) });
      }

      // 播放到终点：覆盖「渡河完成」构型，防后半段行程被夹平
      const timeline = page.locator('[data-player] [role="slider"]');
      if (await timeline.count()) await setSlider(page, timeline, .96);
      await page.waitForTimeout(260);
      // 3D 虚拟实验：主体必须落在契约声明的世界边界内
      const sw3 = page.locator('[role="switch"]').first();
      if (await sw3.count()) {
        await sw3.click();
        await page.waitForTimeout(1300);
        const t = await read3D(page);
        const label = `${lesson.id}/${sid} 3D边界`;
        ck(t.state === 'ready' && !!t.revision, `${label} 渲染就绪`, t);
        ck(t.scene === sid, `${label} 场景一致`, { got: t.scene, want: sid });
        ck(t.inside === '1' && t.actor.every(Number.isFinite) && t.bounds.every(Number.isFinite),
          `${label} 主体不越界`, t);
        await sw3.click();
        await page.waitForTimeout(300);
      }
    }
  }

  // 明暗 + 390px 视口：对最后一个课时再跑一轮精简矩阵
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/#/appearance`, { waitUntil: 'load' });
  await page.waitForTimeout(400);
  const darkSw = page.locator('[role="switch"]').first();
  if (await darkSw.count()) await darkSw.click();
  const last = vectorLessons[vectorLessons.length - 1];
  await page.goto(`${BASE}/#/lesson/${last.id}`, { waitUntil: 'load' });
  await page.locator('.lab-canvas').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(700);
  for (const k of ['strobe', 'proj', 'num', 'pred']) {
    const chip = page.locator(`[data-display="${k}"]`);
    if (await chip.count() && await chip.getAttribute('aria-pressed') !== 'true') await chip.click();
  }
  await page.waitForTimeout(500);
  const m = await readCanvas(page);
  ck(m.density === 5 && m.drawn === m.rows && m.rows >= 8,
    '深色/390px 全开态仍完整', m);
  ck(m.overflow <= 1, '深色/390px 零横向溢出', { overflow: m.overflow });

  // ── 朝向映射矩阵（orientation-mapping）──
  // 直行基准 / 等比偏角 / 左右方向 / 2D 与 3D 一致性，逐格核对渲染层自检数据。
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto(`${BASE}/#/lesson/${last.id}`, { waitUntil: 'load' });
  await page.locator('.lab-canvas').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(600);
  const headSlider = page.locator('.ctrl-sliders [role="slider"]').nth(2);
  const BASE2D = -Math.PI / 2, BASE3D = Math.PI / 2;
  let prevSign = 0;
  for (const frac of [.05, .5, .95]) {
    await setSlider(page, headSlider, frac);
    await page.waitForTimeout(240);
    const o = await page.evaluate(() => {
      const c = document.querySelector('.lab-canvas');
      return { heading: +(c.dataset.heading || 0), rot: +(c.dataset.orient2d || 0),
        base: +(c.dataset.orientBase || 0), source: c.dataset.orientSource || '' };
    });
    const d = o.heading * Math.PI / 180;
    ck(o.source === 'heading' && Math.abs(o.base - BASE2D) < .001,
      `朝向@${frac} 契约来源为 heading 且基准 = -π/2`, o);
    ck(Math.abs(o.rot - (o.base - d)) < .001,
      `朝向@${frac} 2D 等比映射 rot = base - δ（gain=1，不压缩）`, { ...o, expect: o.base - d });
    ck(Math.abs(o.heading) <= 80.01, `朝向@${frac} 偏角在契约限幅内`, o);
    if (frac === .5) ck(Math.abs(o.heading) < 1 && Math.abs(o.rot - BASE2D) < .001,
      '直行态：船首正对对岸（竖直），不倾斜', o);
    if (o.heading > 1) ck(o.rot < BASE2D, '正偏角（偏上游/左）→ 船体左倾', o);
    if (o.heading < -1) ck(o.rot > BASE2D, '负偏角（偏下游/右）→ 船体右倾', o);
    prevSign = o.heading;
  }
  // 3D 与 2D 同一偏角、镜像基准
  await page.locator('[role="switch"]').first().click();
  await page.waitForTimeout(1300);
  const o3 = await page.evaluate(() => {
    const e = document.querySelector('[data-three]'), c = document.querySelector('.lab-canvas');
    return { rot3: +(e.dataset.orient3d || 0), head3: +(e.dataset.heading || 0),
      rot2: +(c.dataset.orient2d || 0), head2: +(c.dataset.heading || 0) };
  });
  ck(Math.abs(o3.head3 - o3.head2) < .05 && Math.abs(o3.head3 - prevSign) < .05,
    '3D 与 2D 取到同一偏角', o3);
  ck(Math.abs(o3.rot3 - (BASE3D + o3.head3 * Math.PI / 180)) < .001,
    '3D 等比映射 rot = +π/2 + δ，与 2D 镜像一致', o3);

  const contractAll = [...allScenes];
  ck(contractAll.length >= 4 && contractAll.every(s => reachable.has(s)),
    '契约中每个注册模型都被某个课时实际接线并巡检覆盖', { contract: contractAll, reachable: [...reachable] });
  ck(pageErrors.length === 0, '矩阵巡检零 pageerror / console error', pageErrors.slice(0, 8));
  ck(badHttp.length === 0, '矩阵巡检零 HTTP≥400', badHttp.slice(0, 8));

  const out = {
    base: BASE, lessons: vectorLessons.map(l => l.id),
    scenes: [...allScenes], cases: cases.length,
    pass: cases.length - failed.length, failed: failed.length,
    failures: failed, pageErrors, badHttp,
    verdict: failed.length === 0 && pageErrors.length === 0 && badHttp.length === 0 ? 'PASS' : 'FAIL',
  };
  fs.writeFileSync(path.join(ROOT, 'docs', 'verify-scenes.json'), JSON.stringify(out, null, 2) + '\n');
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
  if (out.verdict !== 'PASS') process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
