# -*- coding: utf-8 -*-
"""2026-12-10 n8n 参考版封面：干净底图下半部居中叠字，杂志封面式居中构图。
底图：xiyu-output/tables/2026-12-10-cover-n8n-clean/img_*.png（2448x3264，无文字）
输出：小红书分享/2026-12-10-AI生图版-n8n参考.png
¥673 同源 data/valuation.json；不动定稿链路。
"""
import io, os, json, glob
from PIL import Image, ImageDraw, ImageFont

BASE = os.path.dirname(os.path.abspath(__file__))
BG = glob.glob(os.path.join(BASE, 'xiyu-output', 'tables', '2026-12-10-cover-n8n-clean', 'img_*.png'))[0]
OUT = os.path.join(BASE, '小红书分享', '2026-12-10-AI生图版-n8n参考.png')

val = json.load(open(os.path.join(BASE, 'data', 'valuation.json'), encoding='utf-8'))
assert val.get('date') == '2026-12-10'
yuan = val['totalYuan']

im = Image.open(BG).convert('RGBA')
W, H = im.size

def font(sz, bold=False):
    p = 'C:/Windows/Fonts/msyhbd.ttc' if bold else 'C:/Windows/Fonts/msyh.ttc'
    if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()

# 深色压层（仅下半留白区），居中构图无需侧边对齐
shade = Image.new('RGBA', (W, H), (0,0,0,0))
sd = ImageDraw.Draw(shade)
sd.rectangle((0, int(H*0.635), W, H), fill=(4, 8, 16, 190))
sd.rectangle((0, int(H*0.615), W, int(H*0.645)), fill=(4, 8, 16, 110))
im = Image.alpha_composite(im, shade)
d = ImageDraw.Draw(im)
CX = W // 2

# 顶部胶囊标签：每天核对 · AI资源动态（置顶居中，呼应 n8n 视觉导演"顶部小标签"）
cap_w, cap_h = 640, 92
cy = int(H*0.665)
d.rounded_rectangle((CX-cap_w//2, cy, CX+cap_w//2, cy+cap_h), radius=46, fill=(47,107,255,240))
d.text((CX, cy+cap_h//2), '每天核对 · AI资源动态', font=font(40, True), fill=(255,255,255,255), anchor='mm')

# 主标题居中：今天新上 2 个 AI 资源
y = cy + cap_h + 70
d.text((CX, y), '今天新上 2 个 AI 资源', font=font(122, True), fill=(255,255,255,255), anchor='mm')

# 价值行居中：全站进行中折合 ¥673（金色爆点）
y += 156
d.text((CX, y), '全站进行中折合 ¥' + str(yuan), font=font(84, True), fill=(255,215,106,255), anchor='mm')

# 判断句 + 评论区引导（居中，网感但不掉价）
y += 128
d.text((CX, y), '这批值得先看两个 · 这 2 个是谁？见评论区', font=font(44, False), fill=(150,180,235,255), anchor='mm')

# 关注收尾
y += 78
d.text((CX, y), '关注我，每天帮你筛掉过期信息', font=font(40, False), fill=(198,208,224,255), anchor='mm')

# 底部免责 + 水印
d.text((150, H-116), '信息仅供参考 · 规则以官方页面为准', font=font(30, False), fill=(138,150,170,255))
d.text((W-150, H-116), '每日整理', font=font(30, False), fill=(138,150,170,255), anchor='ra')

im.convert('RGB').save(OUT, quality=96)
print('saved:', OUT, im.size, 'yuan:', yuan)
