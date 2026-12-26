# 物理交互课件库（静态站点）

把单文件交互课件还原成**框架层 + 课时层**的多文件项目：框架不动，每节课只换演示模型、教学内容与题目。纯静态，无构建、无后端，双击可用，也可直接部署 GitHub Pages。

> 3D 实物模式已做**降级**：不加载 Three.js，示意模式、演示模型、画笔、分层练习、教学流程全部完整可用。

---

## 目录结构

```
kejian-lab/
├── index.html                 主菜单：站点介绍 + 课时索引 + 搜索/标签筛选
├── manifest.json              唯一目录数据源（站点信息 + 课时元数据）
├── assets/
│   ├── css/
│   │   ├── core.css           内核样式：主题变量、布局、控件、画笔、播放器
│   │   ├── teach.css          教学层样式：一屏左讲右演、板书、例题、题图动画
│   │   └── index.css          主菜单样式（h- 前缀）
│   ├── js/
│   │   ├── core.js            公式引擎 + 通用内核（环节切换/画布循环/画笔/全屏/主题/控件）
│   │   ├── qicai2d.js         Q：2D 统一器材库
│   │   ├── teach.js           教学层：目标导入→讲授→探究→例题→小结→练习
│   │   ├── index.js           主菜单逻辑
│   │   ├── manifest.js        manifest.json 的同步副本（file:// 回退用）
│   │   ├── real3d.js          K3：Three.js 渲染器【可选，默认不加载】
│   │   └── qicai3d.js         Q3：3D 器材库【可选，默认不加载】
│   └── lib/                   放 three-bundle.js 的位置（当前为空）
├── lessons/
│   └── 5.2-motion-composition/
│       ├── index.html         课时页：只负责按序组装脚本
│       ├── part.js            window.__PART：标题、环节 ids、练习题型正则
│       ├── scenes.js          课时模型层：场景 + 题目生成器 + K.run 启动
│       ├── data.js            window.__JX：结构化教学内容
│       └── data.json          同内容的 JSON（校验 / 外部工具读取用）
└── tools/
    ├── split_html.py          从单文件课件拆出新课时（框架层不覆盖）
    ├── validate.py            目录/内容/公式/加载顺序/降级状态校验
    ├── smoke.cjs              浏览器端到端冒烟测试（Playwright）
    ├── preview-home.png       主菜单渲染截图
    └── preview-lesson.png     课时页渲染截图（教学层「目标·导入」）
```

## 加载顺序（不可调整）

课时页 `lessons/<id>/index.html` 只是组装器，顺序与原始单文件的构建拼接顺序一致：

```
part.js  →  core.js  →  qicai2d.js  →  scenes.js  →  data.js  →  teach.js
 配置        内核         器材库        模型+启动      内容        教学层
```

顶层 `const` / `function` 在经典脚本中跨 `<script>` 共享全局词法环境，所以拆成多个文件后语义与单文件完全相同。`K.run()` 在 `scenes.js` 末尾执行，会用 `document.body.innerHTML` 生成课件外壳，因此**课时页 body 里不要放任何静态元素**。

## 3D 降级策略

| 项 | 当前状态 |
|---|---|
| `three-bundle.js` | 不引入，`window.THREE === undefined` |
| `real3d.js` / `qicai3d.js` | 保留为可选文件，课时页不加载 |
| `<html class="no3d">` | 隐藏「示意/实物」切换入口 |
| 内核保护 | `typeof K3 !== 'undefined'`、无 `cfg.real` 时不建 3D 上下文 |
| `build3` 回调 | 惰性代码，仅在实物模式触发 |

代码已完整保留，未删改逻辑。若要恢复实物模式：把依赖放进 `assets/lib/three-bundle.js`，在课时页 head 加
`<script defer src="../../assets/lib/three-bundle.js"></script>`，在 `scenes.js` 的 `K.run({...})` 配置里加 `real: true`，并去掉 `no3d` 类、加回两个可选脚本标签。

## 新增一节课（4 步）

1. **拆**：把手上的同系列单文件课件拆成课时层
   ```bash
   python tools/split_html.py <源文件.html> <课时id>
   ```
   框架层默认不覆盖；只有确认源文件框架升级了才加 `--force-framework`。
2. **登记**：在 `manifest.json` 的 `lessons` 里加一条（`id` 要与目录名一致，填 `no/title/sub/book/chapter/minutes/tags/sections/flow/path`）。
3. **同步**：`python tools/validate.py --sync`（由 manifest.json 生成 `assets/js/manifest.js`，并完成全部校验）。
4. **验收**：`node tools/smoke.cjs`（需先起静态服务器，且本机有 Chromium）。

