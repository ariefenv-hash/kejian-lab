# 交互课件库（重构版）

把交互课件做成 **框架层 + 课时层**：框架统一维护主题、控件与教学流程，每节课只放自己的内容、参数与演示。纯静态、无后端、部署在 GitHub Pages；用实验田的 Material 3 Expressive 组件重建，并补上 **3D 虚拟实验** 视图。

> **先致谢**：感谢 Google 与 Material Design 团队开放 M3E 设计语言与 AOSP / MDC / MCU 源码真值；也感谢公开课件资料整理者提供了「框架层 + 课时层」「六环节教学流」与蜡块、渡河的演示切入点。完整的**版权处置说明**见 [CREDITS.md](CREDITS.md)。

线上：https://ariefenv-hash.github.io/kejian-lab/

---

## 一、这次做了什么

**上一版**是把公开单文件课件拆成多文件的静态站点，源码与内容整体沿用。**本版**改按较严格的版权口径重做：

| | 上一版 | 本版 |
|---|---|---|
| 实现 | 原包框架脚本 / 器材库 / 教学层 / 课时页 | 全部移除，改用实验田 drop-in 组件 + 本站自写 TSX |
| 内容 | 原课件的讲解、例题、题目文本 | 全部重撰（物理结论属公共学科知识） |
| 取色 | 固定 CSS 主题变量 | 实验田 `buildM3Theme`（HCT / ColorSpec）现场生成 10 套方案 |
| 控件 | 原生按钮与滑块 | 竖柄滑块 / 开关 / 涟漪 / 加载指示器，均为实验田组件 |
| 演示 | 原单文件内核 + Canvas 器材库 | 本站自写 `physics.ts` + Canvas 示意 + Three.js 虚拟实验 |
| 3D | 标记 `no3d` 降级、不加载 | **正常加载并渲染**，作为实物实验的替代 |

**保留的只有思路**：框架层 + 课时层、`manifest.json` 作为唯一目录数据源、六环节教学流（目标·导入 → 新知讲授 → 探究演示 → 例题精讲 → 课堂小结 → 课堂练习）、以及「矢量合成 / 渡河两类极值」这一演示逻辑的切入点。

### 本轮新增：专题课时《小船渡河与关联速度》

按**人教版第五章第 2 节**基准，汇集同步讲义、专题提升、学习笔记、练透、补充习题与一份课堂作业 PDF 中的对应专题，整合成第二个课时（`lessons/5.2-topic-river-linkage/`）：7 块新知（渡河三类情况 / 绳关联 / 杆关联 / 四步法）、5 道例题、**12 道分层练习**、以及渡河 / 绳关联 / 杆关联三个可拖动演示场景（2D 矢量图 + 3D 虚拟装置同参数切换）。

题目分「改编」与「摘取」，情景类题干一律重写、题签去掉，典型的模型数值与结论按自用口径保留。逐题标注见 [docs/专题资料来源与改编说明.md](docs/专题资料来源与改编说明.md)。

### 本轮新增：原资料特点全量补齐

重读最初那份单文件课件，把此前没做到的**演示格式 / 黑板样式 / 图画 / 功能 / 增强动画**逐项补齐，实现仍全部另写、控件仍走实验田组件：

- **演示格式**：播放器（播放 / 单步 / 回到开始 / 4 档倍速 / 关键帧刻度）、典型情景预设、5 个显示选项 chips、临界值三角与一键药丸、状态框、解题步骤条、读数表、折叠卡、全屏与 `?sec=` 单环节
- **黑板与图画**：**LaTeX 公式排版**（KaTeX，`\frac` / `\sqrt` / `\text{}` / 上下标，字体内联零外链）、halo 描边底衬、标签自动避让、坐标轴与刻度、矢量箭头与平行四边形、角度弧、频闪点与分运动投影、矢量圆与切线、精细器材图画（船 / 车 / 滑轮 / 直角槽）
- **功能与动画**：画笔批注（指针 / 画笔 / 橡皮 / 颜色 / 粗细 / 撤销 / 停笔自动拉直）、分层练习自动难度与随机抽题、提示 / 答案演示 / 数值填空题、逐帧播放与状态实时重算

逐项对照与差异见 [docs/原资料特点对照.md](docs/原资料特点对照.md)，实拍见 `docs/preview-enhanced.png`。

### 图标与过渡动画（补轮）

