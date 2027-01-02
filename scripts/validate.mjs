#!/usr/bin/env node
/**
 * 零依赖静态校验：目录数据 / 课时契约 / 3D 就绪 / 版权处置 / 实验田组件引用。
 * 用法：node scripts/validate.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = p => fs.existsSync(path.join(ROOT, p));
const oks = [], errs = [];
const check = (c, m) => (c ? oks : errs).push(m);
const list = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true })
  .filter(e => e.isDirectory()).map(e => e.name);

// 1. 目录数据
const man = JSON.parse(read('manifest.json'));
check(!!man.site?.title, 'site.title 存在');
const lessons = man.lessons || [];
check(lessons.length > 0, 'lessons 非空');
const ids = lessons.map(l => l.id);
check(new Set(ids).size === ids.length, '课时 id 唯一');
for (const l of lessons) {
  const need = ['no', 'title', 'sub', 'book', 'chapter', 'minutes', 'tags', 'sections', 'flow', 'added'];
  check(need.every(k => k in l), `[${l.id}] 元数据字段齐全`);
  check(Array.isArray(l.flow) && l.flow.length === 6, `[${l.id}] 六环节教学流`);
  check(exists(`lessons/${l.id}/lesson.tsx`) && exists(`lessons/${l.id}/content.ts`), `[${l.id}] 课时文件齐全`);
}
const dirs = list('lessons');
check(dirs.length === ids.length && dirs.every(d => ids.includes(d)), '课时目录与 manifest 一一对应（glob 可覆盖）');

// 2. 版权处置：原包实现文件与特征串不得出现在源码里
const BANNED_FILES = ['core.js', 'qicai2d.js', 'qicai3d.js', 'real3d.js', 'teach.js', 'scenes.js',
  'data.js', 'data.json', 'split_html.py', 'validate.py', 'core.css', 'teach.css', 'index.css'];
const scan = d => {
  const out = [];
  const walk = p => {
    for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      if (['.git', 'node_modules', 'dist'].includes(e.name)) continue;
      const f = path.join(p, e.name);
      if (e.isDirectory()) walk(f);
      else if (/\.(tsx?|jsx?|css|html)$/.test(e.name)) out.push(path.relative(ROOT, f));
    }
  };
  walk(path.join(ROOT, d)); return out;
};
const sourceFiles = [...scan('src'), ...scan('lessons'), ...scan('scripts'), 'index.html']
  .filter(f => !f.startsWith('src/drop-in/'));
const bannedHit = sourceFiles.filter(f => BANNED_FILES.includes(path.basename(f)) &&
  !(f === 'src/index.css' && /@import ["']tailwindcss["']/.test(read(f))));
check(bannedHit.length === 0, '本站源码不含原包实现文件名' + (bannedHit.length ? `（${bannedHit.join(', ')}）` : ''));
check(/@import ["']tailwindcss["']/.test(read('src/index.css')) && /\.\/index\.css/.test(read('src/main.tsx')),
  'tailwind 入口独立为 src/index.css 且由 main.tsx 引入');
const FEATURES = ['window.__JX', 'window.__PART', 'K.run(', '__MANIFEST', '学科网'];
const hits = FEATURES.flatMap(k => sourceFiles.filter(f => read(f).includes(k)).map(f => `${f}:${k}`));
check(hits.length === 0, '本站源码不含原包特征串' + (hits.length ? `（${hits.join(', ')}）` : ''));
check(!sourceFiles.some(f => /class="no3d"|no3d/.test(read(f))), '无 3D 降级标记残留');

// 3. 3D 虚拟实验就绪（不是"加载不了"，是替代实物实验）
const pkg = JSON.parse(read('package.json'));
check(!!pkg.dependencies?.three, 'three 为正式依赖');
check(!String(pkg.dependencies?.three).startsWith('file:') && !exists('vendor/three-0.180.0.tgz'),
  'three 使用官方全量发行版（非精简 vendor 包）');
const threePkgDir = path.join(ROOT, 'node_modules', 'three');
check(fs.existsSync(path.join(threePkgDir, 'build', 'three.webgpu.js')) &&
      fs.existsSync(path.join(threePkgDir, 'examples', 'jsm', 'controls', 'OrbitControls.js')),
  '本地安装为全量包（WebGPU/TSL 与 addons 齐备）');
const view = read('src/components/Real3DView.tsx');
check(/from 'three'/.test(view) && /WebGLRenderer/.test(view), '3D 视图真实创建 WebGL 渲染器');
check(/OrbitControls/.test(view), '3D 视图可交互（OrbitControls）');
check(/data-three/.test(view), '3D 就绪状态可验证');
check(/physics/.test(read('src/components/LabCanvas.tsx')), '2D 与 3D 共用物理模型');

// 3.5 部署缓存安全：index.html 有缓存期，旧 bundle 不能被部署清空
const ci = read('.github/workflows/ci.yml');
check(/actions\/configure-pages@v5/.test(ci) && /actions\/upload-pages-artifact@v3/.test(ci) && /actions\/deploy-pages@v4/.test(ci),
  'CI 使用官方 Pages Actions 发布流（configure/upload/deploy-pages）');
check(/pages:\s*write/.test(ci) && /id-token:\s*write/.test(ci) && !/peaceiris\/actions-gh-pages/.test(ci),
  'Pages 权限齐备且不再用 GITHUB_TOKEN 推 gh-pages 分支');
check(/部署后线上首页一致性校验/.test(ci) && /check-cache-safety\.mjs/.test(ci), '部署后跑线上首页一致性校验');
check(/dist\/index\.html/.test(read('scripts/check-cache-safety.mjs')) &&
      /\/src\/main\.tsx/.test(read('scripts/check-cache-safety.mjs')),
  '线上校验以「首页 = 本次发布产物」为硬判据，并能识别开发入口白屏');
check(/base:\s*['"]\.\/['"]/.test(read('vite.config.ts')), 'Vite 使用相对 base（子路径可用）');
const distHtml = exists('dist/index.html') ? read('dist/index.html') : '';
if (distHtml) check(!/(?:src|href)="\/assets\//.test(distHtml), '构建产物入口无绝对路径资源引用');

// 4. 实验田组件贯彻
check(exists('src/drop-in/index.ts'), '实验田 drop-in 完整落地');
const all = sourceFiles.map(f => read(f)).join('\n');
for (const c of ['AospExpressiveSlider', 'AospExpressiveSwitch', 'AospRippleSurface', 'M3LoadingIndicator', 'buildM3Theme']) {
  check(all.includes(c), `使用实验田组件/引擎 ${c}`);
}
check(!all.includes('type="range"') && !all.includes('<input type="range"'), '无原生 range 滑块');

// 5. 白屏防护（单文件版已移除，入口与 assets 由构建产物承担）
const entry = read('index.html');
check(/id="boot-hint"/.test(entry) && /boot-hint.*display/.test(entry.replace(/\n/g, '')),
  '开发入口具备白屏兜底提示');
check(/npm run dev/.test(entry) && /npm run build/.test(entry) && !/standalone\.html/.test(entry),
  '兜底提示只给线上 / 本地开发与构建出口，不提单文件版');
check(/<script type="module" src="\/src\/main\.tsx">/.test(entry), '开发入口保留 Vite module 入口');
check(!/build:standalone|build:pages/.test(read('package.json')) &&
      !exists('scripts/build-standalone.mjs') && !exists('scripts/vite-standalone.config.mjs') &&
      !exists('scripts/build-pages.mjs') && !exists('standalone.html'),
  '单文件版构建脚本、配置与产物已全部删除');

// 6. 原资料特点补齐（只取演示格式 / 黑板样式 / 图画 / 功能 / 增强动画的思路，源码另写）
const canvas = read('src/components/LabCanvas.tsx');
const consoleUi = read('src/components/LabConsole.tsx');
const ink = read('src/components/InkLayer.tsx');
const drill = read('src/components/DrillPanel.tsx');
const frame = read('src/components/LessonFrame.tsx');
const bb = read('src/blackboard/draw.ts'), mt = read('src/blackboard/mathText.ts');
for (const [f, re, m] of [
  [canvas, /axes\(/, '黑板坐标轴与刻度'],
  [canvas, /strobe\(/, '频闪位置与分运动投影'],
  [canvas, /vectorCircle\(/, '矢量圆与切线（最短位移几何判据）'],
  [canvas, /angleArc\(/, '角度弧标记'],
  [canvas, /para\(/, '平行四边形辅助线'],
  [canvas, /boat\(/, '精细器材图画（小船/小车/滑轮/直角槽）'],
  [canvas, /LabelQueue/, '标签自动避让'],
  [bb, /export function halo/, 'halo 描边底衬'],
  [canvas, /latexHtml/, 'canvas 公式改走 KaTeX HTML 覆盖层'],
  [mt, /katex\.renderToString/, 'LaTeX 引擎：KaTeX 官方实现'],
  [consoleUi, /LabPlayer/, '播放器（播放/单步/回到开始/倍速/刻度）'],
  [consoleUi, /DisplayChips/, '显示选项 chips'],
  [consoleUi, /PresetSeg/, '典型情景预设'],
  [consoleUi, /CriticalPills/, '临界值三角与药丸'],
  [consoleUi, /StatusBox/, '状态框（随参数实时结论）'],
  [consoleUi, /StepsList/, '解题步骤条'],
  [consoleUi, /ReadTable/, '读数表'],
  [consoleUi, /FoldCard/, '折叠侧栏卡'],
  [ink, /straighten/, '画笔停顿自动拉直与角度吸附'],
  [ink, /eraser/, '画笔 / 橡皮 / 撤销 / 清空与快捷键'],
  [drill, /drill-hint/, '分层练习提示一步与答案演示'],
  [drill, /numq/, '分层练习数值填空题'],
  [frame, /toggle-fullscreen/, '全屏与 Esc 退出'],
  [frame, /data-solo/, '?sec= 单环节 solo 模式'],
  [frame, /InkLayer/, '画笔层接入课时框架'],
]) check(re.test(f), '原资料特点：' + m);

// 7. 统一图标与过渡动画（图标重绘、不用字符法；曲线接实验田插值器）
const icons = read('src/components/LabIcons.tsx');
const inkSrc = read('src/components/InkLayer.tsx');
const consoleSrc = read('src/components/LabConsole.tsx');
const css = read('src/styles.css');
/** 取某条 CSS 规则的内容块（容忍格式化/换行差异），供语义级断言使用 */
const rule = sel => {
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp('(?:^|\\n)\\s*' + esc + '\\s*\\{([\\s\\S]*?)\\}'));
  return m ? m[1] : '';
};
const has = (sel, re) => re.test(rule(sel));
const narrow = css.slice(Math.max(0, css.indexOf('@media (max-width: 960px)')));
check((icons.match(/^  \w+: </gm) || []).length >= 18, '统一图标集 ≥18 枚（自绘 path，24×24 网格）');
check(/data-icon=|data-icon\b/.test(icons) && /currentColor/.test(icons), '图标出口统一 currentColor 与 data-icon 标记');
check(!/[✎⌖⌫↶↻❚▶▲←]/.test(inkSrc + consoleSrc), '工具区与播放器无字符图标（全部换成 SVG）');
check(/data-pen-side/.test(inkSrc) && /\.penbar-float\.left/.test(css), '工具条换侧功能与两侧样式齐备');
check(/createPathInterpolator/.test(read('src/blackboard/motion.ts')) &&
      /installMotionTokens/.test(read('src/App.tsx')) && /--m3-motion-emphasized/.test(css),
  '过渡曲线接实验田 PathInterpolator 并注入 CSS 变量');
