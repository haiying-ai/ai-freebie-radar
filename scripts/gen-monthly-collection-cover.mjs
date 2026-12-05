// ============================================================
// 12月AI合集 v2 · 封面重做（2026-12-04 用户提供参考截图后定稿）
// 参考封面结构（「上海各区免费停车11月版」）：
//   视觉主体（logo 墙阵列）+ 下三分之一超大粗白标题两行压底 + 小字标签行
//   ——去掉统计数字、去掉分组预览条，封面只留「停住滑动」的元素
// 内容卡另行参照其浅底长表（v3 再改，本次只动封面）
// 用法：node scripts/gen-monthly-collection-cover.mjs [YYYY-MM]
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { createCanvas, loadImage } from 'canvas'

const W = 1242, H = 1656, SS = 2
const FF = '"Microsoft YaHei","PingFang SC",sans-serif'

const snap = JSON.parse(fs.readFileSync(new URL('../data/activities.json', import.meta.url), 'utf8'))
const actives = snap.data.filter(a => a.status === 'active')
const platCnt = new Set(actives.map(a => a.platform)).size
const monthTag = process.argv[2] || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
const [yy, mm] = monthTag.split('-')
const outDir = path.join('小红书分享', `${monthTag}-AI合集`)
fs.mkdirSync(outDir, { recursive: true })

// ---- 图标加载（SVG 无尺寸时注入 width/height；失败跳过）----
const LOGO_META = (() => { try { return JSON.parse(fs.readFileSync(new URL('../data/platform-logos.json', import.meta.url), 'utf8')) } catch { return {} } })()
async function loadLogoSafe(p) {
  let buf = fs.readFileSync(p)
  // 只在 <svg> 开标签本身内检查 width（文件头 400 字节可能含 <rect width=...> 造成误判）
  const open = buf.toString('utf8').match(/<svg[^>]*>/i)?.[0] || ''
  if (open && !/\swidth=/i.test(open)) {
    const vb = open.match(/viewBox=['"]([-\d.\s]+)['"]/i)
    if (vb) {
      const parts = vb[1].trim().split(/\s+/).map(Number)
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        buf = Buffer.from(buf.toString('utf8').replace(/<svg([^>]*)>/i, `<svg$1 width="${parts[2]}" height="${parts[3]}">`), 'utf8')
      }
    }
  }
  return loadImage(buf)
}
// 封面 logo 墙：挑有真实图标的知名平台（识别度优先），4 列 × 4 行 = 16 格
const WALL = ['Kimi开放平台', '豆包工作', '腾讯混元', '百度文心',
  '智谱 GLM Coding Plan', '硅基流动', 'Trae', '阿里云百炼',
  'Qoder（阿里）', 'WorkBuddy', '可灵AI', '海绵音乐',
  '即梦AI', '魔搭社区', '哔哩哔哩 Index-Translate', '千问办公 QwenWork']
const wallImgs = []
for (const name of WALL) {
  const meta = LOGO_META[name]
  if (!meta?.file) continue
  try { wallImgs.push({ img: await loadLogoSafe(path.join('assets/logos', meta.file)), dark: !!meta.dark_bg, color: meta.color, name }) } catch {}
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}
const F = (size, weight = '400') => `${weight} ${size}px ${FF}`

const canvas = createCanvas(W * SS, H * SS)
const ctx = canvas.getContext('2d')
ctx.scale(SS, SS)

// 背景：深蓝渐变（与账号同源）+ 双粉光晕（右上主晕 + 左下弱晕，生图版质感）
const bg = ctx.createLinearGradient(0, 0, W, H)
bg.addColorStop(0, '#101828'); bg.addColorStop(.5, '#16213b'); bg.addColorStop(1, '#0b1224')
ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H)
const glow = ctx.createRadialGradient(W * .82, 150, 40, W * .82, 150, 560)
glow.addColorStop(0, 'rgba(255,94,140,.22)'); glow.addColorStop(1, 'rgba(255,94,140,0)')
ctx.fillStyle = glow; ctx.fillRect(0, 0, W, 800)
const glow2 = ctx.createRadialGradient(W * .1, H * .55, 30, W * .1, H * .55, 420)
glow2.addColorStop(0, 'rgba(123,92,242,.14)'); glow2.addColorStop(1, 'rgba(123,92,242,0)')
ctx.fillStyle = glow2; ctx.fillRect(0, H * .3, W, H * .5)

