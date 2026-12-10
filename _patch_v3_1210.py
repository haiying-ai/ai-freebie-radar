import io
p = 'scripts/gen-xhs-card-v2.mjs'
s = io.open(p, encoding='utf-8').read()
start = s.index('// ============================================================\n// v2 新版式')
end = s.index('// 仅出图；对照表/分批/明文版一律沿用定稿脚本产物，不覆盖')
new = '''// ============================================================
// 一句话大字版（2026-12-10 用户二次反馈）：图上只有一句话，讲清今天变化+价值
//   清单移到笔记正文按编号讲清楚；视觉取参考笔记的大字报/引号/留白/口语收尾
//   合规沿用定稿清洗层；¥N 同源 valuation，无日期落款/截止角标/站外引导
// ============================================================
function renderV2() {
  SHOW_REAL = false
  const SS = 2
  const canvas = createCanvas(W * SS, H * SS)
  const ctx = canvas.getContext('2d')
  ctx.scale(SS, SS)
  const FF = '"Microsoft YaHei","PingFang SC","Segoe UI",sans-serif'
  const F = (size, weight = '400') => `${weight} ${size}px ${FF}`
  const rr = (x, y, w, h, r, fill) => { ctx.fillStyle = fill; roundRect(ctx, x, y, w, h, r); ctx.fill() }

  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#FFFFFF')
  bg.addColorStop(1, '#F7F8FA')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // 引号金句装饰（参考「1.37亿」那篇），全图唯一装饰维度
  ctx.fillStyle = '#E3EBFF'
  ctx.font = F(280, '800')
  ctx.fillText('\\u201C', 66, 300)
  ctx.textAlign = 'right'
  ctx.fillText('\\u201D', 1014, 1160)
  ctx.textAlign = 'left'

  // 顶部胶囊标签 + 当日角标（非截止角标）
  rr(70, 54, 322, 50, 25, '#2F6BFF')
  ctx.fillStyle = '#ffffff'
  ctx.font = F(24, '700')
  ctx.fillText('每天核对 · AI资源动态', 90, 87)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#9AA0AA'
  ctx.font = F(26, '600')
  ctx.fillText(`${m}月${d}日`, 1010, 88)
  ctx.textAlign = 'left'

  // 唯一一句话：今天的变化（新上 2 个）+ 这篇笔记的价值（折合 ¥673）
  ctx.fillStyle = '#1B1D21'
  ctx.font = F(82, '800')
  ctx.fillText('今天新上 2 个', 100, 430)
  ctx.fillText('AI 资源', 100, 540)
  ctx.fillStyle = '#8A9099'
  ctx.font = F(46, '600')
  ctx.fillText('折合', 100, 700)
  ctx.fillStyle = '#FF4D4F'
  ctx.font = F(150, '800')
  ctx.fillText(valValid ? `¥${valuation.totalYuan}` : '—', 210, 712)

  // 收尾引导（运营话术，非内容陈述；清单不进图）
  ctx.fillStyle = '#DDE3EC'
  ctx.fillRect(70, 1180, 940, 2)
  ctx.fillStyle = '#1B1D21'
  ctx.font = F(30, '800')
  ctx.fillText('关注我，每天帮你筛掉过期信息', 70, 1260)
  ctx.fillStyle = '#2F6BFF'
  ctx.font = F(26, '600')
  ctx.fillText('这 2 个是谁？见评论区', 70, 1312)

  ctx.fillStyle = '#A8ADB5'
  ctx.font = F(19, '400')
  ctx.fillText('信息仅供参考 · 规则以官方页面为准', 70, 1408)
  ctx.textAlign = 'right'
  ctx.font = F(18, '400')
  ctx.fillText('每日整理', 1010, 1408)
  ctx.textAlign = 'left'
  return canvas.toBuffer('image/png')
}

'''
io.open(p, 'w', encoding='utf-8').write(s[:start] + new + s[end:])
print('renderV2 已替换为单句大字版')
