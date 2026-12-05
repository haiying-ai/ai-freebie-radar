// ============================================================
// 12月AI合集 · 多图表格卡生成（2026-12-04 用户定稿）
// 参考：小红书「上海各区免费停车🅿️攻略|11月立冬版」合集玩法
//   封面（大标题+统计）→ 按分类的表格卡（对应「按区分组」）→ 结尾免责+互动卡
// 数据：本地快照 data/activities.json（status=active），与 gen-xhs-card.mjs 同源
// 版式：延续账号深蓝渐变+粉+金识别度；2 倍超采样导出（1242×1656 逻辑尺寸）
// 纪律：金色只给 ¥N/大标题、粉色只给品牌行/表头/分组条；最多 2 种装饰维度（无星尘无金币无发光）
// 用法：node scripts/gen-monthly-collection.mjs [YYYY-MM]  （默认当月）
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { createCanvas, loadImage } from 'canvas'

const W = 1242, H = 1656, SS = 2
const FF = '"Microsoft YaHei","PingFang SC",sans-serif'

// ---- 数据：本地快照为权威源 ----
const snapPath = new URL('../data/activities.json', import.meta.url)
const snap = JSON.parse(fs.readFileSync(snapPath, 'utf8'))
const actives = snap.data.filter(a => a.status === 'active')

// ---- 分类分组顺序（与分批清单 v9 口径一致）----
const CAT_ORDER = ['模型API额度', '对话积分', '云服务器·算力', 'Agent搭建额度', '图片生成', '视频生成']
const CAT_LABEL = { '图片生成': '图片·视频创作' } // v9 口径：图片+视频合并展示，但此处保持原分类更清晰

// 分组合并（图片+视频合并为一张卡，其余独立）
const groups = []
for (const c of CAT_ORDER) {
  if (c === '视频生成') continue
  const items = actives.filter(a => a.category === c || (c === '图片生成' && a.category === '视频生成'))
  if (!items.length) continue
  groups.push({ cat: c === '图片生成' ? '图片·视频创作' : c, items })
}

// ---- 有效期格式化（仅月日，无年份落款）----
function expShort(a) {
  const e = a.expires_at
  if (!e) return '长期'
  const d = new Date(e)
  if (isNaN(d)) return '长期'
  const p = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric' }).formatToParts(d)
  const g = t => p.find(x => x.type === t)?.value || ''
  return `至${parseInt(g('month'))}月${parseInt(g('day'))}日`
}