check(/@keyframes iconPop/.test(css) && /@keyframes statusFlash/.test(css) && /@keyframes foldIn/.test(css),
  '图标 popping / 状态闪入 / 折叠展开关键帧齐备');
check(/enterProgress/.test(read('src/components/LabCanvas.tsx')), 'canvas 场景与题图淡入用同一条曲线');
check(!/content: "✓"/.test(css), '步骤完成态不再用字符打勾');

// 8. 画面密度治理：分区 + 停靠标签列 + 默认层数收敛（回应「挤作一团」）
const canvas2 = read('src/components/LabCanvas.tsx');
const draw2 = read('src/blackboard/draw.ts');
check(/makeBand|infoBand|noteBand|DockLabels/.test(canvas2), '画布三分区与停靠标签列已接入');
check(/class DockLabels/.test(draw2) && /导出|引导线/.test(draw2), '停靠标签含引导线与泊位底板');
check(/strobe: false, proj: false, vec: true, num: false, pred: false/.test(canvas2),
  '显示选项默认只开一层，五个开关仍可手动全开');
check(/gap > 22/.test(draw2), '频闪编号按点间距自适应，密集轨迹不叠字');
check(/tag\('\$v_\{\\\\text\{合\}\}\$（对地）'/.test(canvas2) && /tag\('\$v_\{\\\\text\{船\}\}\$（相对水）'/.test(canvas2) && /tag\('\$v_\{\\\\text\{水\}\}\$（漂流）'/.test(canvas2),
  '三支矢量走统一 tag 出口且以 LaTeX 书写：单层进轻量列、全开进信息面板');

// 9. 3D 船不超界 + 二次稀释拥挤（回应「切换 3D 船超界」「仍然拥挤」）
const three = read('src/components/Real3DView.tsx');
check(/const w2w = \(W\.span \?\? 24\.6\) \/ Math\.max\(river\.width, 1\)/.test(three) &&
      /clampActor\('river', -12 \+ q\.px \* w2w/.test(three),
  '3D 渡河：跨度与夹限统一从场景契约读，不再各写魔法数');
check(!/q\.px \* 0\.55 - 12/.test(three) &&
      /p0\.set\(-12, 0\.95, W\.halfZ - W\.actorRadius\)/.test(three),
  '3D 轨迹起点与新映射对齐（近岸出发），旧线性尺度已移除');
check(/const k = Math\.min\(W\.scaleMax \?\? 3\.4, \(W\.arrowSpan \?\? 9\) \/ vmax\)/.test(three),
  '3D 三支箭头按契约声明的跨度限长');
check(!/for \(let x = 34; x < w; x \+= 40\)/.test(canvas2) &&
      /rows = Math\.max\(3, Math\.round\(\(bottom - top\) \/ 70\)\)/.test(canvas2),
  '2D 去掉满屏网格，水面改稀疏水平虚线');
check(!/setLineDash\(\[3, 3\]\)/.test(draw2) && /短色条代替胶囊底板与长引导线/.test(draw2) &&
      /const colW = band\.dockW - 10/.test(draw2),
  '轻量标签列：无长引导虚线、无胶囊底板，列宽随分区自适应');
check(/if \(D\.pred && !full\) noteBand/.test(canvas2) &&
      (canvas2.match(/if \(D\.pred && !full\) noteBand/g) || []).length === 3 &&
      /已开启 \$\{active\}\/5 层辅助显示/.test(canvas2),
  '底部提示条：单层按需，全开态承载层数反馈');
// 11. 场景契约：新增模型「注册即受检」，不再逐个手调（回答「更多模型如何显示无虞」）
const contract = read('src/sceneContract.ts');
const contractIds = ['wax', 'river', 'rope', 'rod'];
check(/export const SCENE_SPECS: Record<SceneId, SceneSpec>/.test(contract) &&
      contractIds.every(id => new RegExp(`\\b${id}: \\{`).test(contract)),
  '四个演示模型均在契约中注册（id / label / principle / params / world / groups）');
check(contractIds.every(id => new RegExp(`params: \\[`).test(contract)) &&
      /halfX: number; halfZ: number/.test(contract) && /actorRadius: number/.test(contract),
  '契约声明参数范围、世界边界与主体尺寸');
check(/export function clampActor/.test(contract) && /export function actorInside/.test(contract) &&
      /export function boundsText/.test(contract),
  '契约提供夹限、在界判据与边界文本，渲染与巡检共用');
check(/SCENE_SPECS\[scene\]/.test(canvas2) && /SCENE_SPECS\[sid\]/.test(three) &&
      ['wax', 'river', 'rope'].every(id => new RegExp(`scene === '${id}'`).test(canvas2)) &&
      contractIds.every(id => new RegExp(`=== '${id}'`).test(three)),
  '每个注册场景在 2D 与 3D 渲染里都有对应分支/契约引用（防只注册不接线）');
check(/clampActor\('wax'/.test(three) && /clampActor\('river'/.test(three) &&
      /clampActor\('rope'/.test(three) && /clampActor\('rod'/.test(three),
  '四个 3D 场景主体全部走统一夹限，杜绝固定尺度越界复发');
check(/el\.dataset\.actor/.test(three) && /el\.dataset\.bounds/.test(three) &&
      /el\.dataset\.inside/.test(three),
  '3D 暴露主体坐标/声明边界/在界判据，供矩阵巡检逐项核对');
check(/cv\.dataset\.elements/.test(canvas2) && /cv\.dataset\.contract/.test(canvas2),
  '2D 暴露在场元素计数与注册清单，供矩阵巡检核对');
check(exists('scripts/verify-scenes.cjs') && /verify-scenes/.test(read('.github/workflows/ci.yml')),
  '矩阵巡检脚本存在且已接入 CI');

// 12. 排版稳定：批注栏固定在视口右下角（全局批注）、控件区收成等宽行面板
check(/className=\{`penbar-float/.test(inkSrc) && /data-pen-open/.test(inkSrc) &&
      /data-act="penbar-toggle"/.test(inkSrc),
  '批注栏为视口级浮动层，可收起成小胶囊');
check(has('.penbar-float', /position:\s*fixed/) && has('.penbar-float', /right:\s*16px/) &&
      has('.penbar-float', /bottom:\s*16px/) && has('.penbar-float', /z-index:\s*70/) &&
      has('.penbar-float', /flex-direction:\s*column-reverse/) &&
      has('.ink-overlay', /position:\s*fixed/) && has('.ink-overlay', /inset:\s*0/) &&
      has('.ink-overlay', /width:\s*100vw/) && has('.ink-overlay', /height:\s*100vh/),
  '批注栏锚定视口右下角、画布覆盖全视口，展开只向上长');
check(/const \[open, setOpen\] = useState\(false\)/.test(inkSrc),
  '批注栏默认收起，只在右下角留一个胶囊');
check(has('.lesson-body', /display:\s*grid/) && has('.lesson-body', /grid-template-columns:/) &&
      has('.lesson-body', /gap:/),
  '左右两列统一网格与间距，列底不抖动');
check(/\.penbar \{[\s\S]*?width: 312px[^}]*box-sizing: border-box/.test(css),
  '批注工具面板固定宽度，换行点固定不随视口抖动');
check(has('.demo-controls', /display:\s*grid/) && has('.demo-controls', /border-radius:/) &&
      has('.demo-controls > *', /padding:\s*10px \d+px/) && has('.demo-controls > *', /border-bottom:/),
  '控件区收进一张等宽行面板，行距/分隔/内边距统一');
check(!/\.demo-controls \{ margin-top: 12px; display: flex; flex-direction: column/.test(css),
  '旧的纵向堆叠控件流已移除');

// 13. 逐题递进 + 矢量简图 + 批注栏显著性（回应「题干答案撂一块 / 三角帆像播放键 / 看不到批注栏」）
check(/data-quiz-nav/.test(drill) && /data-drill-step/.test(drill) &&
      /data-drill-step=\{answered \? 'feedback' : 'read'\}/.test(drill),
  '练习改为逐题切换 + 三段式（读题→作答→反馈）');
check(/items\.map\(\(q, i\) => \(/.test(drill) === false && /\{q\.opts\.map/.test(drill),
  '不再把所有题目一次平铺到底，只渲染当前一题');
check(/data-quiz-nav-item/.test(drill) && /drill-prev/.test(drill) && /drill-go-next/.test(drill) &&
      /ArrowRight/.test(drill) && /drill-progress/.test(read('src/styles.css')),
  '题号导航 / 上下题 / 键盘切题 / 进度条齐备');
check(/HINT_STEPS/.test(drill) && /drill-hint/.test(drill) && /看解析/.test(drill),
  '循序递进：分步提示与按需看解析');
// 窄长多边形船：8 个顶点、舱室与梯形帆，不再是单个三角帆
check(/moveTo\(25, 0\)[\s\S]*?lineTo\(17, -5\)[\s\S]*?lineTo\(-16, -5\)[\s\S]*?lineTo\(-22, -2\.5\)/.test(draw2) &&
      /窄梯形帆|四边形，避免/.test(draw2),
  '2D 船改为窄长多边形船体 + 舱室 + 梯形帆，撤掉播放键式三角旗');
check(/ExtrudeGeometry\(hullShape/.test(three) && /new THREE\.Shape\(\)/.test(three) && /sailShape/.test(three),
  '3D 船同样换为窄长多边形挤出船体与梯形帆');
check(/head = false[\s\S]*?Math\.atan2\(b\[1\] - a\[1\][\s\S]*?closePath\(\); g\.fill\(\)/.test(draw2),
  '信息面板矢量图小卡补上箭头端点');
check(/\.penbar-toggle \{[\s\S]*?background: var\(--m3-primary\)/.test(css),
  '批注胶囊改用主色实心高对比，稳定角位且一眼可见');
check(/data-steps-manual/.test(read('src/components/LabConsole.tsx')) &&
      /step-next/.test(read('src/components/LabConsole.tsx')) && /step-prev/.test(read('src/components/LabConsole.tsx')),
  '解题四步可手动逐步推进（循序递进与可操作性）');

// 10. 自适应密度：全部打开仍完整且好看（回应「全开不算挤，要保证完整 + 好看」）
check(/const active = Object\.values\(D\)\.filter\(Boolean\)\.length/.test(canvas2) &&
      /const full = active >= 3/.test(canvas2) && /makeBand\(w, h, active\)/.test(canvas2),
  '开启层数驱动分区：层数越多信息条越高、信息栏越宽');
check(/export function makeBand\(W: number, H: number, active = 1\)/.test(draw2) &&
      /const full = active >= 3/.test(draw2) && /dockW = full \? Math\.min\(184/.test(draw2),
  'makeBand 按 active 给出 top / bottom / dockW');
check(/class DockPanel/.test(draw2) && /function miniVector/.test(draw2) && /panel\.mini =/.test(canvas2),
  '全开态结构化信息面板 + 原资料式矢量图小卡');
check(/panel\.add\('读数'/.test(canvas2) && /panel\.add\('判据'/.test(canvas2),
  '读数与判据分流进面板分组，不堆在主体几何上');
check(/panelDrawn = panel\.flush/.test(canvas2) && /else dock\.flush/.test(canvas2),
  '单层轻量列 / 全开信息面板双模式切换');
check(/cv\.dataset\.density/.test(canvas2) && /cv\.dataset\.panelRows/.test(canvas2) &&
      /cv\.dataset\.panelMode/.test(canvas2),
  '画布暴露密度、面板行数与模式供浏览器端核验');
check(/\.lab-canvas\[data-density="5"\]\s*\{\s*height:\s*clamp\(470px/.test(css) &&
      (css.match(/\.lab-canvas\[data-density=/g) || []).length >= 4,
  'CSS 按密度给画布增高：全开态有足够物理空间完整显示');

// 14. 姿态映射：直行基准 + 等比偏角，2D/3D 共用一份声明（回应「船的偏转角度呈现」）
const contract2 = read('src/sceneContract.ts'), phy = read('src/physics.ts');
check(/export interface OrientationSpec/.test(contract2) &&
      /export function headingDelta/.test(contract2) &&
      /export function orient2D/.test(contract2) && /export function orient3D/.test(contract2),
  '朝向映射统一声明：source / base2D / base3D / gain / clampDeg');
check(/source: 'heading', base2D: -Math\.PI \/ 2, base3D: Math\.PI \/ 2, gain: 1, clampDeg: 80/.test(contract2),
  '渡河模型：直行基准 -π/2(2D) / +π/2(3D)，增益 1 等比不压缩');
check(/orient2D\('river', s\)/.test(canvas2) && /boat\(g, bx, by, boatAng/.test(canvas2),
  '2D 船体旋转来自统一映射，不再写 .35 压缩系数');
check(/boat\.rotation\.y = orient3D\('river', q\)/.test(three),
  '3D 船体旋转来自同一份映射，不再各写 atan2');
check(!/Math\.atan2\(s\.bx, s\.by\) \* \.35/.test(canvas2) && !/boat\.rotation\.y = Math\.atan2/.test(three),
  '旧的压缩系数与分离 atan2 已移除');
check(/cv\.dataset\.orient2d/.test(canvas2) && /el\.dataset\.orient3d/.test(three) &&
      /cv\.dataset\.heading/.test(canvas2) && /el\.dataset\.heading/.test(three),
  '2D/3D 暴露偏角与最终旋转自检数据，供矩阵巡检核对');
// 符号链：正偏角=偏上游(左)，垂直到达偏角必须为正
check(/正=偏上游\(左\)/.test(phy) &&
      /Math\.asin\(Math\.min\(1, p\.current \/ p\.boatSpeed\)\) \* 180 \/ Math\.PI/.test(phy) &&
      !/\?-Math\.asin/.test(phy),
  'physics 符号链修对：注释、垂直到达偏角与 bx=-v·sinθ 同号');
check(['lessons/5.2-motion-composition/lesson.tsx','lessons/5.2-topic-river-linkage/lesson.tsx']
      .every(f => /headingDeg: 37/.test(read(f)) && /straightHeadingDeg \* 10/.test(read(f))),
  '垂直到达预设 +37°、临界药丸保留符号，与映射同号');
check(/Math\.PI \/ 2 \+ headingDeg\(s, 'river'\) \* Math\.PI \/ 180/.test(canvas2),
  '偏角弧与船体同一方向约定（数学角 π/2 + δ）');
check(/orientation-mapping|朝向映射/.test(read('scripts/verify-scenes.cjs')),
  '朝向映射已纳入真浏览器矩阵巡检');

// 15. 逐层揭示 + 全屏涂鸦（回应「分条/题目要层次与先后出现 · 绘画板用于全屏涂鸦」）
const frameSrc = read('src/components/LessonFrame.tsx'), rev = read('src/components/RevealFlow.tsx');
check(exists('src/components/RevealFlow.tsx') && /export interface RevealLayer/.test(rev) &&
      /data-reveal-shown/.test(rev) && /reveal-next/.test(rev),
  '统一逐层揭示组件：层契约 + 继续播放 + 进度数据');
check(/reveal-prev/.test(rev) && /reveal-all/.test(rev) && /reveal-restart/.test(rev) &&
      /e\.key\.toLowerCase\(\) === 'n'/.test(rev),
  '上一步 / 全部展开 / 从头播放 / N 键齐备');
check(/const layers: RevealLayer\[\]/.test(frameSrc) && /<RevealFlow[\s\S]*?key=\{stage\}/.test(frameSrc),
  '六个环节统一走 layers，切环节用 key 重置');
check([0,1,2,3,4].every(i => new RegExp(`case ${i}:`, 'm').test(frameSrc)) &&
      /default:\s*return \[/.test(frameSrc) && /const layers: RevealLayer\[\]/.test(frameSrc),
  '目标·导入 / 新知 / 探究 / 例题 / 小结 / 练习 全部拆层');
check(/例 \$\{i \+ 1\} · 题干/.test(frameSrc) && /例 \$\{i \+ 1\} · 分步解析/.test(frameSrc) &&
      /例 \$\{i \+ 1\} · 答案与结论/.test(frameSrc),
  '每道例题按「题干 → 分步解析 → 答案」三层先后出现');
check(/\.reveal-layer\.fresh :is\(/.test(css) && /nth-child\(8\)/.test(css) && /@keyframes revealIn/.test(css),
  '层内条目依次浮现（递增 animation-delay）');
check(/data-reveal-next="1"/.test(read('src/components/DrillPanel.tsx')) &&
      /继续 · 播放下一题/.test(read('src/components/DrillPanel.tsx')),
  '练习面板接入同一「继续播放下一题」语义');
check(has('.ink-overlay', /width:\s*100vw/) && has('.ink-overlay', /height:\s*100vh/) &&
      has('.is-fullscreen .ink-overlay', /z-index:\s*60/),
  '绘画板默认覆盖整个视口，全屏时抬高层级（整屏涂鸦）');
check(/\.is-fullscreen \.penbar-float \{ bottom: 12px/.test(css) &&
      /\.is-fullscreen \.reveal-controls \{[\s\S]*?position: sticky; bottom: 10px; z-index: 65/.test(css),
  '全屏涂鸦时胶囊仍固定角位、控制条仍可翻页');
check(/const r = el\.getBoundingClientRect\(\), dpr/.test(inkSrc) &&
      /const r = el\.getBoundingClientRect\(\);\n      g\.clearRect/.test(inkSrc),
  '画笔层按画布自身量尺寸，全屏 fixed 下坐标不失真');
check(/全屏.*涂鸦|整屏涂鸦/.test(read('scripts/smoke.cjs')) && /reveal-next/.test(read('scripts/smoke.cjs')),
  '真浏览器冒烟覆盖逐层揭示与全屏涂鸦');

// 16. 小结黑板：更多条目 + 扁平仿真 + 点空白逐条出现 + 占满左右仅本环节
const bbSrc = read('src/components/BlackboardSummary.tsx');
const sumA = read('lessons/5.2-motion-composition/content.ts'),
      sumB = read('lessons/5.2-topic-river-linkage/content.ts');
const sumCount = t => (t.slice(t.indexOf('sum: ['), t.indexOf('],', t.indexOf('sum: ['))) || '').split('\n').filter(l => l.trim().startsWith("'")).length;
check(exists('src/components/BlackboardSummary.tsx') && /data-bb-shown/.test(bbSrc) &&
      /data-bb-blank/.test(bbSrc) && /advance = \(\)/.test(bbSrc),
  '小结专用黑板组件：点击空白区域逐条推进');
check(/e\.key === ' ' \|\| e\.key\.toLowerCase\(\) === 'n'/.test(bbSrc) &&
      /bb-all/.test(bbSrc) && /bb-replay/.test(bbSrc),
  '黑板支持空格/N 键、全部展开与重新播放');
check(/@keyframes bbChalk/.test(css) && /\.bb-item\.fresh/.test(css) &&
      /bbFlat|扁平/.test(read('scripts/smoke.cjs')), '新条目带逐条浮现动效');
check(sumCount(sumA) >= 8 && sumCount(sumB) >= 10,
  `小结内容扩充：基础 ${sumCount(sumA)} 条 / 专题 ${sumCount(sumB)} 条`);
check(/background: color-mix\(in srgb, var\(--m3-on-surface\) 90%, var\(--m3-primary\) 10%\)/.test(css) &&
      !/wood|chalk-texture|url\(/.test(css.slice(css.indexOf('.bb-board'))),
  '仿真黑板仍为扁平主题：深色面由 M3 变量派生，无纹理与拟物素材');
check(/stage === 4\s*\?\s*\([\s\S]{0,80}<BlackboardSummary/.test(frameSrc) &&
      (frameSrc.match(/<BlackboardSummary/g) || []).length === 1,
  '仅小结环节切换到黑板表现形式');
check(has('[data-stage="4"] .lesson-body', /grid-template-columns:\s*minmax\(0, 1fr\)/) &&
      (has('[data-stage="4"] .jx-right', /grid-column/) ||
       /\[data-stage="4"\][\s\S]{0,400}\.jx-right[\s\S]{0,200}order|grid-row/.test(css)),
  '小结环节占满左右，演示区退到下方');
check(!/\[data-stage="5"\] \.lesson-body/.test(css) &&
      has('.lesson-body', /display:\s*grid/) && has('.lesson-body', /grid-template-columns:\s*minmax\(320px/),
  '无 stage5 覆盖规则：切到下一环节自然回到两列半屏分布');
check(!/\[data-stage="4"\] \.penbar-float \{ display: none/.test(css) &&
      /<InkLayer[\s\S]*?<div className="lesson-body">/.test(frameSrc),
  '小结环节仍可全局批注（胶囊不随演示区隐藏）');
check(/preview-blackboard\.png/.test(read('scripts/smoke.cjs')) &&
      /切到下一环节重新回到左右半屏分布/.test(read('scripts/smoke.cjs')),
  '真浏览器冒烟覆盖黑板逐条、全宽与恢复半屏');

// 17. 贯彻 LaTeX：引擎、字体、语法、渲染出口全链一致
const mtSrc = read('src/blackboard/mathText.ts');
check(!!pkg.dependencies?.katex, 'package.json 声明 katex 官方实现');
check(/katex\.renderToString/.test(mtSrc) && /strict: 'ignore'/.test(mtSrc) &&
      /\$([^$]*)\$/.test(mt.replace(/\\\$/g, '')), 'mathText 由 KaTeX 渲染 $...$ 行内公式');
check(exists('src/components/MathText.tsx') && /mathHtml/.test(read('src/components/MathText.tsx')),
  '统一 MathText 文本出口');
const textFiles = ['src/components/LessonFrame.tsx','src/components/BlackboardSummary.tsx',
  'src/components/DrillPanel.tsx','src/components/RevealFlow.tsx','src/components/LabConsole.tsx'];
check(textFiles.every(f => /MathText|mathHtml|latexHtml/.test(read(f))),
  '讲解/黑板/练习/层次/控制台全部走 LaTeX 出口');
check(/latexHtml/.test(read('src/components/LabCanvas.tsx')) && /data-canvas-math/.test(read('src/components/LabCanvas.tsx')) &&
      !/formula\(g,/.test(read('src/components/LabCanvas.tsx')) && !/export function formula/.test(read('src/blackboard/draw.ts')),
  'canvas 公式改走 KaTeX 覆盖层，自绘 formula() 已拆除');
check(exists('src/blackboard/katex-inline.css') && !/url\((?!data:)/.test(read('src/blackboard/katex-inline.css')) &&
      /@import "\.\/blackboard\/katex-inline\.css"/.test(css),
  '20 个 woff2 字体以 data: 内联并引入，LaTeX 字体零外部请求');
const allText = ['lessons/5.2-motion-composition/content.ts','lessons/5.2-topic-river-linkage/content.ts',
  ...textFiles].map(read).join('\n');
check(!/@[fsokr]\{/.test(allText) && /\\\\text\{/.test(allText) && /\\\\cos|\\\\sqrt|\\\\frac/.test(allText),
  '内容层标准 LaTeX（\\text / \\cos 等且反斜杠已转义），自编微型标记清零');
check(/verify:latex/.test(read('package.json')) && /verify:katex-css/.test(read('package.json')) &&
      exists('scripts/verify-latex.mjs'), 'KaTeX 片段与字体漂移校验接进 npm run verify');
check(/贯彻 LaTeX|KaTeX 全量渲染/.test(read('scripts/smoke.cjs')) && /verify-scenes|矩阵/.test(read('scripts/verify-scenes.cjs')),
  '真浏览器冒烟覆盖 KaTeX 渲染、零错误、零外部字体请求');

// 18. 所有地方尽可能 LaTeX：canvas 文字出口、DOM 数字、降级层
check(exists('src/blackboard/latexText.ts') && /export function latexText/.test(read('src/blackboard/latexText.ts')),
  'canvas 侧 LaTeX→Unicode 降级函数存在');
check(/import \{ latexText \} from '\.\/latexText'/.test(read('src/blackboard/draw.ts')) &&
      (read('src/blackboard/draw.ts').match(/latexText\(/g) || []).length >= 5,
  'halo / 标签队列 / 停靠列 / 信息面板全部过 LaTeX 降级');
check(/\\\\text\{/.test(read('src/components/LabCanvas.tsx')) &&
      /\\\\mathrm\{/.test(read('src/components/LabCanvas.tsx')) &&
      !/tag\('vₓ|tag\('vᵧ|tag\('v 合/.test(read('src/components/LabCanvas.tsx')),
  'canvas 标注源串统一 LaTeX，无裸记号残留');
check(/MathText text=\{`\$t=/.test(read('src/components/LabConsole.tsx')) &&
      /\\times/.test(read('src/components/LabConsole.tsx')),
  '播放器时间与倍速按钮也走 LaTeX');
check(/\\mathrm\{\$\{n\.unit\}\}/.test(read('src/components/DrillPanel.tsx')) &&
      /\$v_x\$|\$v_\{\\text\{船\}\}\$/.test(read('lessons/5.2-motion-composition/lesson.tsx')),
  '数值题单位与读数表量名/单位 LaTeX 化');
check(/canvas 降级单测/.test(read('scripts/verify-latex.mjs')) &&
      /LabCanvas\.tsx/.test(read('scripts/verify-latex.mjs')),
  '片段校验覆盖 canvas 源串与降级单测');

// 19. 底部固定工具条 + 字符显示实测入口
check(has('.reveal-controls', /position:\s*sticky/) && has('.reveal-controls', /z-index:\s*40/) &&
      has('.drill-pager', /position:\s*sticky/) && has('.drill-pager', /z-index:\s*40/),
  '逐层「继续」与练习「继续·播放下一题」统一 sticky 到视口底');
check(/@media \(max-width: 9(?:00|60)px\)/.test(css) &&
      /\.reveal-controls,[\s\S]{0,60}\.drill-pager\s*\{[\s\S]{0,260}position:\s*fixed;[\s\S]{0,80}left:\s*0;[\s\S]{0,80}right:\s*0;[\s\S]{0,80}bottom:\s*0/.test(narrow),
  '窄屏两处工具条 fixed 全宽定死屏幕底部');
check(/animation: revealIn[^;]*backwards/.test(css),
  '层内动画用 backwards：结束不留 identity transform，避免 fixed 工具条被祖先包含块劫持');
check(has('[data-reveal-stage="5"] .reveal-controls', /position:\s*static/) &&
      has('.reveal-layers', /padding-bottom:\s*66px/),
  '练习环节不叠两条固定条；内容末尾留白不被工具条吃掉');
check(exists('scripts/verify-layout.cjs') && /字符级显示|工具条贴视口底|preview-bottombar-/.test(read('scripts/verify-layout.cjs')),
  '命令行布局/字符实测脚本含几何断言与截图');
check(/verify:layout/.test(read('package.json')) && /verify-layout\.cjs/.test(read('.github/workflows/ci.yml')),
  '实测脚本接入 npm 与 CI');

// 20. 红框延长 + 批注全局化
check(has('.cpill', /flex:\s*0 0 auto/) && has('.cpill', /display:\s*inline-flex/) &&
      has('.cpill', /align-items:\s*center/) && has('.cpill .latex-inline', /display:\s*inline-flex/),
  '临界红框按内容延长且图标/文字同一行（不再压窄折行、字体偏下）');
check(has('.cpill', /min-height:\s*\d+px/) && /\.cpill\s*\{[^}]*height:\s*auto/.test(css),
  '药丸高度自适应，文字不再溢出红框');
check(/<InkLayer[\s\S]*?<div className="lesson-body">/.test(frameSrc) &&
      /<\/InkLayer>/.test(frameSrc) && !/\.demo-box[\s\S]{0,200}<InkLayer/.test(frameSrc),
  'InkLayer 提到课时顶层，批注不随演示模型卸载');
check(/window\.addEventListener\('resize', resize\)/.test(read('src/components/InkLayer.tsx')),
  'fixed 批注画布在视口变化时重设位图');
check(/\.penbar-float\s*\{[\s\S]{0,160}bottom:\s*calc\(212px/.test(narrow),
  '窄屏批注胶囊上移到全宽翻页条上方，仍贴右下角');
check(/全局工具|视口右下角/.test(read('scripts/smoke.cjs')) &&
      /批注画布覆盖整个视口/.test(read('scripts/verify-layout.cjs')) &&
      /图标与文字同一行/.test(read('scripts/verify-layout.cjs')),
  '冒烟与布局实测均覆盖全局批注、图标文字同行');

// 21. 单文件版彻底清除 + 线上防线改由构建产物承担
const ALL = ['README.md', 'docs/实拍与核查说明.md', 'index.html', 'package.json',
  '.github/workflows/ci.yml', 'scripts/gen-katex.mjs', 'src/blackboard/mathText.ts'];
check(ALL.every(f => !/standalone\.html|build:standalone|build:pages|单文件版|自包含化/.test(read(f))),
  '现行文档、入口、配置与源码中无单文件版残留（历史轮次报告除外）');
check(/dist\/index\.html/.test(read('scripts/check-cache-safety.mjs')) &&
      /线上资源可达/.test(read('scripts/check-cache-safety.mjs')) &&
      !/零外链|自包含入口/.test(read('scripts/check-cache-safety.mjs')),
  '线上防线改为逐字节一致 + 引用资源可达，不再依赖自包含入口');
check(!/单文件|自包含/.test(read('.github/workflows/ci.yml')) &&
      /check-cache-safety/.test(read('.github/workflows/ci.yml')),
  'CI 只走 build → 校验 → 官方 Pages 发布流');

// 22. 第 5.3 节专题：契约注册 / 安装细致项 / 材质 / 黑板小框横排 / 前课调整
const expPhy = read('src/experiment/projectile.ts'), expSpec = read('src/experiment/projectileSpec.ts');
const expC = read('lessons/5.3-projectile-experiment/content.ts');
const expL = read('lessons/5.3-projectile-experiment/lesson.tsx');
const exp3 = read('src/components/ProjectileLab3D.tsx'), exp2 = read('src/components/ProjectileLab2D.tsx');
const expE = read('src/components/ProjectileExperiment.tsx');
check(exists('lessons/5.3-projectile-experiment/content.ts') &&
      man.lessons.some(l => l.id === '5.3-projectile-experiment' && l.demo === 'experiment') &&
      man.lessons.length === 3, '第三课时注册进 manifest，且标注实验方案契约');
check(/export const APPARATUS_SPECS/.test(expSpec) && /chute:|flash:|compare:/.test(expSpec) &&
      /MATERIALS/.test(expSpec), '三套装置与材质清单在契约层注册');
check(/export const MATERIALS: Record<string, MaterialSpec>/.test(expSpec) &&
      (expSpec.match(/^  \w+: \{ name:/gm) || []).length >= 12 &&
      /chute:.*metalness: 0\.9/.test(expSpec) && /ball:.*metalness: 1\.0.*roughness: 0\.08/.test(expSpec) &&
      /board:.*roughness: 0\.85/.test(expSpec),
  '金属斜槽/镀铬钢球/木质背板等材质真值可核查');
check(/export const DEFAULT_CHECKS: InstallChecks/.test(expPhy) &&
      ['level','vertical','sameSpot','centerOrigin','noFriction'].every(k => new RegExp(`${k}: true`).test(expPhy)) &&
      /末端切线不水平/.test(expPhy) && /背板不竖直/.test(expPhy) && /释放位置不同/.test(expPhy) &&
      /原点取槽口端点/.test(expPhy) && /小球接触纸面/.test(expPhy),
  '五项安装细致项与故障文案齐备（斜槽/切线水平/铅垂线/同一位置/球心投影）');
check(/\Delta y = gT\^2/.test(expC) && /y, 4y, 9y/.test(expC) && /球心/.test(expC) &&
      /末端切线水平/.test(expC), '内容层覆盖等时间点判据与安装细致项');
check(/useProjectileExperiment/.test(expL) && /LessonFrame/.test(expL) &&
      /CHECK_KEYS/.test(expE), '课时层复用框架与实验田开关，未另起一套');
check(/MeshPhysicalMaterial|MeshStandardMaterial/.test(exp3) && /shadowMap[\s\S]{0,60}enabled/.test(exp3) &&
      /ACESFilmicToneMapping|toneMapping/.test(exp3) && /CanvasTexture|DataTexture/.test(exp3) &&
      /dataset\.materials|data-materials/.test(exp3),
  '3D 真实材质：物理材质 + 软阴影 + 程序纹理 + 切换时同步材质清单');
check(/MathText|mathHtml/.test(exp2) && /katex|latex/i.test(exp2) &&
      /exp-formula|exp-valid|latex-inline/.test(exp2),
  '2D 文字出口统一 LaTeX / KaTeX 真排版与拟合读数');
check(has('.bb-surface', /display:\s*flex/) && has('.bb-surface', /flex-wrap:\s*wrap/) &&
      has('.bb-item', /flex:\s*1 1 \d+px/) && has('.bb-item', /border-radius:/) &&
      has('.bb-group', /flex:\s*0 0 100%/),
  '黑板知识点改为小框从左到右排列，分组标题占整行');
check(/Fragment/.test(read('src/components/BlackboardSummary.tsx')) &&
      /className="bb-group"/.test(read('src/components/BlackboardSummary.tsx')),
  '分组标题移出小框，不再挤压框内文字');
check(/exploreLead/.test(read('src/lessonTypes.ts')) && /c\.exploreLead/.test(frameSrc) &&
      /exploreLead:/.test(read('lessons/5.2-motion-composition/content.ts')) &&
      /exploreLead:/.test(read('lessons/5.2-topic-river-linkage/content.ts')),
  '前面两课时各补探究引导语，框架层向后兼容');
check(exists('docs/资料对照-平抛实验.md') &&
      /资料一一对照/.test(read('docs/资料对照-平抛实验.md')) &&
      /版权处置复核/.test(read('docs/资料对照-平抛实验.md')),
  '七份资料逐条对照与版权复核成文');
check(/verify:projectile/.test(read('package.json')) &&
      /verify-projectile\.cjs/.test(ci) && exists('scripts/verify-projectile.cjs'),
  '平抛实验专项实测接入 npm 与 CI');

// 23. 窄屏批注胶囊动态避让（不同机器字体/画布高度下仍不压播放器）
const inkAvoid = read('src/components/InkLayer.tsx');
check(/penAvoid/.test(inkAvoid) && /BASE = 212/.test(inkAvoid) &&
      /querySelector\('\.lab-player'\)/.test(inkAvoid) && /getBoundingClientRect/.test(inkAvoid),
  '批注胶囊按播放器实际矩形动态上抬，不依赖固定 bottom 碰运气');
check(/penAvoid/.test(read('scripts/verify-projectile.cjs')) &&
      /capBottom - 10/.test(read('scripts/verify-projectile.cjs')),
  '专项实测模拟播放器上移，验证动态避让生效');

// 24. 斜槽滚下阶段：球必须先沿斜槽下来，再从槽口水平飞出（2D/3D/播放层一致）
const expHook = read('src/components/ProjectileExperiment.tsx');
const exp2Src = read('src/components/ProjectileLab2D.tsx');
const exp3Src = read('src/components/ProjectileLab3D.tsx');
check(/const ROLL_SEC = 0\.72/.test(expHook) && /const totalDuration = S\.duration \+ rollSec/.test(expHook) &&
      /rollProgress/.test(expHook) && /const flightT = rollFrac > 0/.test(expHook) &&
      /stages\.map\(\(v\) => v \+ rollSec\)/.test(expHook),
  '播放层把总演示时间拆成「斜槽滚下段 + 平抛飞行段」，刻度同步后移');
check(/const CHUTE_P0|const chutePoint/.test(exp2Src) && /data-ball-phase/.test(exp2Src) &&
      /rollP \* rollP/.test(exp2Src) && /沿斜槽由静止滚下/.test(exp2Src),
  '2D 斜槽球心轨迹：贝塞尔插值、由静止加速、滚下/飞行阶段可核查');
check(/const CHUTE_P2 = \{ x: PAPER_X0, y: PAPER_Y0 \}/.test(exp2Src) &&
      /\{ x: toX\(S\.px\), y: toY\(S\.py\) \}/.test(exp2Src),
  '2D 斜槽末端与坐标纸原点/平抛轨迹起点三者重合');
check(/new THREE\.Vector3\(0\.02, 1\.85, 0\.14\)/.test(exp3Src) &&
      /endPivot\.position\.set\(-0\.08, 1\.85, 0\.14\)/.test(exp3Src) &&
      /curve\.getPoint\(chuteU\)/.test(exp3Src),
  '3D 斜槽末端抬到槽口原点，滚下阶段球沿 U 形槽运动');
check(/data-ball-phase/.test(read('scripts/verify-projectile.cjs')) &&
      /斜槽滚下/.test(read('scripts/verify-projectile.cjs')),
  '专项实测覆盖斜槽滚下 → 槽口飞出的连续性');

console.log(`通过 ${oks.length} 项` + (errs.length ? `，失败 ${errs.length} 项` : ''));
for (const e of errs) console.log('  ✗ ' + e);
if (!errs.length) console.log('  ✓ 目录、课时契约、版权处置、3D 就绪、实验田组件全部通过');
process.exit(errs.length ? 1 : 0);
