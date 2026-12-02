// 小红书 Skill 介绍笔记封面：1080×1440（3:4），科技背景 + 「AI资源雷达」大字
// 用法: node scripts/gen-xhs-cover-skill.mjs
// 输出: 小红书分享/封面-Skill介绍.png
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

// 背景：等比放大铺满并居中裁切
const scale = Math.max(W / img.width, H / img.height)
const dw = img.width * scale, dh = img.height * scale
ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh)

// 暗色遮罩
const veil = ctx.createLinearGradient(0, 0, 0, H)
veil.addColorStop(0, 'rgba(8,12,26,.50)')
veil.addColorStop(.5, 'rgba(8,12,26,.70)')
veil.addColorStop(1, 'rgba(8,12,26,.88)')
ctx.fillStyle = veil
ctx.fillRect(0, 0, W, H)

// 雷达波纹（左上角品牌元素）
ctx.strokeStyle = 'rgba(255,94,140,.30)'
ctx.lineWidth = 2
for (let i = 1; i <= 4; i++) {
  ctx.beginPath()
  ctx.arc(96, 132, 36 * i, 0, Math.PI * 2)
  ctx.stroke()
}
ctx.fillStyle = '#ff5e8c'
ctx.beginPath(); ctx.arc(96, 132, 10, 0, Math.PI * 2); ctx.fill()

// 扫描线（从波纹中心扫过的渐变扇形）
const sweep = ctx.createRadialGradient(96, 132, 20, 96, 132, 150)
sweep.addColorStop(0, 'rgba(255,94,140,.28)')
sweep.addColorStop(1, 'rgba(255,94,140,0)')
ctx.fillStyle = sweep
ctx.beginPath()
ctx.moveTo(96, 132)
ctx.arc(96, 132, 150, -Math.PI / 2, -Math.PI / 2 + Math.PI / 3)
ctx.closePath()
ctx.fill()

// 主标题「AI资源雷达」（单行）
ctx.textAlign = 'center'
ctx.fillStyle = '#ffffff'
ctx.font = F(138, '700')
ctx.fillText('AI资源雷达', W / 2, 740)

// 副标题
ctx.font = F(44, '400')
ctx.fillStyle = 'rgba(255,255,255,.85)'
ctx.fillText('每天哪里有免费 AI 资源', W / 2, 850)
ctx.fillText('问它一句就知道', W / 2, 920)

// Skill 徽标提示
ctx.font = F(36, '600')
ctx.fillStyle = '#7ee0ff'
ctx.fillText('已做成 Skill · 一句话安装', W / 2, 1020)

// 右下角小字
ctx.textAlign = 'right'
ctx.font = F(30, '400')
ctx.fillStyle = 'rgba(255,255,255,.55)'
ctx.fillText('开源 · 每日更新', W - 64, H - 64)

fs.writeFileSync('小红书分享/封面-Skill介绍.png', canvas.toBuffer('image/png'))
console.log('done → 小红书分享/封面-Skill介绍.png')