`flow` 字段是教学环节的显式化（目标·导入 → 新知讲授 → 探究演示 → 例题精讲 → 课堂小结 → 课堂练习），主菜单会直接展示，方便按课时查看结构。

## 内容替换速查

改内容几乎只需要动 `data.json` / `data.js`：

| 字段 | 作用 |
|---|---|
| `goals` / `prior` | 学习目标（带核心素养 tag）、温故知新 |
| `intro` | 情境引入 + 预测选择题 + 揭晓文案 |
| `teach` | 讲授条目，`h` 小节标题、`t` 正文、`n` 注释、`y` 旁注、`demo` 联动演示 |
| `explore` | 探究变量 `vars`、输出 `outs`、`path`/`plot` 图像、结论 `note` |
| `tasks` | 课堂任务，用 `tab` 指向模型环节 |
| `examples` | 例题：`stem` 题干、`fig.svg` 矢量图、`steps` 分步解答、`ans`、`demo` |
| `sum` / `warn` | 课堂小结、易错警示 |
| `quiz` | 小测：`lv` 难度、`kind:"num"` 数值题（`a` + `tol`）、`multi` 多选、`exp` 解析 |

**公式语法**：`$…$` 定界，`@f{分子}{分母}` 分式、`@s{…}` 根号、`@r{…}` 正体、`@k{…}` 强调。HTML 与 Canvas 共用一套，校验脚本会检查括号平衡。

**模型层**才是需要写代码的地方：新场景在 `scenes.js` 里按 `setup / step / draw / down / theme` 等约定新增一个环节对象，并注册进 `K.run({ sections: [...] })`；器材优先复用 `qicai2d.js` 的 `Q`。

## 本地运行与部署

```bash
# 本地（推荐，避免 file:// 的 fetch 限制）
python3 -m http.server 8765
# 打开 http://127.0.0.1:8765/
```

直接双击 `index.html` 也能看：主菜单会自动回退到 `assets/js/manifest.js`；进入课时页后所有资源都是相对路径的 `<script src>` / `<link>`，不依赖 fetch。

GitHub Pages：把仓库根目录（或本目录内容）设为 Pages 源即可，仓库里放一个空的 `.nojekyll` 可避免 Jekyll 处理。所有路径均为相对路径，放在子路径下也能工作。

```bash
python tools/validate.py --sync     # 内容校验
node tools/smoke.cjs                # 浏览器冒烟测试（可设 CHROME_PATH）
```

## 仓库与持续校验

- **线上地址**：https://ariefenv-hash.github.io/kejian-lab/ （仓库 `main` 根目录即 Pages 源，`.nojekyll` 生效，push 即上线；全部相对路径，子路径可用）
- **CI**（`.github/workflows/ci.yml`）：每次 push / PR 跑 `python tools/validate.py` + 真浏览器 `tools/smoke.cjs`，校验目录、内容字段、公式括号、脚本加载顺序、3D 降级状态、主菜单搜索与标签筛选、课时页教学层与画布，以及零 pageerror / 零 HTTP≥400。
- **本地复跑**（第一次需装 playwright；浏览器用本机 Chrome）：

  ```bash
  npm install --prefix /tmp/kj-ci --no-save --no-package-lock playwright
  NODE_PATH=/tmp/kj-ci/node_modules CHROME_PATH=$(command -v google-chrome || command -v chromium) \
    node tools/smoke.cjs http://127.0.0.1:8765
  ```

  `smoke.cjs` 会刷新 `tools/preview-home.png` / `preview-lesson.png` 两张渲染截图。

### 后续加课时：仓库里最短的路径

框架层（`assets/`、`index.html`、`tools/`）不用动：

1. `python tools/split_html.py <新课件.html> <课时id>` 生成 `lessons/<课时id>/` 五个文件；
2. 在 `manifest.json` 的 `lessons` 追加一条（字段照抄现有那条，`path` 指向新课时页）；
3. `python tools/validate.py --sync`（同步 `assets/js/manifest.js`，`file://` 双击可用靠它）；
4. push → CI 自动守口径，Pages 自动更新首页索引（搜索框、标签 chips、统计数字都从 manifest 派生）。

所以「填充课时」实际只需 **新增一个目录 + 改一处 manifest**，首页不用手改。

## 两点提醒

- 原始单文件带「学科网（zxxk.com）版权所有」标记，拆分后的框架代码与内容请按原授权范围使用；公开 Pages 仓库尤其要注意教材扫描件、真题原图的版权。
- `data.js` 与 `data.json`、`manifest.json` 与 `manifest.js` 是两份同步副本；改完记得跑 `--sync`，校验脚本会比对一致性。