工具条不再用字符当图标：参照原资料那组工具图标的语义**逐个找回并重新绘制**（18 枚统一 24×24 SVG，currentColor），播放器、全屏、显示、临界、折叠、步骤等位置一并统一；顺手补回原资料有、本站之前缺的**工具条换侧**功能。

过渡动画只用「一点点」：曲线接实验田 `createPathInterpolator`，CSS 与 canvas 共用同一节奏——图标 popping、chips 与折叠展开、状态框闪入、步骤推进、切场景淡入；`prefers-reduced-motion` 自动收敛。详见 [docs/原资料特点对照.md](docs/原资料特点对照.md) 第七节，工具条特写见 `docs/preview-penbar.png`。

### 画面密度治理（补轮）

实拍发现小画布里公式、频闪编号、三支矢量标签、角度弧、预测句同时铺开会「挤作一团」。改为**三分区 + 右侧停靠标签列**：顶部信息条放公式摘要，底部提示条放预测/操作提示，主体只画几何；矢量标签经细虚线引导线连到右侧固定泊位，箭头按主体区尺度舒展，轨迹与频闪点限幅不越列，频闪编号密集时自动省略。显示选项默认只开两层，五个开关仍可手动全开。详见 [docs/原资料特点对照.md](docs/原资料特点对照.md) 第八节。

### 3D 船超界与二次稀释（补轮）

3D 渡河此前用固定线性尺度，河宽 200 m 时船会跑到水池外数倍距离。现改为按河宽映射到水池可航行区并双向夹限，轨迹起点、三支箭头长度与渡河方向一并对齐；`smoke.cjs` 在切到 3D 渡河、时间轴拖到后段后核对船坐标，实拍见 `docs/preview-3d-river.png`。

对照原资料再做一次减法：去掉满屏网格、锯齿波纹、长虚线引导线与胶囊底板，水面改稀疏水平虚线，右侧只留轻量小字标签列，信息条单行、底部提示按需、频闪默认关，矢量反而加长。显示选项默认只开「速度合成」一层。详见 [docs/原资料特点对照.md](docs/原资料特点对照.md) 第九节。

### 全开态：层数越多，画布越会「长」（补轮）

辅助显示不是靠默认关层来避挤的——**五层全开仍然完整且好看**。`active` 层数同时驱动信息条高度、右侧信息栏宽度与画布高度（单层 432px → 全开 612px）：单层/双层走轻量小字列，三层以上切到结构化信息面板（矢量图小卡 + 矢量/读数/判据三组，色条对应箭头、数值右对齐），主体只画几何、公式只在信息条、预测与层数反馈在提示条。面板条目自动收紧行高但不丢条目，`data-panel-rows` / `data-panel-drawn` 可核；极端漂移构型会标注横向压缩比。全开实拍见 `docs/preview-all-layers.png`，逐项说明见 [docs/原资料特点对照.md](docs/原资料特点对照.md) 第十节。

### 更多物理模型如何保证显示无虞

新增模型走「注册即受检」：先在 `src/sceneContract.ts` 声明参数范围、3D 世界边界与信息分组，2D/3D 渲染共用这份真值；`npm run verify` 静态检查接线，`npm run verify:scenes` 用真 Chrome 按**场景 × 参数两端 × 五层全开 × 播放终点 × 2D/3D × 明暗 × 390px**逐格巡检（当前 114 项 / 0 失败，证据 `docs/verify-scenes.json`），CI 每次 push 都跑。完整六步与坑位对照见 [docs/新增演示模型指南.md](docs/新增演示模型指南.md)。

### 排版稳定性（补轮）

批注栏不再参与文档流往下堆组件：默认收成画布右下角一个「批注」胶囊，点击从胶囊**向上**展开固定宽度的工具面板，角位不漂移；所有控件收进一张等宽行面板（统一内边距与细分隔线），左右两列等高。真浏览器核对胶囊展开前后坐标差 <1px、浮层锚点、控件行数与列高差。见 [docs/原资料特点对照.md](docs/原资料特点对照.md) 第十二节与 `docs/preview-layout.png`。

### 逐题练习与交互递进（补轮）

