# -*- coding: utf-8 -*-
"""
当日可领折合人民币测算（2026-12-03 用户要求）
- 依据：只按「本站已收录且 status=active」的活动求和，不照抄 aihot.news 的 ¥N 汇总数字。
- 口径：与 aihot.news/free-tokens 公示的官方单价一致，但作用于本站数据。
    1) 代金券 / 抵扣金 / 体验金 / 算力金：按面值计（美元按 1 USD≈6.66 CNY），区间取下限。
    2) 有官方充值比例的积分：按该比例（长亭 MonkeyCode 公示 10 元=2000 积分 → ¥0.005/积分）。
    3) 通用 API 固定 Token 额度：按模型榜官方价 ¥0.6 / 百万 Token（aihot 公示 50 万 Token≈¥0.3）。
    4) 以下一律不计价并在明细里标注原因：仅限产品内使用、按次赠送、动态名单、
       ¥0 长期不限量、申请制/限期大额包、会员订阅、GPU 时长、无公示单价的积分。
- 输出：data/valuation.json（出图/推文/群提醒统一读它）
        data/valuation-rules.json（人工可编辑的单价表；存在时以它为准）
- 因此活动转 expired/offline 会自动从合计里扣除，新增活动补一条规则即可计入。
"""
import json, io, os, sys, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'data')

# 首次运行的默认单价表；之后如需调整，直接改 data/valuation-rules.json 即可
DEFAULT_RULES = {
    "updatedAt": "2026-12-03",
    "rule": "只按本站 active 活动求和；代金券/抵扣金按面值（美元×6.66）、积分按官方充值比例、通用 API 固定 Token 按 ¥0.6/百万；产品内专属/按次/动态/会员/GPU/无单价积分不计价。区间取下限。",
    "unitPrices": {"usdCny": 6.66, "tokenPerMillion": 0.6, "monkeyCodePoint": 0.005},
    "items": {
        # —— 面值型（人民币直接计） ——
        "29": {"yuan": 16,  "basis": "硅基流动实名认证 16 元代金券，按面值"},
        "32": {"yuan": 15,  "basis": "Kimi 开放平台 15 元代金券，按面值"},
        "33": {"yuan": 70,  "basis": "趋动云 70~210 元算力金，保守取下限 70 元"},
        "34": {"yuan": 10,  "basis": "AutoDL 10 元体验金，按面值"},
        "70": {"yuan": 300, "basis": "阿里云云工开物 300 元/年抵扣金，按面值"},
        # —— 通用 API 固定 Token 额度（¥0.6 / 百万 Token）——
        "19": {"yuan": 42,  "basis": "阿里云百炼 7000 万~1 亿 Tokens，按 ¥0.6/百万保守取 7000 万"},
        "21": {"yuan": 3,   "basis": "火山引擎 500 万 Tokens × ¥0.6/百万"},
        "22": {"yuan": 0.6, "basis": "腾讯云 TokenHub 各 100 万 Tokens（1 年），按 100 万计"},
        "30": {"yuan": 12,  "basis": "智谱 BigModel 2000 万 Tokens × ¥0.6/百万"},
        "31": {"yuan": 0.6, "basis": "百度千帆 100 万/模型 Tokens，按 100 万计"},
        "40": {"yuan": 3,   "basis": "京东云 500 万 Tokens × ¥0.6/百万"},
        "42": {"yuan": 3,   "basis": "DeepSeek 500 万 Tokens（30 天）× ¥0.6/百万"},
        "44": {"yuan": 30,  "basis": "腾讯云 ADP 5000 万 Tokens × ¥0.6/百万"},
        "55": {"yuan": 15,  "basis": "移动云 MoMA 2500 万 Tokens（30 天）× ¥0.6/百万"},
        "58": {"yuan": 6,   "basis": "美团 LongCat 1000 万 Tokens（新用户实名）× ¥0.6/百万"},
        "66": {"yuan": 0.3, "basis": "腾讯云 EdgeOne Makers 每月 50 万 Tokens，与官方公示 ≈¥0.3 一致"},
        "72": {"yuan": 60,  "basis": "360 纳米 Work 1 亿 Token（新用户）× ¥0.6/百万"},
        "74": {"yuan": 1.2, "basis": "讯飞星火个人 200 万 Tokens（1 年），保守取个人档 × ¥0.6/百万"},
        # —— 有官方充值比例的积分 ——
        "79": {"yuan": 25.5, "basis": "长亭 MonkeyCode 每日签到 100 积分 + 新人/邀请 5000 积分，按官方 10 元=2000 积分（¥0.005/积分）"},
    },
    # 明确不计价的大额/动态权益，写清原因便于复核（值为 0）
    "excluded": {
        "39": "10 亿 Tokens 限期包（31 天），仅限产品内，按 aihot 口径不折价",
        "45": "每日 3 亿/5 亿 Tokens 为动态日额度，不折价",
        "48": "10 亿 Token + 10 万张生图为申请制、6 个月限期，不折价",
        "53": "每日最高 500 万/模型为动态上限，不折价",
        "67": "40 个免费端点不限 Token，动态名单，不折价",
        "68": "积分/语音包无公示单价，不折价",
        "76": "8 个限免位为 ¥0 长期能力，不折价",
        "78": "零价格模型为动态名单，不折价",
        "82": "兑换码限期包 12-09 清零 + 每日动态额度，不折价",
        "100": "每日 100 万 Token 仅限产品内使用，官方明确不按 API 价折价",
        "106": "10 亿 Token + 10 万张生图为 6 个月限期大额包，不折价",
        "23": "魔搭 GPU 36 小时/月为算力时长，本站口径暂不折价",
        "24": "魔搭 AMD GPU 100~1000 小时为算力时长，本站口径暂不折价",
        "64": "Cloud Studio 每月 1 万分钟 GPU 为算力时长，暂不折价",
        "71": "Kaggle 每周 30 小时 GPU 为算力时长，暂不折价",
        "35": "Oracle 永久免费服务器为基础设施，暂不折价",
        "14": "AtomCode 7 天 Lite 权益为会员订阅，暂不折价",
        "84": "AtomCode CodingPlan 限时名额为会员订阅，暂不折价",
        "92": "Qoder 1 个月 Ultra 订阅为会员权益，暂不折价",
        "95": "千问办公 1 个月会员为会员权益，暂不折价",
        "96": "千问办公 30 天会员为会员权益，暂不折价",
        "105": "智谱 GLM Coding Plan 2000 积分 7 天卡无公示单价，不折价",
    },
}

