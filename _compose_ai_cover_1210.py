# -*- coding: utf-8 -*-
"""2026-12-10 AI 生图封面叠加：在电影质感底图下半部留白处叠一句讲清变化与价值的话。
底图：xiyu-output/tables/2026-12-10-cover-bg/img_*.png（GPT-Image2.6, 2448x3264）
输出：小红书分享/2026-12-10-AI生图版.png
不动定稿脚本与数据；¥673 同源 data/valuation.json。
"""
import io, os, json, glob
from PIL import Image, ImageDraw, ImageFont, ImageEnhance

BASE = os.path.dirname(os.path.abspath(__file__))
BG = glob.glob(os.path.join(BASE, 'xiyu-output', 'tables', '2026-12-10-cover-bg', 'img_*.png'))[0]
OUT = os.path.join(BASE, '小红书分享', '2026-12-10-AI生图版.png')

val = json.load(open(os.path.join(BASE, 'data', 'valuation.json'), encoding='utf-8'))
assert val.get('date') == '2026-12-10', 'valuation 日期不符'
yuan = val['totalYuan']

im = Image.open(BG).convert('RGBA')
W, H = im.size  # 2448 x 3264

# 字体
def font(sz, bold=False):
    cands = [
        'C:/Windows/Fonts/msyhbd.ttc' if bold else 'C:/Windows/Fonts/msyh.ttc',
        'C:/Windows/Fonts/simhei.ttf',
    ]
    for p in cands:
        if os.path.exists(p):
            return ImageFont.truetype(p, sz)
    return ImageFont.load_default()

d = ImageDraw.Draw(im)

# ---- 半透明深色压层，保证白字在深桌面上清晰（不改底图色调，仅压暗留白区）----
shade = Image.new('RGBA', (W, H), (0, 0, 0, 0))
sd = ImageDraw.Draw(shade)
sd.rectangle((0, int(H*0.545), W, H), fill=(6, 9, 18, 150))
sd.rectangle((0, int(H*0.535), W, int(H*0.552)), fill=(6, 9, 18, 90))
im = Image.alpha_composite(im, shade)
d = ImageDraw.Draw(im)

PAD = 150  # 左边距

# ---- 顶部胶囊：每天核对 · AI资源动态（借鉴参考笔记顶部标签锚定视线）----
cap_y = int(H*0.575)
cap_h = 84
cap_w = 560
d.rounded_rectangle((PAD, cap_y, PAD+cap_w, cap_y+cap_h), radius=42, fill=(47, 107, 255, 235))
d.text((PAD+34, cap_y+cap_h//2), '每天核对 · AI资源动态', font=font(38, True), fill=(255,255,255,255), anchor='lm')

# ---- 判断句（回应"缺判断"：给读者一个为什么值得点开的理由）----
y = cap_y + cap_h + 58
d.text((PAD, y), '今天这批，值得先看两个', font=font(56, True), fill=(232, 238, 248, 255))

# ---- 主句：变化(新上2个) ----
y += 104
d.text((PAD, y), '今天新上 2 个 AI 资源', font=font(118, True), fill=(255, 255, 255, 255))

# ---- 价值句：¥673 爆点（金色呼应底图的金色光点）----
y += 168
d.text((PAD, y), '全站进行中折合', font=font(52, False), fill=(168, 180, 202, 255))
d.text((PAD + 470, y - 34), '¥' + str(yuan), font=font(150, True), fill=(255, 215, 106, 255))

# ---- 收尾：评论区引导 + 关注（口语化、无清单、无站外引导）----
y += 190
d.text((PAD, y), '这 2 个是谁？见评论区', font=font(48, False), fill=(122, 162, 255, 255))
d.text((PAD, y + 74), '关注我，每天帮你筛掉过期信息', font=font(42, False), fill=(196, 206, 222, 255))

# ---- 底部免责 + 水印 ----
d.text((PAD, H-118), '信息仅供参考 · 规则以官方页面为准', font=font(32, False), fill=(140, 152, 172, 255))
d.text((W-PAD, H-118), '每日整理', font=font(32, False), fill=(140, 152, 172, 255), anchor='ra')

im.convert('RGB').save(OUT, quality=96)
print('saved:', OUT, im.size)
print('yuan:', yuan)