// ---- 视觉主体：4×4 真实图标墙（白托渐变+双层投影，生图版立体质感）----
const cell = 200, gap = 24, cols = 4
const gridW = cols * cell + (cols - 1) * gap
const gx = (W - gridW) / 2, gy = 130
wallImgs.slice(0, 16).forEach(({ img, dark, color }, i) => {
  const cx = gx + (i % cols) * (cell + gap), cy = gy + Math.floor(i / cols) * (cell + gap)
  // 外卡：淡白玻璃底
  ctx.fillStyle = 'rgba(255,255,255,.07)'
  roundRect(ctx, cx, cy, cell, cell, 32); ctx.fill()
  // 图标托卡投影两层（近软投影 + 远弥散），立体感关键
  const pad = 40, ix0 = cx + pad, iy0 = cy + pad, iw0 = cell - pad * 2
  ctx.save()
  ctx.shadowColor = 'rgba(3,8,18,.55)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12
  ctx.fillStyle = dark ? (color || '#2a3652') : '#ffffff'
  roundRect(ctx, ix0, iy0, iw0, iw0, 24); ctx.fill()
  ctx.restore()
  // 托卡内上亮下暗微渐变（生图版白托的体积感）
  const cardGrad = ctx.createLinearGradient(0, iy0, 0, iy0 + iw0)
  if (dark) { cardGrad.addColorStop(0, 'rgba(255,255,255,.14)'); cardGrad.addColorStop(1, 'rgba(0,0,0,.10)') }
  else { cardGrad.addColorStop(0, 'rgba(255,255,255,.9)'); cardGrad.addColorStop(1, 'rgba(228,226,240,.75)') }
  ctx.fillStyle = cardGrad
  roundRect(ctx, ix0, iy0, iw0, iw0, 24); ctx.fill()
  // 托卡顶部 1px 高光描边
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.2
  roundRect(ctx, ix0 + .5, iy0 + .5, iw0 - 1, iw0 - 1, 24); ctx.stroke()
  const iw = iw0 - 26
  const ratio = Math.min(iw / img.width, iw / img.height)
  const dw = img.width * ratio, dh = img.height * ratio
  // 图标本体轻投影（贴托面）
  ctx.save()
  ctx.shadowColor = 'rgba(20,16,44,.30)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3
  ctx.drawImage(img, cx + (cell - dw) / 2, cy + (cell - dh) / 2, dw, dh)
  ctx.restore()
})

// ---- 标题区暗色底幕：与上方白托图标墙拉开色差（用户反馈第4点）----
const bandTop = gy + 4 * cell + 3 * gap + 30   // 墙底之下
// 底幕带轻微上深下浅渐变，衔接更自然
const bandGrad = ctx.createLinearGradient(0, bandTop, 0, H)
bandGrad.addColorStop(0, 'rgba(7,12,24,.80)'); bandGrad.addColorStop(1, 'rgba(9,14,28,.62)')
ctx.fillStyle = bandGrad
ctx.fillRect(0, bandTop, W, H - bandTop)
// 底幕与墙之间粉色发光分隔线（生图版质感：亮芯 + 弥散晕）
const sepY = bandTop
ctx.save()
ctx.shadowColor = 'rgba(255,94,140,.9)'; ctx.shadowBlur = 24
const sepGrad = ctx.createLinearGradient(0, sepY, W, sepY)
sepGrad.addColorStop(0, 'rgba(255,94,140,0)'); sepGrad.addColorStop(.5, 'rgba(255,110,150,.95)'); sepGrad.addColorStop(1, 'rgba(255,94,140,0)')
ctx.fillStyle = sepGrad; ctx.fillRect(0, sepY - 2, W, 5)
ctx.restore()

// ---- 超大粗白标题两行压底（渐变白 + 强投影，生图版冲击力）----
const titleLines = [`${mm}月免费`, 'AI资源合集']
ctx.textAlign = 'center'
const titleBlockH = 2 * 150 + 60
const titleY0 = bandTop + (H - bandTop - titleBlockH - 110) / 2 + 140
titleLines.forEach((t, i) => {
  const ty = titleY0 + i * 168
  ctx.font = F(140, '900')
  // 三层：弥散投影 → 贴身投影 → 渐变白主体
  ctx.save()
  ctx.shadowColor = 'rgba(3,6,14,.9)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10
  ctx.fillStyle = 'rgba(6,10,20,.9)'
  ctx.fillText(t, W / 2, ty)
  ctx.restore()
  ctx.fillStyle = 'rgba(6,10,20,.85)'
  ctx.fillText(t, W / 2 + 5, ty + 5)
  const tg = ctx.createLinearGradient(0, ty - 120, 0, ty + 30)
  tg.addColorStop(0, '#ffffff'); tg.addColorStop(1, '#cfd6ea')
  ctx.fillStyle = tg
  ctx.fillText(t, W / 2, ty)
})

// ---- 标题下小字标签行（粉色药丸 + 轻投影，与标题同风格）----
const pill = `${actives.length} 项 · ${platCnt} 个平台`
ctx.font = F(30, '800')
const pw = ctx.measureText(pill).width + 64
ctx.save()
ctx.shadowColor = 'rgba(255,94,140,.45)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 6
ctx.fillStyle = '#ff5e8c'
roundRect(ctx, (W - pw) / 2, H - 118, pw, 62, 31); ctx.fill()
ctx.restore()
ctx.fillStyle = '#ffffff'
ctx.fillText(pill, W / 2, H - 76)
ctx.textAlign = 'left'

// 页脚小字（安全区内右下角，非关键信息）
ctx.fillStyle = '#5b6780'; ctx.font = F(20); ctx.textAlign = 'right'
ctx.fillText('每日整理', W - 60, H - 40)
ctx.textAlign = 'left'

const out = path.join(outDir, '01-封面.png')
fs.writeFileSync(out, canvas.toBuffer('image/png'))
console.log('OK ->', out, `${canvas.width}x${canvas.height}`, `logo墙${wallImgs.length}格`)
