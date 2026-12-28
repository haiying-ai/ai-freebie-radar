#!/usr/bin/env node
// 2026-12-27 新版纯数字大字号封面（代码绘制版，试行；不改变每日 6 格出图脚本）
// 读取本地权威快照 data/activities.json + data/valuation.json，自动计算四行数字：
// 今日新增 N 项 / 进行中活动 N 项 / 共 X.X 亿 Token / 折合 ¥N / 每日更新
// 用法：node scripts/gen-xhs-cover-code.mjs [--date=YYYY-MM-DD] [--out=路径]
import fs from 'fs'
import path from 'path'
import { createCanvas } from 'canvas'

const arg = (k, def = null) => {
  const hit = process.argv.find(a => a.startsWith(`--${k}=`))
  return hit ? hit.slice(k.length + 3) : def
}

const root = process.cwd()
const snap = JSON.parse(fs.readFileSync(path.join(root, 'data/activities.json'), 'utf8'))
const val = JSON.parse(fs.readFileSync(path.join(root, 'data/valuation.json'), 'utf8'))
const acts = snap.data || []
const active = acts.filter(a => a.status === 'active')

// 日期口径与主出图脚本一致：本地上海时区
const now = new Date()
const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
})
const dateTag = arg('date') || fmt.format(now)
const isNewToday = a =>
  String(a.created_at || '').slice(0, 10) === dateTag ||
  String(a.last_updated || '').slice(0, 10) === dateTag
const newCnt = arg('new') !== null ? Number(arg('new')) : active.filter(isNewToday).length
const activeCnt = arg('active') !== null ? Number(arg('active')) : active.length
const yuan = arg('yuan') !== null ? Number(arg('yuan')) : (val.totalYuan || 0)
const tokenYi = (yuan / 60).toFixed(1)

const W = 1080, H = 1440, SS = 2
const canvas = createCanvas(W * SS, H * SS)
const ctx = canvas.getContext('2d')
ctx.scale(SS, SS)
const FF = '"Microsoft YaHei","PingFang SC",sans-serif'
const F = (size, weight = '400') => `${weight} ${size}px ${FF}`
const gold = '#ffd76a'
const white = '#ffffff'

// 背景：深蓝紫渐变（与主账号色系一致）
const bg = ctx.createLinearGradient(0, 0, W, H)
bg.addColorStop(0, '#101828')
bg.addColorStop(.5, '#16213b')
bg.addColorStop(1, '#0b1224')
ctx.fillStyle = bg
ctx.fillRect(0, 0, W, H)

// 右上粉色光晕
const glow = ctx.createRadialGradient(W * .82, 120, 30, W * .82, 120, 580)
glow.addColorStop(0, 'rgba(255,94,140,.26)')
glow.addColorStop(1, 'rgba(255,94,140,0)')
ctx.fillStyle = glow
ctx.fillRect(0, 0, W, 780)

// 左上同心圆装饰
ctx.strokeStyle = 'rgba(255,94,140,.22)'
ctx.lineWidth = 2
for (let i = 1; i <= 4; i++) {
  ctx.beginPath()
  ctx.arc(96, 132, 36 * i, 0, Math.PI * 2)
  ctx.stroke()
}
ctx.fillStyle = '#ff5e8c'
ctx.beginPath(); ctx.arc(96, 132, 10, 0, Math.PI * 2); ctx.fill()

// 右下淡同心圆，平衡画面
ctx.strokeStyle = 'rgba(255,94,140,.11)'
ctx.lineWidth = 2
for (let i = 1; i <= 4; i++) {
  ctx.beginPath()
  ctx.arc(W - 80, H - 100, 40 * i, 0, Math.PI * 2)
  ctx.stroke()
}

// 圆角矩形（复用主脚本实现）
function roundRect(c, x, y, w, h, r) {
  c.beginPath()
  c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r)
  c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r)
  c.arcTo(x, y, x + w, y, r)
  c.closePath()
}

// 顶部标题
ctx.textAlign = 'center'
ctx.fillStyle = white
ctx.font = F(84, '800')
ctx.fillText('AI资源白嫖雷达', W / 2, 236)

// 金框胶囊「每日更新」——全图唯一一处
const pillW = 246, pillH = 76, pillY = 286
ctx.fillStyle = 'rgba(255,215,106,.12)'
roundRect(ctx, W / 2 - pillW / 2, pillY, pillW, pillH, 38); ctx.fill()
ctx.strokeStyle = 'rgba(255,215,106,.55)'
ctx.lineWidth = 2.5
roundRect(ctx, W / 2 - pillW / 2, pillY, pillW, pillH, 38); ctx.stroke()
ctx.fillStyle = gold
ctx.font = F(38, '800')
ctx.fillText('每日更新', W / 2, pillY + 52)

// 四行大号数字：白字 + 香槟金数字，按整行宽度居中
function drawRow(y, segs) {
  ctx.font = F(78, '800')
  const total = segs.reduce((s, [t]) => s + ctx.measureText(t).width, 0)
  let x = (W - total) / 2
  ctx.textAlign = 'left'
  for (const [t, color] of segs) {
    ctx.fillStyle = color
    ctx.fillText(t, x, y)
    x += ctx.measureText(t).width
  }
  ctx.textAlign = 'center'
}
drawRow(592, [['今日新增 ', white], [String(newCnt), gold], [' 项', white]])
drawRow(772, [['进行中活动 ', white], [String(activeCnt), gold], [' 项', white]])
drawRow(952, [['共 ', white], [tokenYi, gold], [' 亿 Token', white]])
drawRow(1132, [['折合 ', white], [`¥${yuan}`, gold]])

// 底部极简装饰线（不含任何文字/水印）
ctx.strokeStyle = 'rgba(140,165,225,.35)'
ctx.lineWidth = 2
ctx.beginPath(); ctx.moveTo(260, 1344); ctx.lineTo(508, 1344); ctx.stroke()
ctx.beginPath(); ctx.moveTo(572, 1344); ctx.lineTo(820, 1344); ctx.stroke()
ctx.fillStyle = 'rgba(255,94,140,.7)'
ctx.beginPath()
ctx.moveTo(540, 1332); ctx.lineTo(552, 1344); ctx.lineTo(540, 1356); ctx.lineTo(528, 1344)
ctx.closePath(); ctx.fill()

const outDir = '小红书分享'
fs.mkdirSync(outDir, { recursive: true })
const out = arg('out') || path.join(outDir, `${dateTag}-新模板封面-代码版.png`)
fs.writeFileSync(out, canvas.toBuffer('image/png'))
console.log(`[cover-code] ${out} | ${W * SS}x${H * SS} | 新增${newCnt} / 进行中${activeCnt} / ${tokenYi}亿Token / ¥${yuan}`)