def main():
    rules_path = os.path.join(DATA, 'valuation-rules.json')
    if os.path.exists(rules_path):
        rules = json.load(io.open(rules_path, 'r', encoding='utf-8'))
    else:
        rules = DEFAULT_RULES
        io.open(rules_path, 'w', encoding='utf-8').write(json.dumps(rules, ensure_ascii=False, indent=1))
        print('[valuation] 已生成默认单价表 ->', rules_path)

    acts = json.load(io.open(os.path.join(DATA, 'activities.json'), 'r', encoding='utf-8'))['data']
    active = [a for a in acts if a.get('status') == 'active']
    items = rules.get('items', {})
    excluded = rules.get('excluded', {})

    priced, unpriced, skipped = [], [], []
    for a in active:
        key = str(a['id'])
        r = items.get(key)
        if r and float(r.get('yuan', 0)) > 0:
            priced.append({'id': a['id'], 'platform': a['platform'], 'yuan': round(float(r['yuan']), 2), 'basis': r.get('basis', '')})
        else:
            reason = excluded.get(key, '无公示单价 / 按次赠送 / 动态权益，暂不计价')
            skipped.append({'id': a['id'], 'platform': a['platform'], 'reason': reason})
        if key not in items and key not in excluded:
            unpriced.append(a['id'])

    total = round(sum(x['yuan'] for x in priced), 2)
    # 展示用整数（四舍五入），与图上 ¥N 一致
    total_yuan = int(round(total))
    today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=8))).strftime('%Y-%m-%d')
    out = {
        'date': today,
        'totalYuan': total_yuan,
        'totalExact': total,
        'activeCount': len(active),
        'pricedCount': len(priced),
        'skippedCount': len(skipped),
        'unpricedIds': unpriced,
        'rule': rules.get('rule', ''),
        'unitPrices': rules.get('unitPrices', {}),
        'source': '本站 data/activities.json（status=active）逐条按官方单价测算，非 aihot 汇总值',
        'items': priced,
        'skipped': skipped,
        'generatedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
    }
    io.open(os.path.join(DATA, 'valuation.json'), 'w', encoding='utf-8').write(json.dumps(out, ensure_ascii=False, indent=1))
    print(f'[valuation] {today} 可领折合 ¥{total_yuan}（精确 ¥{total}）| active {len(active)} | 计价 {len(priced)} | 不计价 {len(skipped)}')
    if unpriced:
        print('[valuation] 新增/未配置单价的 active id（默认不计价，请补规则）：', unpriced)
    return out

if __name__ == '__main__':
    main()
