# -*- coding: utf-8 -*-
"""
平台图标采集器（2026-12-03 用户要求：先补齐所有收录平台图标再出图）
来源优先级：
  1) aihot.news 卡片里的官方图标 URL / 本地 assets / ft-mark 内联 SVG（真实 App 图标，如海绵音乐黑底音符）
  2) 各官网 favicon（favicon.im 聚合，跟随重定向）
  3) 都失败 → 不产文件，platform-logos.json 里 file=null，出图时画品牌色徽章兜底
产物：
  assets/logos/<key>.png|svg （ICO/WebP 统一用 PIL 转 160×160 PNG；SVG 留给 node-canvas 渲染）
  data/platform-logos.json  {平台名: {file, color, glyph, source}}
"""
import json, io, os, re, ssl, urllib.request
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'logos')
os.makedirs(OUT, exist_ok=True)
CTX = ssl.create_default_context()
CTX.check_hostname = False
CTX.verify_mode = ssl.CERT_NONE
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'}

AIHOT_MATCH = [
    ('海绵音乐', '海绵音乐'), ('MonkeyCode', 'MonkeyCode'), ('码道', '华为 CodeArts Agent'),
    ('秒悟', '秒悟 Meoo（阿里云）'), ('魔搭', '魔搭社区'), ('ACE Music', 'ACE Music'),
    ('Cloudflare', 'Cloudflare Workers AI'), ('EKHOS', 'EKHOS AI'), ('ERNIE', '百度文心'),
    ('MobileClaw', '移动云 MobileClaw'), ('Phanthy', 'PhanthyWork（范式智能）'),
    ('Qoder', 'Qoder（阿里）'), ('TRAE', 'Trae'), ('云知声', '云知声 U Plan'),
    ('EdgeOne', '腾讯云 EdgeOne Makers'), ('CloudBase|微信小程序', '腾讯云开发 CloudBase'),
    ('硅基流动', '硅基流动'), ('百炼|学生领', '阿里云百炼'), ('豆包', '豆包工作'),
    ('混元', '腾讯混元'), ('AutoClaw|GLM Coding', '智谱 GLM Coding Plan'),
    ('ZCode', '智谱 ZCode'), ('OpenCode', 'OpenCode'), ('WorkBuddy', 'WorkBuddy'),
    ('哔哩哔哩', '哔哩哔哩 Index-Translate'), ('智谱', '智谱AI BigModel'),
]
DOMAIN_FALLBACK = {
    'MiniMax Code': 'minimaxi.com', '海螺AI': 'hailuoai.com', '海螺AI（MiniMax Design）': 'minimaxi.com',
    '千问办公 QwenWork': 'qwen.ai', '讯飞 AStudio': 'xfyun.cn', '讯飞 Loomy': 'xfyun.cn', '讯飞星火': 'xfyun.cn',
    '火山引擎': 'volcengine.com', 'Coze 扣子': 'coze.cn', '可灵AI': 'klingai.com', '即梦AI': 'jimeng.jianying.com',
    '趋动云': 'virtaicloud.com', 'AutoDL': 'autodl.com', 'Oracle Cloud': 'oracle.com', '熙娱AI': 'xiyuchuanmei.com',
    '商汤 SenseNova': 'sensenova.cn', '京东云': 'jdcloud.com', 'DeepSeek': 'deepseek.com',
    '腾讯云 TokenHub': 'cloud.tencent.com', '腾讯云 ADP': 'cloud.tencent.com', '腾讯云 Cloud Studio': 'cloud.tencent.com',
    '腾讯 Miora': 'cloud.tencent.com', '通义万相': 'aliyun.com', '金山 WPS 灵犀': 'wps.cn',
    '百度千帆': 'qianfan.baidu.com', '百度飞桨 AI Studio': 'aistudio.baidu.com', 'Kaggle': 'kaggle.com',
    '360纳米 Work': '360.com', 'CodeBuddy': 'copilot.tencent.com', 'CodeGeeX': 'codegeex.cn',
    '无问芯穹': 'infini-ai.com', '英伟达 NIM': 'nvidia.com', '秘塔AI 全民开机': 'metaso.cn',
    '美团 LongCat': 'meituan.com', '移动云 MoMA': 'ecloud.10086.cn', '阿里云 云工开物': 'aliyun.com',
    '微信小程序成长计划': 'tcb.cloud.tencent.com', 'Kimi开放平台': 'moonshot.cn',
    'AtomCode': 'atomcode.com', 'AtomCode CodingPlan': 'atomcode.com', 'LLMTR': 'llmtr.com',
    'Inferbase': 'inferbase.com', '华为 DevEco Code': 'huawei.com',
    'Free.ai': 'free.ai', 'DreamPrompting': 'dreamprompting.com',
    'Scaleway Generative APIs': 'scaleway.com', 'IBM watsonx.ai': 'ibm.com',
    'Groq': 'groq.com', 'Regolo.ai': 'regolo.ai', 'Vercel AI Gateway': 'vercel.com',
    'Malibu': 'malibu.tech',
    '国家超算互联网 SCNet': 'scnet.cn', 'Speechmatics': 'speechmatics.com',
    'Unstructured': 'unstructured.io', 'xKiro': 'xkiro.com', 'Spro (HridaAI)': 'spro.hridaai.com',
}
BRAND = [
    (r'WorkBuddy|CodeBuddy', '#07C160', 'W'), (r'Trae', '#0A0B0D', 'T'),
    (r'Qoder|阿里|百炼|通义|千问|秒悟|万相', '#FF6A00', '阿'),
    (r'腾讯|混元|EdgeOne|CloudBase|Cloud Studio|ADP|TokenHub|Miora|微信', '#006EFF', '腾'),
    (r'豆包|即梦|火山', '#3B5BDB', '豆'), (r'智谱|GLM|ZCode|BigModel', '#4263EB', '智'),
    (r'移动云|MobileClaw|MoMA', '#0091D4', '移'), (r'百度|文心|千帆|飞桨', '#2932E1', '百'),
    (r'华为|CodeArts|DevEco', '#C7000B', '华'), (r'讯飞|星火|AStudio|Loomy', '#1C6BFF', '讯'),
    (r'魔搭|ModelScope', '#624AFF', '魔'), (r'Cloudflare', '#F38020', 'C'), (r'哔哩哔哩', '#FB7299', '哔'),
    (r'可灵|快手', '#FF4D4F', '可'), (r'硅基流动', '#5C7CFA', '硅'), (r'DeepSeek', '#4DABF7', 'D'),
    (r'Coze|扣子', '#228BE6', '扣'), (r'Kimi', '#1B1B3A', 'K'), (r'MiniMax|海螺', '#7048E8', '海'),
    (r'海绵|ACE|EKHOS', '#8B5CF6', '海'), (r'美团|LongCat', '#FFD100', '美'), (r'京东', '#E1251B', '京'),
    (r'360', '#1FA8FF', '3'), (r'商汤', '#8C6DFF', '商'), (r'无问芯穹', '#2E5BFF', '无'),
    (r'英伟达|NVIDIA', '#76B900', 'N'), (r'Oracle', '#F80000', 'O'), (r'趋动|AutoDL|Kaggle', '#5B6B9E', '算'),
    (r'秘塔', '#2B5AED', '秘'), (r'熙娱', '#E8590C', '熙'), (r'WPS|金山', '#1D6FE0', 'W'),
    (r'Phanthy', '#6C5CE7', 'P'), (r'MonkeyCode', '#0EA5E9', 'M'),
    (r'OpenCode|AtomCode|CodeGeeX|LLMTR|Inferbase', '#5B6B9E', 'AI'),
]

