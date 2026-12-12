// 小浣熊单篇爆款封面：账号统一色调（深蓝紫渐变）+ 参考账号海报版式
// 参考账号规律：满版深色 + 白色粗体大字主标 + 黄底高亮关键数字 + 巨大平台logo锚点 + 单情报聚焦
// 账号统一色：#101828/#16213b/#0b1224 渐变 + 右上粉色光晕 + 金框¥徽章 + 底部「每日整理」水印
// 用法: node scripts/gen-xhs-cover-poster.mjs
//   输出 小红书分享/2026-12-11-小浣熊AI-封面-海报版.png（2160×2880，SS=2）
//   不动 2026-12-11-小浣熊AI-封面.png（生图版保留对比）；不动任何每日六格图
import { createCanvas, loadImage } from 'canvas'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const OUT = path.join(ROOT, '小红书分享', '2026-12-11-小浣熊AI-封面-海报版.png')
const W = 1080, H = 1440
const SS = 2
const canvas = createCanvas(W * SS, H * SS)
const ctx = canvas.getContext('2d')
ctx.scale(SS, SS)

const FF = '"Microsoft YaHei","PingFang SC",sans-serif'
const F = (size, weight = '400') => `${weight} ${size}px ${FF}`
ctx.textBaseline = 'top'

function roundRect(x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

// ---------- 背景：账号统一深蓝紫渐变 ----------
const bg = ctx.createLinearGradient(0, 0, W, H)
bg.addColorStop(0, '#101828')
bg.addColorStop(.5, '#16213b')
bg.addColorStop(1, '#0b1224')
ctx.fillStyle = bg
ctx.fillRect(0, 0, W, H)

// 右上粉色光晕（账号标志性装饰，仅一处）
const glow = ctx.createRadialGradient(W * .82, 120, 24, W * .82, 120, 620)
glow.addColorStop(0, 'rgba(255,94,140,.22)')
glow.addColorStop(1, 'rgba(255,94,140,0)')
ctx.fillStyle = glow
ctx.fillRect(0, 0, W, 820)

// 左上雷达波纹（账号「雷达」标识，极淡）
ctx.strokeStyle = 'rgba(255,94,140,.16)'
ctx.lineWidth = 2
for (let i = 1; i <= 4; i++) {
  ctx.beginPath()
  ctx.arc(56, 56, i * 46, -Math.PI / 2, 0)
  ctx.stroke()
}

// ---------- 顶部：粉色胶囊标签 + 金框¥徽章 ----------
function pill(x, y, text, size, fg, bgFill) {
  ctx.font = F(size, '700')
  const w = ctx.measureText(text).width + 44
  const h = size + 26
  ctx.fillStyle = bgFill
  roundRect(x, y, w, h, h / 2); ctx.fill()
  ctx.fillStyle = fg
  ctx.fillText(text, x + 22, y + 13)
  return w
}

pill(72, 74, 'AI 办公助手 · 新人福利', 26, '#ffffff', 'rgba(255,94,140,.20)')

// 金框徽章（账号统一：今日可领折合约 ¥N）
const BW = 268, BH = 66, BX = W - 72 - BW, BY = 68
ctx.fillStyle = 'rgba(255,215,106,.14)'
roundRect(BX, BY, BW, BH, 14); ctx.fill()
ctx.strokeStyle = 'rgba(255,215,106,.45)'
ctx.lineWidth = 2
roundRect(BX, BY, BW, BH, 14); ctx.stroke()
ctx.fillStyle = '#e6d9b0'
ctx.font = F(21, '700')
ctx.fillText('到手约值', BX + 20, BY + 10)
ctx.fillStyle = '#ffd76a'
ctx.font = F(38, '800')
ctx.fillText('¥51', BX + 20, BY + 26)

// ---------- 主标：白色粗体大字 + 黄底高亮数字（参考账号核心手法） ----------
// 行1
ctx.fillStyle = '#ffffff'
ctx.font = F(126, '800')
ctx.fillText('小浣熊 AI', 68, 196)

// 行2：白字「白送」+ 黄底黑字高亮块「9000 积分」
ctx.font = F(126, '800')
ctx.fillText('白送', 68, 344)
const goldText = '9000 积分'
ctx.font = F(104, '800')
const gw = ctx.measureText(goldText).width + 48
const gh = 136
const gx = 68 + ctx.measureText('白送').width + 24
const gy = 344 - 4
ctx.fillStyle = '#ffd76a'
roundRect(gx, gy, gw, gh, 18); ctx.fill()
ctx.fillStyle = '#101828'
ctx.fillText(goldText, gx + 24, gy + 14)

// 副标
ctx.fillStyle = '#e6eaf2'
ctx.font = F(38, '700')
ctx.fillText('写文案 · 做PPT · 跑数据分析', 72, 512)

// ---------- 三步领法标签（参考账号底部标签条） ----------
ctx.fillStyle = '#8b98b8'
ctx.font = F(24, '700')
ctx.fillText('怎么领 · 三步拿满新人礼', 72, 604)
const steps = ['① 注册账号', '② 登电脑端', '③ 登手机端']
let sx = 72
for (const s of steps) {
  ctx.font = F(30, '800')
  const w = ctx.measureText(s).width + 40
  ctx.fillStyle = 'rgba(255,255,255,.08)'
  roundRect(sx, 644, w, 62, 14); ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,.18)'
  ctx.lineWidth = 1.5
  roundRect(sx, 644, w, 62, 14); ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.fillText(s, sx + 20, 658)
  sx += w + 18
}

// 分隔线
ctx.fillStyle = 'rgba(255,255,255,.10)'
ctx.fillRect(72, 752, W - 144, 2)

// 一句话价值（长期开放、无截止，不编造限时）
ctx.fillStyle = '#c3ccdd'
ctx.font = F(28, '400')
ctx.fillText('商汤旗下 AI 办公助手，底层日日新 SenseNova', 72, 786)
ctx.fillText('官方任务页长期开放 · 注册/桌面/移动端各 3000 积分', 72, 830)

// ---------- 巨大浣熊 logo 视觉锚点（参考账号右下大图形） ----------
const logoImg = await loadImage(path.join(ROOT, 'assets', 'logos', '商汤小浣熊.png'))
const lc = createCanvas(160, 160)
const lctx = lc.getContext('2d')
lctx.drawImage(logoImg, 0, 0, 160, 160)
const idata = lctx.getImageData(0, 0, 160, 160)
for (let i = 0; i < idata.data.length; i += 4) {
  const r = idata.data[i], g = idata.data[i + 1], b = idata.data[i + 2]
  if (r > 200 && g > 200 && b > 200) {
    idata.data[i + 3] = 0           // 白底透明
  } else {
    idata.data[i] = 226             // 浣熊图形转浅蓝白
    idata.data[i + 1] = 234
    idata.data[i + 2] = 252
  }
}
lctx.putImageData(idata, 0, 0)
ctx.save()
ctx.globalAlpha = 0.16
const LS = 460
ctx.drawImage(lc, W - LS - 20, 930, LS, LS)
ctx.restore()

// ---------- 底部水印（账号统一） ----------
ctx.fillStyle = '#5b6780'
ctx.font = F(22, '700')
ctx.textAlign = 'center'
ctx.fillText('每日整理 · AI资源白嫖雷达', W / 2, H - 56)
ctx.textAlign = 'left'

fs.writeFileSync(OUT, canvas.toBuffer('image/png'))
console.log('OK ->', OUT, canvas.width + 'x' + canvas.height)
