# -*- coding: utf-8 -*-
"""从定稿脚本抽取公共逻辑（数据/清洗/图标），拼装 v2 新版式脚本。
原定稿 gen-xhs-card.mjs 完全不动。"""
import io, os
base = os.path.dirname(os.path.abspath(__file__))
src = io.open(os.path.join(base, 'scripts', 'gen-xhs-card.mjs'), encoding='utf-8').read()
lines = src.split('\n')
common = '\n'.join(lines[:408])  # 到 loadLogos 结束（含数据/清洗/图标/选卡）
old_out = "const out = path.join(outDir, `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}.png`)"
assert old_out in common, 'out 定义未找到'
common = common.replace(old_out,
    "const out = path.join(outDir, `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}-新版.png`)")

render = r'''
// ============================================================
// v2 新版式（2026-12-10 实验版）：借鉴参考笔记四个优点，不改定稿版
//   ① 大字报核心数字（参考「1.37亿 / 4亿」）→ ¥673 红色超大爆点
//   ② 顶部胶囊标签 + 当日角标（参考「AI 免费额度·已核实 / 11-29」）
//   ③ 编号清单卡 01~06（参考「4个额度一次说清」的 01/02/03 结构）
//   ④ 底部临期色条 + 口语互动（参考红条过期提示 / 提问式收尾）
//   合规沿用定稿清洗层：品牌词代称、禁词 sanitize、真实图标、¥N 同源 valuation
// ============================================================
function renderV2() {
  SHOW_REAL = false
  const SS = 2
  const canvas = createCanvas(W * SS, H * SS)
  const ctx = canvas.getContext('2d')
  ctx.scale(SS, SS)
  const FF = '"Microsoft YaHei","PingFang SC","Segoe UI",sans-serif'
  const F = (size, weight = '400') => `${weight} ${size}px ${FF}`
  const clipW = (s, maxW) => {
    s = String(s || '')
    if (ctx.measureText(s).width <= maxW) return s
    let out = s
    while (out.length > 1 && ctx.measureText(out + '…').width > maxW) out = out.slice(0, -1)
    return out + '…'
  }
  const rr = (x, y, w, h, r, fill) => { ctx.fillStyle = fill; roundRect(ctx, x, y, w, h, r); ctx.fill() }

  // 浅色杂志底（区别于定稿深蓝版）
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#FCFAF5')
  bg.addColorStop(1, '#F2EDE3')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // ① 顶部胶囊标签 + 当日角标（非截止角标，仅当日日期）
  rr(70, 54, 322, 50, 25, '#2F6BFF')
  ctx.fillStyle = '#ffffff'
  ctx.font = F(24, '700')
  ctx.fillText('每天核对 · AI资源动态', 90, 87)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#9AA0AA'
  ctx.font = F(26, '600')
  ctx.fillText(`${m}月${d}日`, 1010, 88)
  ctx.textAlign = 'left'

  // ① 大字报主标题 + 爆点数字
  ctx.fillStyle = '#1B1D21'
  ctx.font = F(64, '800')
  ctx.fillText('今天新上的 AI 资源', 70, 190)
  ctx.fillStyle = '#8A9099'
  ctx.font = F(34, '600')
  ctx.fillText('折合', 70, 292)
  ctx.fillStyle = '#FF4D4F'
  ctx.font = F(112, '800')
  ctx.fillText(valValid ? `¥${valuation.totalYuan}` : '—', 152, 300)

  // 副标题钩子（参考「4个免费额度一次说清」）
  ctx.fillStyle = '#8A9099'
  ctx.font = F(26, '400')
  ctx.fillText('6 个一次说清 · 规则以官方页面为准', 70, 344)
  ctx.fillStyle = '#2F6BFF'
  ctx.fillRect(70, 372, 940, 5)

  // ③ 编号清单标题
  ctx.fillStyle = '#2F6BFF'
  ctx.font = F(34, '800')
  ctx.fillText('今天新上的 6 个', 70, 430)

  const CREDIT_DISPLAY = [
    ['100万Token（每天 · 到账后30天有效）', '100万Token（每天到账）'],
    ['50次/天（免输入与输出费用）', '50次/天（输入输出不计费）'],
    ['每日限额内 0 积分使用（至12月17日）', '每日限额内0积分'],
    ['限免期内输入/输出/缓存命中均 0 元', '输入输出均0元'],
    ['双方各 500 积分，最高 3500 积分', '邀请双方各500积分'],
    ['最高 15 万元 API 额度（约 70 亿 Tokens）', '最高15万元API额度'],
    ['个人1亿Token（30天）/企业10亿', '个人1亿Token（30天）'],
    ['每日1亿Tokens（充值满100元升10亿）', '每日1亿Token'],
    ['每日120积分（至12月15日）', '每日登录120积分'],
    ['语音/视频/待机/WebSearch 均 ¥0', '音视频均0元'],
  ]
  const CH = 112, GAP = 6, y0 = 452
  picks.forEach((a, i) => {
    const yy = y0 + i * (CH + GAP)
    rr(70, yy, 940, CH, 16, '#FFFFFF')
    ctx.fillStyle = '#2F6BFF'
    ctx.font = F(34, '800')
    ctx.fillText(String(i + 1).padStart(2, '0'), 90, yy + 69)

    const meta = logoOf(a.platform)
    const lx = 152, ly = yy + 26, LS = 60
    if (meta && meta.file) {
      if (meta.dark_bg) rr(lx, ly, LS, LS, 12, meta.color || brandColor(a.platform + ' ' + a.title))
      else rr(lx, ly, LS, LS, 12, '#F0F2F5')
      const img = LOGO_MAP.get(meta.file)
      if (img) {
        ctx.save(); roundRect(ctx, lx, ly, LS, LS, 12); ctx.clip()
        const pad = Math.round(LS * 0.06)
        ctx.drawImage(img, lx + pad, ly + pad, LS - pad * 2, LS - pad * 2)
        ctx.restore()
      } else drawBadge(a, lx, ly, LS, ctx)
    } else drawBadge(a, lx, ly, LS, ctx)

    ctx.fillStyle = '#1B1D21'
    ctx.font = F(29, '700')
    ctx.fillText(clipW(sanitize(maskTitle(a.title)), 470), 232, yy + 52)
    ctx.fillStyle = '#9AA0AA'
    ctx.font = F(21, '400')
    ctx.fillText(clipW(sanitize(maskPlatform(a).text), 470), 232, yy + 84)

    const creditRaw = String(a.credit_value || '').replace(/\s+/g, ' ').trim()
    const credit = sanitize(CREDIT_DISPLAY.find(([k]) => creditRaw === k || creditRaw.includes(k))?.[1] || creditRaw)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#E5484D'
    ctx.font = F(23, '700')
    ctx.fillText(clipW(credit, 300), 990, yy + 68)
    ctx.textAlign = 'left'
  })

  // ④ 底部临期色条（信息陈述，非截止角标/倒计时）
  const by = 1180
  rr(70, by, 940, 84, 14, '#FFF1CF')
  ctx.fillStyle = '#E08A00'
  ctx.beginPath(); ctx.arc(96, by + 42, 8, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#9A6200'
  ctx.font = F(25, '700')
  ctx.fillText(clipW('临期先动手：M4 12/13 收官 · Xing4.1 12/15 · 每日积分 12/16', 850), 116, by + 52)

  // ④ 口语互动收尾
  ctx.fillStyle = '#1B1D21'
  ctx.font = F(28, '800')
  ctx.fillText('关注我，每天帮你筛掉过期信息', 70, 1324)
  ctx.fillStyle = '#2F6BFF'
  ctx.font = F(24, '600')
  ctx.fillText('编号对应哪家？见评论区', 70, 1364)

  ctx.fillStyle = '#A8ADB5'
  ctx.font = F(19, '400')
  ctx.fillText('信息仅供参考 · 规则以官方页面为准', 70, 1412)
  ctx.textAlign = 'right'
  ctx.font = F(18, '400')
  ctx.fillText('每日整理', 1010, 1412)
  ctx.textAlign = 'left'
  return canvas.toBuffer('image/png')
}

// 仅出图；对照表/分批/明文版一律沿用定稿脚本产物，不覆盖
if (LOGO_MODE) {
  try { LOGO_MAP = await loadLogos(picks) }
  catch (e) { console.error('[v2] logo 加载失败，走字母兜底：' + e.message) }
}
const buf = renderV2()
fs.writeFileSync(out, buf)
console.log('OK(新版式) ->', out, `(${picks.length} 条 / ${actives.length} 进行中 / ${platCnt} 平台)`)
'''

out_path = os.path.join(base, 'scripts', 'gen-xhs-card-v2.mjs')
io.open(out_path, 'w', encoding='utf-8').write(common + '\n' + render)
print('written', out_path, 'lines', len((common + render).split('\n')))