// ---- 额度语义压缩（复用分批清单的兜底：去空格/去括号内长说明，无省略号）----
function compactCredit(s) {
  let t = String(s || '').replace(/\s+/g, ' ').trim()
  t = t.replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '')
  t = t.replace(/，.*$/, '').replace(/,.*$/, '')
  return t.trim() || String(s || '')
}
// 副标题截断：机械 slice 会截出生硬尾巴（如「永久免费 +」）→ 标点/词边界回退
function subTrim(s, max = 18) {
  let t = String(s || '').replace(/（[^）]*）|\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  let cut = t.slice(0, max)
  // 回退到「·/-/+/、」或空格边界，再去尾部悬挂符号
  const m = cut.match(/^(.+?)[·\-+、\s]/)
  if (m && m[1].length >= 6) cut = m[1]
  cut = cut.replace(/\s*[·\-+、，]\s*$/, '').trim()
  return cut
}

// ---- 图标映射（与 gen-xhs-card 同源）----
const LOGO_META = new Map()
try {
  const metaRaw = JSON.parse(fs.readFileSync(new URL('../data/platform-logos.json', import.meta.url), 'utf8'))
  for (const [k, v] of Object.entries(metaRaw)) LOGO_META.set(k, v)
} catch {}
const LOGO_DIR = 'assets/logos'
const logoMap = new Map()
// SVG 无 width/height 时 loadImage 会抛错（canvas 库要求显式尺寸）：
// 从 viewBox 推导并注入 width/height 后再加载；仍失败则留空走徽章兜底。
async function loadLogoSafe(p) {
  let buf = fs.readFileSync(p)
  // 只在 <svg> 开标签本身内检查 width（文件头 400 字节可能含 <rect width=...> 造成误判）
  const open = buf.toString('utf8').match(/<svg[^>]*>/i)?.[0] || ''
  if (open && !/\swidth=/i.test(open)) {
    const vb = open.match(/viewBox=['"]([-\d.\s]+)['"]/i)
    if (vb) {
      const parts = vb[1].trim().split(/\s+/).map(Number)
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        let s = buf.toString('utf8')
        s = s.replace(/<svg([^>]*)>/i, `<svg$1 width="${parts[2]}" height="${parts[3]}">`)
        buf = Buffer.from(s, 'utf8')
      }
    }
  }
  return loadImage(buf)
}
for (const a of actives) {
  const meta = LOGO_META.get(String(a.platform || ''))
  if (meta?.file && !logoMap.has(meta.file)) {
    try { logoMap.set(meta.file, await loadLogoSafe(path.join(LOGO_DIR, meta.file))) } catch { /* 徽章兜底 */ }
  }
}

// ---- 平台名展示（合集卡直接用真实平台名——合集是站内自留地，历史内容卡才有品牌词顾虑）----
const platName = a => String(a.platform || '').replace(/\s+/g, ' ').trim()

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
const brandColors = ['#ff5e8c', '#5b8cff', '#3fbf9f', '#f6a55c', '#9b7ef2', '#e8655a']
function platColor(s) {
  let h = 0
  for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return brandColors[h % brandColors.length]
}

function newPage() {
  const canvas = createCanvas(W * SS, H * SS)
  const ctx = canvas.getContext('2d')
  ctx.scale(SS, SS)
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, '#101828'); bg.addColorStop(.5, '#16213b'); bg.addColorStop(1, '#0b1224')
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W * .85, 110, 30, W * .85, 110, 480)
  glow.addColorStop(0, 'rgba(255,94,140,.20)'); glow.addColorStop(1, 'rgba(255,94,140,0)')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, 620)
  return { canvas, ctx }
}

// 浅底表格页（2026-12-04 参考截图定稿：仿参考笔记的浅色纸底高密长表）
function newLightPage(title) {
  const canvas = createCanvas(W * SS, H * SS)
  const ctx = canvas.getContext('2d')
  ctx.scale(SS, SS)
  // 浅米白纸底 + 顶部淡紫渐变条（参考卡片的浅紫调）
  ctx.fillStyle = '#f3eff8'; ctx.fillRect(0, 0, W, H)
  const band = ctx.createLinearGradient(0, 0, 0, 300)
  band.addColorStop(0, '#e7dcf5'); band.addColorStop(1, '#f3eff8')
  ctx.fillStyle = band; ctx.fillRect(0, 0, W, 300)
  // 顶部标题（紫色粗体居中，如参考卡「浦东新区|免费停车攻略」）
  ctx.textAlign = 'center'
  ctx.fillStyle = '#7c5cb8'; ctx.font = F(44, '900')
  ctx.fillText(title, W / 2, 110)
  ctx.textAlign = 'left'
  return { canvas, ctx }
}
const F = (size, weight = '400') => `${weight} ${size}px ${FF}`

