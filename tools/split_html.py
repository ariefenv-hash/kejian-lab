#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
把「单文件交互课件 HTML」拆成多文件静态项目。

用法：
    python tools/split_html.py <源文件.html> <课时id> [--force-framework]

行为：
  - 框架层（assets/）默认只在缺失时生成，不覆盖手工改动；加 --force-framework 才覆盖。
  - 课时层（lessons/<课时id>/）每次重新生成：part.js / scenes.js / data.js / index.html。
  - 3D 相关代码切成两个「可选文件」（real3d.js / qicai3d.js），课时页默认不加载，即 3D 降级。

原理：
  单文件是构建产物，内部按固定顺序拼接了若干顶层脚本块：
    公式引擎+内核 / K3三维渲染 / Q二维器材库 / Q3三维器材库 / 课时场景 / 教学数据 / 教学层
  顶层 const/function 在经典脚本中跨 <script> 共享全局词法环境，
  因此按原来的顺序用多个 <script src> 加载，语义与单文件完全一致。
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# 单文件里的固定行号边界（1-based，含端点）；源文件结构变化时在此调整
B = {
    "core_css": (12, 220),        # 12 行含 "<style>" 前缀
    "core_js": (227, 1127),       # 公式引擎 + 通用内核 K/PAL
    "real3d_js": (1129, 1288),    # K3：three.js 渲染器（可选）
    "qicai2d_js": (1290, 2272),   # Q：2D 器材库
    "qicai3d_js": (2274, 2915),   # Q3：3D 器材库（可选）
    "scenes_js": (2917, 3686),    # 课时场景 + K.run 启动
    "teach_css": (3689, 3930),    # 3689 行含 "<style id=...>" 前缀
    "data_line": 3932,            # 整行：<script id="jx-data">window.__JX = {...};</script>
    "teach_js": (3933, 4625),     # 3933 行含 "<script id=jx-js>" 前缀
}


def seg(lines, a, b):
    return "\n".join(lines[a - 1:b])


def strip_tag(text, tag):
    return re.sub(r"^\s*<" + tag + r"[^>]*>", "", text, count=1)


def put(path, text, overwrite=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and not overwrite:
        return False
    path.write_text(text.rstrip() + "\n", encoding="utf-8")
    return True


def extract_part(lines):
    for ln in lines[:20]:
        m = re.search(r"window\.__PART\s*=\s*(\{.*?\});", ln)
        if m:
            return json.loads(m.group(1))
    return None


def extract_jx(line):
    m = re.search(r"window\.__JX\s*=\s*(\{.*\});\s*</script>\s*$", line)
    if not m:
        raise SystemExit("未能在 data_line 提取 window.__JX，请检查源文件结构")
    return json.loads(m.group(1))


def lesson_page(part, lesson_id):
    """课时页：只负责按序组装，不含任何业务逻辑。"""
    title = part.get("title", lesson_id)
    return f'''<!doctype html>
<html lang="zh-CN" class="no3d">
 <head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <title>{title}</title>
  <link rel="icon" href="data:,">
  <!-- 3D 降级：不加载 three-bundle.js，也不加载 real3d.js / qicai3d.js。
       no3d 类会隐藏「示意/实物」切换入口；内核里 typeof K3 !== 'undefined' 做了保护。 -->
  <link rel="stylesheet" href="../../assets/css/core.css">
  <link rel="stylesheet" href="../../assets/css/teach.css">
  <script>/*site-theme*/try{{var t=new URLSearchParams(location.search).get("theme");if(t)document.documentElement.setAttribute("data-theme",t);}}catch(e){{}}</script>
  <script src="./part.js"></script>
 </head>
 <body>
  <!-- 加载顺序不可调整：与原单文件构建顺序一致 -->
  <script src="../../assets/js/core.js"></script>
  <script src="../../assets/js/qicai2d.js"></script>
  <script src="./scenes.js"></script>
  <script src="./data.js"></script>
  <script src="../../assets/js/teach.js"></script>
 </body>
</html>
'''


def main():
    if len(sys.argv) < 3:
        raise SystemExit("用法: python tools/split_html.py <源文件.html> <课时id> [--force-framework]")
    src, lesson_id = Path(sys.argv[1]), sys.argv[2]
    force = "--force-framework" in sys.argv
    lines = src.read_text(encoding="utf-8").splitlines()
    part = extract_part(lines)
    jx = extract_jx(lines[B["data_line"] - 1])
    if not part:
        raise SystemExit("未能提取 window.__PART")

    made = []

    def w(rel, text, overwrite=force):
        if put(ROOT / rel, text, overwrite):
            made.append(rel)

    # ---------- 框架层 ----------
    css = ".no3d #realSeg,.no3d .realseg{display:none!important}\n" + strip_tag(seg(lines, *B["core_css"]), "style")
    w("assets/css/core.css", css)
    w("assets/css/teach.css", strip_tag(seg(lines, *B["teach_css"]), "style"))
    w("assets/js/core.js", seg(lines, *B["core_js"]))
    w("assets/js/qicai2d.js", seg(lines, *B["qicai2d_js"]))
    w("assets/js/real3d.js", seg(lines, *B["real3d_js"]))     # 可选，默认不加载
    w("assets/js/qicai3d.js", seg(lines, *B["qicai3d_js"]))   # 可选，默认不加载
    w("assets/js/teach.js", strip_tag(seg(lines, *B["teach_js"]), "script"))

    # ---------- 课时层 ----------
    d = f"lessons/{lesson_id}/"
    w(d + "part.js", "window.__PART = " + json.dumps(part, ensure_ascii=False) + ";", True)
    # data.js 保留 JS 字面量写法，便于直接编辑；同时另存一份 data.json 供校验/外部读取
    w(d + "data.js", "window.__JX = " + json.dumps(jx, ensure_ascii=False) + ";", True)
    w(d + "data.json", json.dumps(jx, ensure_ascii=False, indent=2), True)
    w(d + "scenes.js", seg(lines, *B["scenes_js"]), True)
    w(d + "index.html", lesson_page(part, lesson_id), True)

    print("生成/更新：")
    for m in made:
        print("  " + m)
    print(f"\n课时目录: {ROOT / d}")
    print(f"环节: {part.get('ids')}")
    print(f"数据字段: {', '.join(jx.keys())}")


if __name__ == "__main__":
    main()