课堂练习改成**一次一题**：进度条 + 题号导航（未答/对/错/当前）+ 三段式「读题 → 作答 → 反馈解析」+ 分步提示 + 上/下一题 + 键盘 ← →，不再把题干与答案一次铺到底；数值填空收进折叠「附加关」。解题四步也可手动逐步推进。小船简图由「三角帆」换成**窄长多边形船体 + 舱室 + 梯形帆**（2D/3D 同步），信息面板矢量图小卡补了箭头端点。批注胶囊改用主色实心，实测 1280px 与 390px 都稳在画布右下角且一眼可见。逐项说明见 [docs/原资料特点对照.md](docs/原资料特点对照.md) 第十三节。

### 姿态映射（补轮）

船体姿态改为**统一角度映射**：直行时船首正对对岸（竖直），向上游/左偏多少度就等比左倾多少度，2D 与 3D 共用 `sceneContract.ts` 的 `orientation` 声明；顺带修对了 `physics.ts` 的偏角符号链与「垂直到达」预设。真浏览器朝向矩阵 14 项加入巡检（合计 128 项），实拍 `docs/preview-heading-{left,straight,right}.png`。后续模型怎么选 `source`/`base`/`gain`、竖直平面如何扩契约，见 [docs/新增演示模型指南.md](docs/新增演示模型指南.md) 与对照文档第十四节。

### 逐层揭示与全屏涂鸦（补轮）

所有涉及题目或分条阐述的板块统一走 `RevealFlow`：默认只出现第 1 层，点「继续 · 播放下面的内容」逐层累积呈现，层内条目再依次浮现（两级层次）；例题按「题干 → 分步解析 → 答案」三层，练习由「继续 · 播放下一题」逐题推进。**绘画板用于全屏涂鸦**：全屏时画笔层覆盖整个视口，批注胶囊仍固定右下角，讲解控制条 sticky 常驻且浮在画笔层之上，涂鸦中也能翻页。逐项说明见 [docs/原资料特点对照.md](docs/原资料特点对照.md) 第十五节，实拍 `docs/preview-reveal-*.png`、`docs/preview-fullscreen-ink.png`。

### 课堂小结黑板（补轮）

小结条目扩充（基础 8 条 / 专题 10 条，另含易错警示），改用**扁平主题的仿真黑板**：深色面由 M3 变量派生，无木框纹理与拟物阴影；**点击黑板空白区域逐条出现**知识点总结（空格 / N 键亦可）。该表现形式只在小结环节**占满左右**，切到下一环节自动回到两列半屏分布。说明见 [docs/原资料特点对照.md](docs/原资料特点对照.md) 第十六节，实拍 `docs/preview-blackboard*.png`。

### 贯彻 LaTeX（补轮）

全站公式统一以 **LaTeX 书写、KaTeX 官方实现渲染**：内容层 148 段行内公式（`$...$` 定界，`\text{船}` 这类中文下标、`\frac` / `\sqrt` / `\cos` 标准语法），讲解、题目、解析、小结黑板、状态框、步骤条、读数表、临界药丸都走同一个 `MathText` 出口；canvas 信息条公式改由同位置的 KaTeX HTML 覆盖层排版（实现绕道、视觉更准）。此前自编的 `@f{}` / `@r{}` 微型标记与自绘 `formula()` **全部拆除、零残留**。

KaTeX 0.16.22 全量引入，20 个 woff2 字体由 `scripts/gen-katex.mjs` 压成 `data:` URI 内联 CSS，因此单文件版、`file://` 直开、线上首页都**零外部请求**；`npm run verify` 含 LaTeX 片段解析与字体漂移校验，真浏览器专项覆盖零解析错误、分式/根号真排版、内联字体加载。逐项说明见 [docs/原资料特点对照.md](docs/原资料特点对照.md) 第十七节，实拍 `docs/preview-latex.png`。

### 所有地方尽可能 LaTeX（补轮）

第 17 轮的 LaTeX 只覆盖内容层与 DOM 出口；本轮把**剩余文字出口全部收口**：canvas 侧新增 `latexText()` 降级函数，`halo` / 标签队列 / 停靠列 / 信息面板四个出口自动过降级，40+ 处标注源串统一写成 LaTeX（`$v_{\text{合}}$`、`$\theta=53^\circ$`、`$t_{\min}$` 等）；DOM 侧播放器时间、倍速、读数表量名/单位、数值填空单位也走 KaTeX。**全站以 LaTeX 书写，DOM 真排版、canvas 降级呈现**，纯中文叙述与实验田滑块标签不改（守住 drop-in 44/44 一致）。校验扩到 290 段片段 / 4 例降级单测 / 真浏览器 111 项。见 [docs/原资料特点对照.md](docs/原资料特点对照.md) 第十八节。