// ---- 统计 ----
const platCnt = new Set(actives.map(a => a.platform)).size
const monthTag = process.argv[2] || `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
const [yy, mm] = monthTag.split('-')
const outDir = path.join('小红书分享', `${monthTag}-AI合集`)
fs.mkdirSync(outDir, { recursive: true })
const pages = []

// 封面由 scripts/gen-monthly-collection-cover.mjs 单独生成（2026-12-04 参考截图定稿的 logo 墙+大标题版），
// 本脚本只产出分类表格卡与结尾卡；导出前先把封面 png 复制进清单以统一编号。
const coverPath = path.join(outDir, '01-封面.png')
let coverFromScript = false
try { coverFromScript = fs.existsSync(coverPath) } catch {}

// ================= 分类表格卡（v2 浅底高密长表，参考截图定稿） =================
// 每页 24 行左右：细分隔线、无图标位、行高 52；表头列「平台 | 可享额度 | 有效期」
let pageIdx = 1
for (const g of groups) {
  const perPage = 24
  // 平衡分页：按perPage切块后若末块 ≤2 行（孤行页太空），回并入前页（前页最多 26 行仍可读）
  const raw = []
  for (let i = 0; i < g.items.length; i += perPage) raw.push(g.items.slice(i, i + perPage))
  if (raw.length > 1 && raw[raw.length - 1].length <= 2) {
    const last = raw.pop()
    raw[raw.length - 1] = raw[raw.length - 1].concat(last)
  }
  const chunks = raw
  chunks.forEach((items, ci) => {
    const partTag = chunks.length > 1 ? `（${ci + 1}/${chunks.length}）` : ''
    const { canvas, ctx } = newLightPage(`${g.cat}${partTag}｜${mm}月AI合集`)
    // 右上角页码与右下角水印已按用户 2026-12-04 反馈取消（15:52）
    // 列头（浅紫底条 + 三列对齐，生图版工整度）
    const ty = 160
    ctx.fillStyle = 'rgba(124,92,184,.10)'
    roundRect(ctx, 84, ty - 38, W - 168, 62, 14); ctx.fill()
    ctx.fillStyle = '#7c5cb8'; ctx.font = F(25, '800')
    ctx.fillText('平台 / 项目', 100, ty)
    ctx.textAlign = 'right'
    ctx.fillText('可享额度', 800, ty)
    ctx.fillText('有效期', W - 100, ty)
    ctx.textAlign = 'left'
    // 三列竖向浅分隔线（与生图版列分区一致，线颜色同表头底条）
    const colX = [452, 1010]  // 名字|额度、额度|有效期 分界
    ctx.strokeStyle = 'rgba(124,92,184,.18)'
    ctx.lineWidth = 1
    // 分隔线 + 行（行高自适应：行少时拉高行距布满版面并配平台图标，行多时 52 高密度）
    const rowTop = ty + 26
    const rh = Math.max(52, Math.min(210, Math.floor(1280 / items.length)))
    items.forEach((a, i) => {
      const y = rowTop + i * rh
      // 斑马线（隔行极淡紫底，与行区域对齐：y 行顶线 → y+52 下一行顶线）
      if (i % 2 === 1) {
        ctx.fillStyle = 'rgba(124,92,184,.05)'
        ctx.fillRect(84, y, W - 168, rh)
      }
      ctx.strokeStyle = 'rgba(124,92,184,.16)'
      ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(84, y); ctx.lineTo(W - 84, y); ctx.stroke()
      // 宽行（rh≥110）与高密行统一配平台图标；无真实图标用品牌色首字徽章兜底（保证每行都有图标）
      const meta0 = LOGO_META.get(String(a.platform || ''))
      let icon = logoMap.get(meta0?.file || '')
      const big = rh >= 110
      const isz = big ? 64 : 36
      const iy = y + (rh - isz) / 2
      const ix = big ? 104 : 100
      if (icon) {
        // 图标底托：dark_bg 垫品牌色，其余白托；统一加细描边（工整度：所有图标同尺寸同圆角同描边）
        if (meta0?.dark_bg) { ctx.fillStyle = meta0.color || '#2a3652'; roundRect(ctx, ix, iy, isz, isz, big ? 16 : 9); ctx.fill() }
        else { ctx.fillStyle = '#ffffff'; roundRect(ctx, ix, iy, isz, isz, big ? 16 : 9); ctx.fill() }
        ctx.strokeStyle = 'rgba(124,92,184,.35)'; ctx.lineWidth = 1
        roundRect(ctx, ix + .5, iy + .5, isz - 1, isz - 1, big ? 16 : 9); ctx.stroke()
        const ir = Math.min((isz - (big ? 12 : 5)) / icon.width, (isz - (big ? 12 : 5)) / icon.height)
        const dw = icon.width * ir, dh = icon.height * ir
        ctx.drawImage(icon, ix + (isz - dw) / 2, iy + (isz - dh) / 2, dw, dh)
      } else {
        // 品牌色首字徽章兜底（与每日出图 drawBadge 同思路）
        ctx.fillStyle = meta0?.color || platColor(String(a.platform || ''))
        roundRect(ctx, ix, iy, isz, isz, big ? 16 : 9); ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.font = F(big ? 30 : 17, '800')
        ctx.textAlign = 'center'
        ctx.fillText((String(a.platform || '?')).trim().charAt(0).toUpperCase(), ix + isz / 2, iy + isz / 2 + (big ? 11 : 6))
        ctx.textAlign = 'left'
      }
      // 平台名（主名；超宽自适应缩号，避免压到右侧额度列；宽行用 420px 上限，仍长则去括号后缀）
      // 额度列右对齐于 x=800：按本行额度实际左缘动态收紧平台名可用宽度，杜绝粘连
      // 工整度：额度字号收敛到 3 档（22/19/16，宽行+2），全表视觉统一不跳变
      const nm = platName(a)
      const credit = compactCredit(a.credit_value)
      let fsC = credit.length <= 14 ? 22 : credit.length <= 20 ? 19 : 16
      if (big) fsC += 2
      ctx.font = F(fsC, '800')
      if (ctx.measureText(credit).width > 340) { fsC = 16; ctx.font = F(fsC, '800') }
      const creditLeft = 800 - ctx.measureText(credit).width - 20  // 额度左缘再留 20px 间隙
      const nmX = big ? 190 : 148
      const nmMax0 = big ? 420 : 340
      const nmMax = nmX + nmMax0 < creditLeft ? nmMax0 : creditLeft - nmX
      // 工整度：平台名字号收敛到 2 档（普通 23 / 宽行 30），只在超宽时缩号
      let fsN = big ? 30 : 23
      ctx.font = F(fsN, '700')
      while (fsN > 14 && ctx.measureText(nm).width > nmMax) { fsN -= 2; ctx.font = F(fsN, '700') }
      let nmShow = nm
      if (ctx.measureText(nmShow).width > nmMax) {
        nmShow = nm.replace(/（[^）]*）|\([^)]*\)/g, '').trim() || nm  // 去括号后缀再试
        fsN = big ? 30 : 23
        ctx.font = F(fsN, '700')
        while (fsN > 14 && ctx.measureText(nmShow).width > nmMax) { fsN -= 2; ctx.font = F(fsN, '700') }
      }
      ctx.fillStyle = '#3a2f52'
      ctx.fillText(nmShow, nmX, y + rh / 2 + 12)
      // 额度（深紫粗体；字号已在上方与平台名联立时算好，绘制前必须重设字体——
      // 名字缩号循环把 ctx.font 改成了 700 字重，直接 fillText 会用错字体导致宽度失准）
      ctx.textAlign = 'right'
      ctx.font = F(fsC, '800')
      ctx.fillStyle = '#7c5cb8'
      ctx.fillText(credit, 800, y + rh / 2 + 10)
      // 有效期（加深颜色；工整度：全表统一 20/23 一档，不再随行高跳变）
      ctx.fillStyle = '#6b5a8f'; ctx.font = F(big ? 23 : 20, '700')
      ctx.fillText(expShort(a), W - 100, y + rh / 2 + 10)
      ctx.textAlign = 'left'
    })
    // 底部说明行（表内补充分隔线以下）
    const yEnd = rowTop + items.length * rh
    ctx.strokeStyle = 'rgba(124,92,184,.16)'
    ctx.beginPath(); ctx.moveTo(84, yEnd); ctx.lineTo(W - 84, yEnd); ctx.stroke()
    ctx.fillStyle = '#9a8ab8'; ctx.font = F(22)
    ctx.fillText(`本类 ${g.items.length} 项 · 额度均为官方公示口径`, 100, yEnd + 46)
    // 页脚（右下角「每日整理」已按用户 2026-12-04 反馈取消；保留左下角规则声明）
    ctx.fillStyle = '#b0a2c8'; ctx.font = F(20)
    ctx.fillText('规则以官方页面为准', 100, H - 46)
    pages.push({ canvas, name: `${String(pageIdx + 1).padStart(2, '0')}-${g.cat}${partTag ? `-${ci + 1}` : ''}.png`, light: true })
    pageIdx++
  })
}

// ================= 结尾卡已按用户 2026-12-04 反馈取消（「最后一张图可以不要」） =================

// ---- 导出 ----
for (const p of pages) {
  const out = path.join(outDir, p.name)
  fs.writeFileSync(out, p.canvas.toBuffer('image/png'))
  console.log('OK ->', out, `${p.canvas.width}x${p.canvas.height}`)
}
console.log(`\n合集完成：${pages.length} 张（封面 1 + 分类表 ${pageIdx - 1}）｜active ${actives.length} / 平台 ${platCnt}`)
