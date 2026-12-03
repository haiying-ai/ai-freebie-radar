# -*- coding: utf-8 -*-
"""
图标后处理（2026-12-03）：
1) 自动裁掉透明边距，把图形放大到画布 88%（源仅 32px 的 favicon 也能撑满格子）
2) 检测「白色/近白图形」→ platform-logos.json 写 dark_bg=true，出图时垫品牌色深底
3) SVG 不动（node-canvas 直接渲染）
"""
import json, io, os, glob
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
mp = 'data/platform-logos.json'
m = json.load(io.open(mp, 'r', encoding='utf-8'))

for name, v in m.items():
    f = v.get('file')
    if not f or f.endswith('.svg'):
        continue
    p = os.path.join('assets', 'logos', f)
    if not os.path.exists(p):
        continue
    im = Image.open(p).convert('RGBA')
    bbox = im.getbbox()
    if not bbox:
        continue
    crop = im.crop(bbox)
    # 白色图形检测：不透明像素中近白占比
    px = list(crop.getdata())
    solid = [q for q in px if q[3] > 200]
    if solid:
        white = sum(1 for q in solid if q[0] > 232 and q[1] > 232 and q[2] > 232)
        if white / len(solid) > 0.72:
            v['dark_bg'] = True
    # 裁边放大：内容不足画布 70% 就重排到 88%
    if crop.width < 112 or crop.height < 112:
        canvas = Image.new('RGBA', (160, 160), (0, 0, 0, 0))
        scale = min(140 / crop.width, 140 / crop.height)
        nw, nh = max(1, int(crop.width * scale)), max(1, int(crop.height * scale))
        grown = crop.resize((nw, nh), Image.LANCZOS)
        canvas.paste(grown, ((160 - nw) // 2, (160 - nh) // 2), grown)
        canvas.save(p)
        print(f'[zoom] {name}: {crop.width}x{crop.height} -> {nw}x{nh}')
    if v.get('dark_bg'):
        print(f'[dark_bg] {name}')

io.open(mp, 'w', encoding='utf-8').write(json.dumps(m, ensure_ascii=False, indent=1))
print('done')