def brand_of(name):
    for rx, color, glyph in BRAND:
        if re.search(rx, name):
            return color, glyph
    return '#5B6B9E', (name.strip()[0].upper() if name.strip() else '?')

def http_get(url, timeout=20):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout, context=CTX) as r:
        return r.read()

def save_image(buf, key):
    if b'<svg' in buf[:300].lower():
        fn = key + '.svg'
        io.open(os.path.join(OUT, fn), 'wb').write(buf)
        return fn
    try:
        im = Image.open(io.BytesIO(buf)).convert('RGBA')
        im.thumbnail((160, 160), Image.LANCZOS)
        canvas = Image.new('RGBA', (160, 160), (255, 255, 255, 0))
        canvas.paste(im, ((160 - im.width) // 2, (160 - im.height) // 2), im)
        fn = key + '.png'
        canvas.save(os.path.join(OUT, fn))
        return fn
    except Exception as e:
        print('  [convert-fail]', key, str(e)[:60])
        return None

def key_of(name):
    return re.sub(r'[^a-zA-Z0-9一-龥]+', '_', name).strip('_')[:40]

# aihot 卡片来源
aihot_cards = json.load(io.open(os.path.join(ROOT, '_aihot_logos.json'), 'r', encoding='utf-8'))
ft_svg = {}
css_path = os.path.join(ROOT, '_free-tokens-Dp9w5REf.css')
if os.path.exists(css_path):
    css_text = io.open(css_path, 'r', encoding='utf-8', errors='ignore').read()
    for m in re.finditer(r'\.ft-mark-([a-z0-9-]+)\{background-image:url\("data:image/svg\+xml,(.*?)"\)\}', css_text):
        ft_svg[m.group(1)] = urllib.parse.unquote(m.group(2)).encode('utf-8')

def aihot_source_for(platform):
    for kw, plat in AIHOT_MATCH:
        if plat != platform:
            continue
        for card in aihot_cards:
            if re.search(kw, card['title']):
                if card['logo']:
                    return ('url', card['logo'])
                if card['asset']:
                    return ('asset', card['asset'])
                if card['mark']:
                    return ('mark', card['mark'])
    return (None, None)

snap = json.load(io.open(os.path.join(ROOT, 'data', 'activities.json'), 'r', encoding='utf-8'))['data']
platforms = sorted({a['platform'] for a in snap if a.get('status') == 'active'})
print('active 平台数：', len(platforms))

result = {}
for name in platforms:
    key = key_of(name)
    color, glyph = brand_of(name)
    entry = {'file': None, 'color': color, 'glyph': glyph, 'source': ''}
    kind, val = aihot_source_for(name)
    try:
        if kind == 'url' and val:
            fn = save_image(http_get(val), key)
            if fn: entry.update(file=fn, source='aihot:' + val[:80])
        elif kind == 'asset' and val:
            fn = save_image(http_get('https://aihot.news' + val), key)
            if fn: entry.update(file=fn, source='aihot-asset:' + val)
        elif kind == 'mark' and val in ft_svg:
            fn = save_image(ft_svg[val], key)
            if fn: entry.update(file=fn, source='aihot-css:ft-mark-' + val)
    except Exception as e:
        print('  [aihot-fail]', name, str(e)[:70])

    if not entry['file'] and name in DOMAIN_FALLBACK:
        domain = DOMAIN_FALLBACK[name]
        for u in (f'https://favicon.im/{domain}?larger=true', f'https://api.iowen.cn/favicon/{domain}.png'):
            try:
                buf = http_get(u, timeout=15)
                if buf[:5].lower() == b'<html' or len(buf) < 80:
                    continue
                fn = save_image(buf, key)
                if fn:
                    entry.update(file=fn, source='favicon:' + domain)
                    break
            except Exception as e:
                print('  [favicon-fail]', name, domain, str(e)[:50])

    if not entry['file']:
        entry['source'] = 'badge-only（无可用图标，出图画品牌色徽章）'
        print('  [badge]', name)
    result[name] = entry

out_path = os.path.join(ROOT, 'data', 'platform-logos.json')
io.open(out_path, 'w', encoding='utf-8').write(json.dumps(result, ensure_ascii=False, indent=1))
have = sum(1 for v in result.values() if v['file'])
print(f'\n完成：{have}/{len(platforms)} 个平台拿到真实图标，{len(platforms)-have} 个走徽章兜底')
print('映射 ->', out_path)