### 底部工具条与字符实测（补轮）

长内容逐层展开后不用再翻到底点「继续」：逐层控制条与练习翻页条统一 sticky / 窄屏 fixed 全宽定死视口底部，末尾留白保证内容不被压住；顺带修掉 `revealIn` 动画 `both` 留下的 identity transform 劫持 fixed 包含块的真 bug。验收不只跑断言：`scripts/verify-layout.cjs` 在三视口展开全部层，读 DOM 几何 + 34 个文字样本（文本/rect/字号/颜色/裁切/越界）并落 9 张截图，含截图里那块红字区域与状态框。详见 [docs/原资料特点对照.md](docs/原资料特点对照.md) 第十九节、`docs/verify-layout.json`。

## 二、3D 到底替代什么（重要）

**不是**「网页加载不了 Three.js」——Three.js 是正常依赖，WebGL 正常渲染，课时页随时可用开关切到实物模式。

**替代的是课堂里做不了的实物实验**：没有水槽、玻璃管、可测速的小船，就很难让学生亲手改变水速与船头方向、反复观察。3D 虚拟装置补的正是动手观察这一环。两种视图共用 `src/physics.ts` 的同一组参数：

- **2D 示意**：矢量箭头、平行四边形、轨迹，适合讲清关系；
- **3D 虚拟实验**：可旋转的装置与运动过程，适合替代实物实验。

## 三、目录结构

```
kejian-lab/
├── index.html / vite.config.ts / tsconfig.json   Vite 入口与构建
├── manifest.json                                唯一目录数据源
├── src/
│   ├── App.tsx            路由 + 主题状态（home / lesson / appearance / about）
│   ├── theme.ts           实验田 HCT 取色 → --m3-* 变量，10 套方案
│   ├── physics.ts         本站自编：运动合成 / 渡河极值 / 绳·杆关联速度（纯函数）
│   ├── styles.css         本站布局层，颜色只认 --m3-*
│   ├── lessonTypes.ts     课时层契约
│   ├── components/        首页 / 教学框架 / 2D 画布 / 3D 视图 / 控件封装
│   └── drop-in/           实验田 M3E 组件包（44 文件，原样复制，随包自带 verify.mjs）
├── lessons/<id>/
│   ├── lesson.tsx         课时装配：环节、参数、控件、演示
│   └── content.ts         自编教学内容与分层练习
├── scripts/
│   ├── validate.mjs       目录 / 契约 / 版权处置 / 3D 就绪 / 部署缓存安全 / 组件引用校验
│   ├── smoke.cjs           真 Chrome 端到端冒烟
│   └── check-cache-safety.mjs  部署后校验：线上首页 = 本次发布产物（硬判据）
├── docs/                  冒烟截图与说明
└── .github/workflows/ci.yml  校验 → 构建 → 冒烟 → 部署 gh-pages
```

## 四、新增一节课（最低成本）

框架层**不用动**：

1. 复制 `lessons/5.2-motion-composition/` 成 `lessons/<新id>/`，改 `lesson.tsx`（参数与演示）和 `content.ts`（内容与题目）；
2. 在 `manifest.json` 的 `lessons` 追加一条（字段照现有那条）；
3. `npm run verify && npm run build`，push。

`App.tsx` 用 `import.meta.glob('../lessons/*/lesson.tsx')` 自动发现课时；首页统计、搜索框、标签 chips 全部从 manifest 派生，不用手改。**push 即由 CI 校验并自动上线**。

## 五、本地运行与验证

```bash
npm install --registry=https://mirrors.cloud.tencent.com/npm/
npm run dev            # http://127.0.0.1:8765
npm run verify         # 静态校验 + drop-in 自检 + tsc
npm run build          # → dist/（相对路径，子路径可用）
python3 -m http.server 8765 --directory dist
NODE_PATH=<playwright 安装目录>/node_modules CHROME_PATH=/usr/bin/google-chrome \
  node scripts/smoke.cjs http://127.0.0.1:8765
```

CI 每次 push / PR 跑 `verify → build → 单文件同步校验 + 线上入口自包含化 → smoke`，通过后走**官方 Pages Actions 发布流**（`configure-pages@v5` / `upload-pages-artifact@v3` / `deploy-pages@v4`）部署 `dist/`。

