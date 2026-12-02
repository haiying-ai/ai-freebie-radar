// 小红书 Skill 介绍笔记封面 · 干净版（v2）：仅大字+雷达元素+中性小字，无营销词
// 用法: node scripts/gen-xhs-cover-skill-clean.mjs
// 输出: 小红书分享/封面-Skill介绍-clean.png
import { createCanvas, loadImage } from 'canvas'
import fs from 'node:fs'
import path from 'node:path'

const BG = process.argv[2] || 'xiyu-output/img_b62e18e2-6519-494c-aa88-af9cf47d5391_01.png'
const W = 1080, H = 1440

const FF = '"Microsoft YaHei","PingFang SC",sans-serif'
const F = (size, weight = '400') => `${weight} ${size}px ${FF}`

const img = await loadImage(path.resolve(BG))

const canvas = createCanvas(W, H)
const ctx = canvas.getContext('2d')

// 背景
const scale = Math.max(W / img.width, H / img.height)
const dw = img.width * scale, dh = img.height * scale
ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh)

const veil = ctx.createLinearGradient(0, 0, 0, H)
veil.addColorStop(0, 'rgba(8,12,26,.50)')
veil.addColorStop(.5, 'rgba(8,12,26,.70)')
veil.addColorStop(1, 'rgba(8,12,26,.88)')
ctx.fillStyle = veil
ctx.fillRect(0, 0, W, H)

// 雷达波纹（左上角）
ctx.strokeStyle = 'rgba(255,94,140,.30)'
ctx.lineWidth = 2
for (let i = 1; i <= 4; i++) {
  ctx.beginPath()
  ctx.arc(96, 132, 36 * i, 0, Math.PI * 2)
  ctx.stroke()
}
ctx.fillStyle = '#ff5e8c'
ctx.beginPath(); ctx.arc(96, 132, 10, 0, Math.PI * 2); ctx.fill()

// 扫描扇形
const sweep = ctx.createRadialGradient(96, 132, 20, 96, 132, 150)
sweep.addColorStop(0, 'rgba(255,94,140,.28)')
sweep.addColorStop(1, 'rgba(255,94,140,0)')
ctx.fillStyle = sweep
ctx.beginPath()
ctx.moveTo(96, 132)
ctx.arc(96, 132, 150, -Math.PI / 2, -Math.PI / 2 + Math.PI / 3)
ctx.closePath()
ctx.fill()

// 主标题（单行大字）
ctx.textAlign = 'center'
ctx.fillStyle = '#ffffff'
ctx.font = F(138, '700')
ctx.fillText('AI资源雷达', W / 2, 760)

// 中性副标题（不提免费/不提安装）
ctx.font = F(44, '400')
ctx.fillStyle = 'rgba(255,255,255,.85)'
ctx.fillText('每日信息 · 一问便知', W / 2, 870)

// 右下角小字
ctx.textAlign = 'right'
ctx.font = F(30, '400')
ctx.fillStyle = 'rgba(255,255,255,.55)'
ctx.fillText('每日更新', W - 64, H - 64)

fs.writeFileSync('小红书分享/封面-Skill介绍-clean.png', canvas.toBuffer('image/png'))
console.log('done → 小红书分享/封面-Skill介绍-clean.png')
