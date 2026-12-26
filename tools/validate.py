#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
静态校验：目录、课时文件、内容字段、公式语法、加载顺序、3D 降级状态。

    python tools/validate.py            # 只校验
    python tools/validate.py --sync     # 先由 manifest.json 生成 assets/js/manifest.js，再校验

改完 manifest.json 或课时 data.json 后跑一次即可，不需要构建工具。
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
errs, oks = [], []


def ok(msg): oks.append(msg)
def bad(msg): errs.append(msg)
def check(cond, msg): (ok if cond else bad)(msg)


def read_json(p):
    try:
        return json.loads(p.read_text(encoding='utf-8'))
    except Exception as e:
        bad(f'{p.relative_to(ROOT)} 无法解析 JSON: {e}')
        return None


def sync_manifest(man):
    p = ROOT / 'assets/js/manifest.js'
    p.write_text('window.__MANIFEST = ' + json.dumps(man, ensure_ascii=False) + ';\n', encoding='utf-8')
    ok('已同步 assets/js/manifest.js')


def walk_strings(o, path='__JX'):
    if isinstance(o, str):
        yield path, o
    elif isinstance(o, dict):
        for k, v in o.items():
            yield from walk_strings(v, f'{path}.{k}')
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from walk_strings(v, f'{path}[{i}]')


def math_check(jx):
    n_dollar = n_brace = 0
    for path, s in walk_strings(jx):
        if s.count('$') % 2:
            bad(f'{path}: 公式定界符 $ 不成对')
        if s.count('{') != s.count('}'):
            bad(f'{path}: 公式大括号不平衡')
        for m in re.finditer(r'@([fsrk])\{', s):
            n_brace += 1
        n_dollar += s.count('$') // 2
    ok(f'公式语法：{n_dollar} 段公式、{n_brace} 个 @f/@s/@r/@k 占位符')


def main():
    man = read_json(ROOT / 'manifest.json')
    if man is None:
        return report()
    if '--sync' in sys.argv:
        sync_manifest(man)

    # 目录回退文件与 json 必须一致
    fb = ROOT / 'assets/js/manifest.js'
    if not fb.exists():
        bad('缺少 assets/js/manifest.js（本地 file:// 回退用），请跑 python tools/validate.py --sync')
    else:
        t = fb.read_text(encoding='utf-8').strip()
        m = re.fullmatch(r'window\.__MANIFEST\s*=\s*(\{.*\})\s*;\s*', t, re.S)
        check(m and json.loads(m.group(1)) == man, 'manifest.js 与 manifest.json 一致')

    check(bool(man.get('site', {}).get('title')), 'site.title 存在')
    check(bool(man.get('site', {}).get('headline')), 'site.headline 存在')
    lessons = man.get('lessons', [])
    check(bool(lessons), 'lessons 非空')
    ids = [l.get('id') for l in lessons]
    check(len(ids) == len(set(ids)), '课时 id 唯一')

    for l in lessons:
        d = ROOT / 'lessons' / l['id']
        pre = f"[{l['id']}]"
        for f in ('index.html', 'part.js', 'data.js', 'data.json', 'scenes.js'):
            check((d / f).exists(), f'{pre} 存在 {f}')
        check((ROOT / l.get('path', '')).exists(), f"{pre} path 指向的课时页存在")
        part_txt = (d / 'part.js').read_text(encoding='utf-8') if (d / 'part.js').exists() else ''
        check('window.__PART' in part_txt and 'ids' in part_txt, f'{pre} part.js 含 __PART/ids')

        jx = read_json(d / 'data.json')
        if jx:
            need = ['title', 'sub', 'goals', 'prior', 'intro', 'teach', 'explore', 'tasks', 'examples', 'sum', 'warn', 'quiz']
            miss = [k for k in need if k not in jx]
            check(not miss, f'{pre} 数据字段完整' + (f'（缺 {miss}）' if miss else ''))
            math_check(jx)
            intro = jx.get('intro', {})
            check(isinstance(intro.get('a'), int) and 0 <= intro['a'] < len(intro.get('opts', [])), f'{pre} 引入题答案在选项范围内')
            for i, q in enumerate(jx.get('quiz', [])):
                a, opts = q.get('a'), q.get('opts', [])
                if q.get('kind') == 'num':
                    check(isinstance(a, (int, float)) and 'tol' in q, f'{pre} quiz[{i}] 数值题含 tol')
                elif q.get('multi'):
                    check(isinstance(a, list) and all(0 <= x < len(opts) for x in a), f'{pre} quiz[{i}] 多选答案合法')
                elif opts:
                    check(isinstance(a, int) and 0 <= a < len(opts), f'{pre} quiz[{i}] 单选答案合法')
            ok(f'{pre} 内容规模：{len(jx.get("teach", []))} 讲授条目 / {len(jx.get("examples", []))} 例题 / {len(jx.get("quiz", []))} 小测')

        # 课时页：加载顺序 + 3D 降级断言
        html = (d / 'index.html').read_text(encoding='utf-8')
        body = html.split('<body>', 1)[-1]
        srcs = re.findall(r'<script src="([^"]+)"', body)
        want = ['../../assets/js/core.js', '../../assets/js/qicai2d.js', './scenes.js', './data.js', '../../assets/js/teach.js']
        check(srcs == want, f'{pre} 脚本加载顺序正确')
        check('class="no3d"' in html, f'{pre} 已标记 no3d 降级')
        loaded = set(re.findall(r'<script[^>]+src="([^"]+)"', html))
        for k in ('three-bundle', 'real3d.js', 'qicai3d.js'):
            check(not any(k in s for s in loaded), f'{pre} 课时页未加载 {k}')

    # 框架层完整性
    for f in ('assets/css/core.css', 'assets/css/teach.css', 'assets/css/index.css',
              'assets/js/core.js', 'assets/js/qicai2d.js', 'assets/js/teach.js', 'assets/js/index.js',
              'assets/js/real3d.js', 'assets/js/qicai3d.js', 'index.html', 'README.md'):
        check((ROOT / f).exists(), f'框架文件 {f} 存在')

    return report()


def report():
    print(f'通过 {len(oks)} 项' + (f'，失败 {len(errs)} 项' if errs else ''))
    for e in errs:
        print('  ✗ ' + e)
    if not errs:
        print('  ✓ 目录、内容、公式、加载顺序、3D 降级全部通过')
    return 1 if errs else 0


if __name__ == '__main__':
    sys.exit(main())