> **部署口径（重要）**：早期用 `peaceiris/actions-gh-pages` 以 `GITHUB_TOKEN` 推 `gh-pages` 分支，这种 push **不会产生 `pages-build-deployment`**，导致线上一直停在 `ce247d1` 的开发入口 `index.html`（引用 `/src/main.tsx`）而白屏，CI 却全绿。现改为 OIDC + artifact 的官方发布流，并在部署后跑 `check-cache-safety.mjs`，以「线上首页与 `dist/index.html` 逐字节一致、不含 `/src/main.tsx`、零外链」为硬判据。`gh-pages` 分支仅作为历史归档保留，不再承担发布。冒烟覆盖：首页搜索与标签、**两个课时**的六环节与三场景切换、2D 画布、**3D 真实渲染与 WebGL**、实验田竖柄无原生 range、练习即时反馈（3 + 12 题）、10 套方案与明暗重算、关于页口径、390px 零横向溢出、**单文件版 file:// 直开与开发入口白屏兜底**，以及零 pageerror / 零 HTTP≥400。

## 七、白屏排查与单文件版

**白屏最常见的原因不是站点坏了**：仓库根的 `index.html` 是 **Vite 开发入口**，`/src/main.tsx` 是 TypeScript 源码，必须经 Vite 编译。直接双击这个 HTML、或只用静态服务器托管它，脚本会 404，`#root` 为空 → 看起来就是白屏（DevTools 里能看到 `Failed to load resource: 404 src/main.tsx`）。另外用 `file://` 打开构建产物 `dist/index.html` 也会被 Chrome 的 CORS 策略拦住 ES module，同样白屏。

两条防护已落地：

1. **兜底提示**：`index.html` 内置一段轻量脚本，`#root` 长时间为空时显示中文说明卡，列出线上地址、`standalone.html`、`npm run dev`、`npm run build` 四个出口，并把检测到的失败资源写进卡片。线上 `dist/index.html` 也带同一层保护。
2. **`standalone.html`（单文件版）**：额外做一次 IIFE 构建，把所有动态 import 与 CSS 内联进一个 HTML（约 959 KB）。**双击即可用**：不需要 npm、不需要服务器、不受 `file://` 的 module CORS 限制，组件、取色、两个课时与 3D 虚拟实验全部可用。复制这一个文件到任何目录都能跑，是成本最低的迁移方式。
3. **线上入口也自包含**：`npm run build:pages` 把同一份内容写为 `dist/index.html` 再发布。线上首页不再发起任何 `./assets/...` 请求，因此 CDN 传播、旧 bundle 缓存、module CORS、chunk 404 都不可能再造成空白；`dist/assets/` 仍随部署保留，供仍持有旧 `index.html` 的客户端使用。

> 若浏览器仍持有一份旧缓存的 `index.html`，带查询串访问即可绕过缓存键：`https://ariefenv-hash.github.io/kejian-lab/?v=2`。

```bash
npm run build:standalone   # 由源码重新生成 standalone.html
npm run build:pages        # 生成单文件版并写为线上入口 dist/index.html
```

CI 每次会重新生成并与提交版本做 `git diff --exit-code`，防止单文件版与源码漂移；`validate.mjs` 另断言它零外链、含完整内联代码，冒烟断言线上入口 `script[src]` / `link[rel=stylesheet]` 为 0。

## 八、如实说明

- 3D 装置是**教学示意用的简化模型**（蜡块场景为透明管 + 小球 + 轨道，渡河场景为锥体船 + 平面河面，关联场景为滑轮/绳/直角槽 + 小球），用于替代动手观察，不宣称与真实实验器材一致；物理量与 2D 视图同源。
- `three` 用官方 `0.180.0` **全量发行版**（1117 个文件，含 WebGPU / TSL / 375 个 `examples/jsm` addons），从 npm 镜像安装，不是精简子集；当前课件只 import 主模块与 `OrbitControls`，其余模块保留给后续课时扩充用。
- 本站不收录教材扫描件、真题原图等第三方素材；基础课时内容自编，专题课时按自用口径摘取典型数值与结论并重写情景题干，授权范围见 [CREDITS.md](CREDITS.md)。
- 实拍与核查明细见 [docs/实拍与核查说明.md](docs/实拍与核查说明.md)；白屏排查与部署缓存安全见 [docs/白屏排查与部署缓存安全.md](docs/白屏排查与部署缓存安全.md)。
