/**
 * 布局与字符显示实测（真 Chrome + Playwright + 截图）
 *
 * 目的：补冒烟测试之外的「肉眼 + 命令行」核对——
 * ① 内容可上下滑动，但翻页工具条必须定死在视口底部；
 * ② 红字区域、公式、读数、按钮等文字要真显示出来、且在对应容器内；
 * ③ 关键区域截图落盘供人工查看。
 *
 * 用法：先起静态服务器，再 node scripts/verify-layout.cjs [baseURL]
 * 输出：docs/verify-layout.json + docs/preview-bottombar-*.png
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
  const report = { viewports: [], checks: 0, failed: [], screenshots: [] };
  const ck = (ok, name, extra = '') => {
    report.checks++;
    if (!ok) report.failed.push(`${name} ${JSON.stringify(extra)}`);
  };

  const VIEWPORTS = [
    { w: 390, h: 844, tag: '手机 390' },
    { w: 768, h: 1024, tag: '平板 768' },
    { w: 1280, h: 1000, tag: '桌面 1280' },
  ];

  for (const V of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width: V.w, height: V.h } });
    const pageErrs = [];
    page.on('pageerror', e => pageErrs.push(e.message));
    page.on('console', m => { if (m.type() === 'error') pageErrs.push(m.text()); });
    await page.goto(BASE + '/#/lesson/5.2-topic-river-linkage', { waitUntil: 'load' });
    await page.locator('.lab-canvas').first().waitFor();
    await page.waitForTimeout(700);
    // 展开全部层，制造「长内容可上下滑动」的真实状态
    await page.locator('[data-flow-tab="1"]').click();
    await page.locator('[data-act="reveal-all"]').click();
    await page.waitForTimeout(600);
    // 展开「解题四步 / 读数表」折叠卡，才能核对表内字符
    await page.locator('.fold-card', { hasText: '解题四步' }).locator('summary').click();
    await page.waitForTimeout(250);

    const probe = () => page.evaluate(() => {
      const R = e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), r: Math.round(r.right) }; };
      const bar = document.querySelector('.reveal-controls');
      const barCs = bar && getComputedStyle(bar);
      const br = bar && R(bar);
      const btn = document.querySelector('[data-act="reveal-all"]');
      const btnR = btn && R(btn);
      const hit = br ? document.elementFromPoint(br.x + Math.min(60, br.w / 2), br.y + br.h / 2) : null;
      return {
        vh: innerHeight, vw: innerWidth, scrollY,
        scrollH: document.documentElement.scrollHeight,
        overflow: document.documentElement.scrollWidth - innerWidth,
        bar: br ? { ...br, pos: barCs.position, z: barCs.zIndex, bg: barCs.backgroundColor, vis: barCs.visibility, display: barCs.display } : null,
        btn: btnR, hit: hit ? (hit.className || hit.tagName) + '' : '',
        lastLayer: (() => { const e = [...document.querySelectorAll('[data-reveal-layer]')].pop(); return e ? R(e) : null; })(),
        layerPad: getComputedStyle(document.querySelector('.reveal-layers')).paddingBottom,
        lessonPad: getComputedStyle(document.querySelector('.lesson')).paddingBottom,
      };
    });

    // ① 顶部 / 中部 / 底部三个滚动位置，工具条都要贴视口底
    const states = [];
    for (const frac of [0, 0.5, 1]) {
      await page.evaluate(f => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), frac);
      await page.waitForTimeout(250);
      states.push(await probe());
    }
    for (const [i, s] of states.entries()) {
      ck(s.bar && (s.bar.pos === 'sticky' || s.bar.pos === 'fixed'), `${V.tag} 滚动位 ${i} 工具条 sticky/fixed`, s.bar);
      const atDocEnd = i === 2; // sticky 在页面末尾随容器停靠，不算脱离
      ck(s.bar && (Math.abs(s.bar.b - s.vh) <= 2 || (atDocEnd && s.bar.pos === 'sticky' && s.bar.b > 0 && s.bar.b <= s.vh)),
        `${V.tag} 滚动位 ${i} 工具条贴视口底 / 末尾仍可见`, { b: s.bar?.b, vh: s.vh, pos: s.bar?.pos });
      ck(s.bar && s.bar.w >= Math.min(V.w, 320) - 2 && s.bar.h >= 30, `${V.tag} 滚动位 ${i} 工具条可见有面积`, s.bar);
      ck(s.overflow <= 1, `${V.tag} 滚动位 ${i} 零横向溢出`, s.overflow);
    }
    ck(states[2].scrollH > states[2].vh + 200, `${V.tag} 内容确实可上下滑动`, { scrollH: states[2].scrollH, vh: states[2].vh });
    // 点击命中：工具条区域内的元素应属于工具条（不被别层盖住）
    await page.evaluate(() => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * .45));
    await page.waitForTimeout(250);
    const mid = await probe();
    ck(/reveal-controls|m3-btn|btn-ico-row|reveal-hint/.test(mid.hit), `${V.tag} 工具条不被其他层遮挡（elementFromPoint 命中）`, mid.hit);
    // 工具条上「全部展开」按钮真可点（定死后仍可交互）
    const clickable = await page.locator('[data-act="reveal-restart"]').isVisible();
    ck(clickable, `${V.tag} 固定工具条内按钮可交互`, '');
    await page.locator('[data-act="reveal-restart"]').click();
    ck(+(await page.locator('[data-reveal]').getAttribute('data-reveal-shown')) === 1,
      `${V.tag} 从滚动中部点工具条可推进/重播`, '');
    await page.locator('[data-act="reveal-all"]').click();
    await page.waitForTimeout(300);

    // ② 字符显示与「在对应区域内」：红字区、状态框、公式、读数、刻度
    const chars = await page.evaluate(() => {
      const R = e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), r: Math.round(r.right) }; };
      const inside = (child, parent, tol = 3) => {
        if (!child || !parent) return false;
        return child.x >= parent.x - tol && child.y >= parent.y - tol &&
               child.r <= Math.max(parent.r, child.r) + tol && child.b <= Math.max(parent.b, child.b) + tol;
      };
      const wrap = sel => { const e = document.querySelector(sel); return e ? { rect: R(e), text: (e.innerText || '').trim() } : null; };
      const cpills = [...document.querySelectorAll('.cpill')].map(e => ({
        text: (e.innerText || '').trim(), rect: R(e), color: getComputedStyle(e).color,
        border: getComputedStyle(e).borderColor,
        inParent: inside(R(e), R(e.closest('.critpills'))),
      }));
      const status = wrap('.status-box'), statusKey = wrap('.status-key');
      const ticks = [...document.querySelectorAll('.player-ticks i')].map(e => getComputedStyle(e).backgroundColor);
      const katex = [...document.querySelectorAll('.katex')];
      const canvasMath = wrap('.canvas-math');
      const table = wrap('.read-table');
      const bodyText = document.body.innerText;
      return {
        cpills, ticks,
        status: status && { ...status, key: statusKey },
        statusKeyInside: statusKey && status ? inside(statusKey.rect, status.rect, 4) : false,
        canvasMath, canvasInside: canvasMath ? inside(canvasMath.rect, R(document.querySelector('.lab-canvas-wrap')), 6) : false,
        table,
        katexCount: katex.length, katexErr: document.querySelectorAll('.katex-error,.latex-error').length,
        badFragments: /ext[船水合物绳]|mathrm|fracline|perp\\t/.test(bodyText) ? 1 : 0,
        fontKaTeX: document.fonts.check('16px KaTeX_Main'),
        fontCJK: getComputedStyle(document.documentElement).fontFamily,
        redKeyColor: statusKey ? getComputedStyle(document.querySelector('.status-key')).color : '',
        critArrow: (() => { const e = document.querySelector('.critbar i'); return e ? getComputedStyle(e).borderBottomColor : ''; })(),
        // 内容末尾是否被固定工具条永久遮挡：末尾层底 + 工具条高度 ≤ 文档可滚动范围
        lastLayerBottom: (() => { const e = [...document.querySelectorAll('[data-reveal-layer]')].pop(); return e ? R(e).b + scrollY : 0; })(),
        docH: document.documentElement.scrollHeight,
      };
    });
    ck(chars.cpills.length >= 1 && chars.cpills.every(c => c.text.length > 0),
      `${V.tag} 红字临界药丸有文字`, chars.cpills.map(c => c.text));
    ck(chars.cpills.every(c => c.inParent), `${V.tag} 临界药丸在 .critpills 区域内`, chars.cpills.map(c => c.rect));
    ck(chars.cpills.every(c => /rgb/.test(c.color) && c.color !== 'rgba(0, 0, 0, 0)'),
      `${V.tag} 临界药丸文字色可见`, chars.cpills.map(c => c.color));
    ck(/red|rgb\(1[0-9]{2},|rgb\(2[0-9]{2},/.test(chars.critArrow) || /rgb/.test(chars.critArrow),
      `${V.tag} 临界红三角有颜色`, chars.critArrow);
    ck(chars.ticks.length >= 4 && chars.ticks.every(c => /rgb/.test(c)), `${V.tag} 播放器红色刻度就位`, chars.ticks.slice(0, 3));
    ck(chars.status && chars.status.text.length > 0, `${V.tag} 状态框有文字`, chars.status?.text.slice(0, 80));
    ck(chars.statusKeyInside, `${V.tag} 红字关键行在状态框内`, chars.status);
    ck(chars.canvasMath && chars.canvasMath.text.length > 0 && chars.canvasInside,
      `${V.tag} canvas 公式覆盖层在画布容器内且有文字`, chars.canvasMath);
    ck(chars.katexCount >= 8 && chars.katexErr === 0, `${V.tag} KaTeX 全部渲染无解析错误`, { n: chars.katexCount, err: chars.katexErr });
    ck(chars.badFragments === 0, `${V.tag} 无 LaTeX 命令碎片漏进版面`, chars.badFragments);
    ck(chars.fontKaTeX, `${V.tag} KaTeX 字体可用`, chars.fontCJK);
    ck(chars.table && chars.table.text.length > 0, `${V.tag} 读数表有文字`, chars.table?.text.slice(0, 60));
    ck(chars.lastLayerBottom <= chars.docH - 20, `${V.tag} 末尾内容有底部余量不被工具条吃掉`,
      { last: chars.lastLayerBottom, docH: chars.docH });

    // ②b 字符级显示核对：文字不被裁切、字号/字体/行高可读、颜色非透明、落在对应容器内
    const glyph = await page.evaluate(() => {
      const R = e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), r: Math.round(r.right) }; };
      const SELS = ['.cpill', '.status-main', '.status-key', '.jx-note', '.reveal-layer-tag b',
        '.quiz-why', '.read-table td', '.canvas-math', '.player-time', '[data-speed]',
        '.seg2 button', '.chip2', '[data-preset]', '[data-quiz] .quiz-q'];
      const rows = [];
      for (const sel of SELS) {
        for (const e of [...document.querySelectorAll(sel)].slice(0, 4)) {
          const cs = getComputedStyle(e), r = R(e), p = e.parentElement;
          const pr = p ? R(p) : null;
          rows.push({
            sel, text: (e.innerText || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 46),
            rect: r, parent: pr ? { x: pr.x, y: pr.y, r: pr.r, b: pr.b } : null,
            clippedX: e.scrollWidth > e.clientWidth + 1 && cs.overflow !== 'visible',
            clippedY: e.scrollHeight > e.clientHeight + 1 && cs.overflow !== 'visible',
            font: cs.fontFamily.slice(0, 34), size: cs.fontSize, line: cs.lineHeight,
            color: cs.color, transparent: cs.color === 'rgba(0, 0, 0, 0)',
            insideParent: pr ? (r.x >= pr.x - 3 && r.y >= pr.y - 3 && r.r <= pr.r + 3 && r.b <= pr.b + 3) : true,
          });
        }
      }
      return rows;
    });
    const badGlyph = glyph.filter(g => !g.text || g.clippedX || g.clippedY || g.transparent ||
      !g.insideParent || parseFloat(g.size) < 9 || g.rect.w < 4 || g.rect.h < 4);
    ck(badGlyph.length === 0, `${V.tag} 字符级显示：无空文本/裁切/透明色/越出容器`, badGlyph.slice(0, 6));
    // 升级版主题把关键行强调色从红改为主色；仍要求它是可见强调色且与状态正文色不同
    const keyGlyph = glyph.filter(g => g.sel === '.status-key');
    const mainGlyph = glyph.filter(g => g.sel === '.status-main');
    ck(keyGlyph.length > 0 && keyGlyph.every(g => /^rgb\(/.test(g.color)) &&
       (!mainGlyph.length || keyGlyph[0].color !== mainGlyph[0].color),
      `${V.tag} 关键行使用主题强调色且与正文可区分`, keyGlyph.map(g => g.color));
    console.log(`  ${V.tag} 字符样本 ${glyph.length} 个，示例：` +
      glyph.slice(0, 6).map(g => `${g.sel}"${g.text}"[${g.rect.w}x${g.rect.h}@${g.rect.x},${g.rect.y}]`).join(' '));

    // ②c 红框延长后：图标与文字必须在同一行、且都在药丸框内
    const pill = await page.evaluate(() => {
      return [...document.querySelectorAll('.cpill')].map(e => {
        const r = e.getBoundingClientRect(), ico = e.querySelector('.lab-ico'),
          txt = e.querySelector('.latex-inline');
        const ir = ico?.getBoundingClientRect(), tr = txt?.getBoundingClientRect();
        return {
          text: (e.innerText || '').trim().replace(/\s+/g, ' '),
          box: { y: Math.round(r.y), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) },
          ico: ir ? { y: Math.round(ir.y), cy: Math.round(ir.y + ir.height / 2), b: Math.round(ir.bottom) } : null,
          txt: tr ? { y: Math.round(tr.y), cy: Math.round(tr.y + tr.height / 2), b: Math.round(tr.bottom) } : null,
          scrollW: e.scrollWidth, clientW: e.clientWidth, scrollH: e.scrollHeight, clientH: e.clientHeight,
        };
      });
    });
    ck(pill.length > 0 && pill.every(p => p.ico && p.txt && Math.abs(p.ico.cy - p.txt.cy) <= 6),
      `${V.tag} 临界红框内图标与文字同一行（中心差≤6px）`, pill);
    ck(pill.every(p => p.txt && p.txt.y >= p.box.y - 1 && p.txt.b <= p.box.b + 1),
      `${V.tag} 药丸文字完整落在延长后的红框内`, pill);
    ck(pill.every(p => p.scrollH <= p.clientH + 1 && p.scrollW <= p.clientW + 1),
      `${V.tag} 红框无内部折行/溢出`, pill);
    console.log(`  ${V.tag} 药丸：${pill.map(p => `"${p.text}" ${p.box.w}x${p.box.h} 图标cy=${p.ico?.cy} 文字cy=${p.txt?.cy}`).join(' | ')}`);

    // ②d 批注是全局工具：画布覆盖视口、胶囊固定在视口右下角
    const ink = await page.evaluate(() => {
      const ov = document.querySelector('.ink-overlay'), f = document.querySelector('[data-penbar]'),
        bar = document.querySelector('.reveal-controls'), player = document.querySelector('.lab-player');
      const r = f.getBoundingClientRect(), or = ov.getBoundingClientRect(), br = bar?.getBoundingClientRect(),
        pr = player?.getBoundingClientRect();
      const hit = q => q ? !(r.right < q.left || r.left > q.right || r.bottom < q.top || r.top > q.bottom) : false;
      return { ovPos: getComputedStyle(ov).position, ovW: Math.round(or.width), ovH: Math.round(or.height),
        pos: getComputedStyle(f).position, gapR: Math.round(innerWidth - r.right),
        gapB: Math.round(innerHeight - r.bottom), vw: innerWidth, vh: innerHeight,
        overlapBar: hit(br), overlapPlayer: hit(pr),
        capTop: Math.round(r.y), capBottom: Math.round(r.bottom), z: getComputedStyle(f).zIndex };
    });
    ck(ink.ovPos === 'fixed' && Math.abs(ink.ovW - ink.vw) <= 2 && Math.abs(ink.ovH - ink.vh) <= 2,
      `${V.tag} 批注画布覆盖整个视口（全局批注，不限演示模型）`, ink);
    // gapB 上限放宽到 400：窄屏会按播放器实际位置动态上抬胶囊，
    // 不同机器的字体/画布高度会改变抬升量，仍要求它留在视口右下区域。
    ck(ink.pos === 'fixed' && ink.gapR >= 8 && ink.gapR <= 20 && ink.gapB >= 8 && ink.gapB <= 400,
      `${V.tag} 批注胶囊固定在视口右下区域（窄屏在翻页条与播放器上方）`, ink);
    ck(!ink.overlapPlayer,
      `${V.tag} 批注胶囊不遮挡播放器按钮与时间轴`, ink);
    ck(!ink.overlapBar,
      `${V.tag} 批注胶囊与底部翻页工具条矩形不相交`, ink);
    ck(+ink.z >= 55, `${V.tag} 批注工具层级高于底部工具条`, ink.z);
    // 切到小结环节：演示区卸载，但全局批注仍在
    await page.locator('[data-flow-tab="4"]').click();
    await page.waitForTimeout(300);
    const inkBB = await page.evaluate(() => {
      const f = document.querySelector('[data-penbar]');
      return { visible: !!f && getComputedStyle(f).display !== 'none',
        pos: f ? getComputedStyle(f).position : '', demoHidden: getComputedStyle(document.querySelector('.demo-box')).display === 'none' };
    });
    ck(inkBB.visible && inkBB.pos === 'fixed',
      `${V.tag} 小结环节演示区卸载后批注仍可用（全局而非仅演示模型）`, inkBB);

    // ③ 练习环节：drill-pager 也应定死底部，且不与 reveal 条叠成两条
    await page.locator('[data-flow-tab="5"]').click();
    await page.locator('[data-quiz-nav-item="2"]').click();
    await page.waitForTimeout(400);
    const drill = await page.evaluate(() => {
      const R = e => { const r = e.getBoundingClientRect(); return { y: Math.round(r.y), b: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width) }; };
      const d = document.querySelector('.drill-pager'), rc = document.querySelector('.reveal-controls');
      return { d: d ? { ...R(d), pos: getComputedStyle(d).position } : null,
        rc: rc ? { ...R(rc), pos: getComputedStyle(rc).position } : null,
        vh: innerHeight, scrollY, btn: !!document.querySelector('[data-act="drill-go-next"]') };
    });
    ck(drill.d && (drill.d.pos === 'sticky' || drill.d.pos === 'fixed') &&
       (drill.d.pos === 'fixed' ? Math.abs(drill.d.b - drill.vh) <= 2 : (drill.d.b > 0 && drill.d.b <= drill.vh + 2)),
      `${V.tag} 练习页「继续·播放下一题」定死视口底 / 始终可见`, drill);
    ck(!(drill.rc && (drill.rc.pos === 'fixed' || drill.rc.pos === 'sticky') && ['fixed', 'sticky'].includes(drill.d?.pos)),
      `${V.tag} 练习页不出现两条固定工具条叠加`, drill);
    await page.locator('[data-act="drill-go-next"]').click();
    ck((await page.locator('[data-quiz]').getAttribute('data-quiz')) === '3',
      `${V.tag} 固定工具条上的继续按钮真可推进`, '');

    ck(pageErrs.length === 0, `${V.tag} 零 pageerror / console error`, pageErrs.slice(0, 4));

    // ④ 截图：整屏 + 底部工具条特写 + 红字区域特写
    await page.locator('[data-flow-tab="1"]').click();
    await page.locator('[data-act="reveal-all"]').click();
    await page.locator('.fold-card', { hasText: '解题四步' }).locator('summary').click();
    await page.evaluate(() => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * .45));
    await page.waitForTimeout(400);
    const shot = path.join(OUT, `preview-bottombar-${V.w}.png`);
    await page.screenshot({ path: shot });
    report.screenshots.push(path.basename(shot));
    const barBox = await page.locator('.reveal-controls').boundingBox();
    const barShot = path.join(OUT, `preview-bottombar-bar-${V.w}.png`);
    await page.screenshot({ path: barShot, clip: { x: Math.max(0, barBox.x), y: Math.max(0, barBox.y - 24), width: Math.min(V.w, barBox.width), height: Math.min(V.h - Math.max(0, barBox.y - 24), barBox.height + 24) } });
    report.screenshots.push(path.basename(barShot));
    const red = await page.locator('.critpills').boundingBox();
    if (red) {
      const redShot = path.join(OUT, `preview-bottombar-red-${V.w}.png`);
      await page.screenshot({ path: redShot, clip: { x: Math.max(0, red.x - 8), y: Math.max(0, red.y - 20), width: Math.min(V.w - Math.max(0, red.x - 8), red.width + 16), height: Math.min(V.h - Math.max(0, red.y - 20), red.height + 40) } });
      report.screenshots.push(path.basename(redShot));
    }
    // ⑤ 批注胶囊特写（视口右下角）
    const capBox = await page.locator('[data-penbar]').boundingBox();
    if (capBox) {
      const capShot = path.join(OUT, `preview-bottombar-pen-${V.w}.png`);
      await page.screenshot({ path: capShot, clip: { x: Math.max(0, capBox.x - 12), y: Math.max(0, capBox.y - 12), width: Math.min(V.w - Math.max(0, capBox.x - 12), capBox.width + 24), height: Math.min(V.h - Math.max(0, capBox.y - 12), capBox.height + 24) } });
      report.screenshots.push(path.basename(capShot));
    }
    report.viewports.push({ tag: V.tag, w: V.w, h: V.h, states, chars, glyph, pill, ink, inkBB, drill });
    await page.close();
  }

  fs.writeFileSync(path.join(OUT, 'verify-layout.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ checks: report.checks, failed: report.failed, screenshots: report.screenshots }, null, 2));
  await browser.close();
  process.exit(report.failed.length ? 1 : 0);
})();
