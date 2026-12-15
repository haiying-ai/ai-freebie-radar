#!/usr/bin/env node
/**
 * build-readme.mjs — README 动态数据区块生成（2026-12-03 新增，引流用）
 *
 * 从 data/activities.json + data/valuation.json 读取当前数据，生成：
 *   ① 实时数据徽章行（进行中/覆盖平台/收录总数/今日新增/折合价值）
 *   ② 今日新增活动表格（与小红书图同源口径；无新增时回退最近更新）
 * 注入 README.md / README.en.md 中 <!-- DYNAMIC:STATS START --> ~ END 标记之间。
 * 每日定时任务在 git push 前运行一次，README 随每日 commit 自动刷新。
 *
 * 用法：node scripts/build-readme.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'))

const snap = read('data/activities.json')
const acts = (snap.data || []).filter(a => a.status === 'active')
const all = snap.data || []
let valuation = null
try { valuation = read('data/valuation.json') } catch { /* 无估值文件则跳过 ¥ 徽章 */ }

// —— 上海时区日期 ——
const sh = (d) => {
  const f = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' })
  const p = {}
  for (const { type, value } of f.formatToParts(d)) p[type] = value
  return `${p.year}-${p.month}-${p.day}`
}
const today = sh(new Date())
const dateTag = today // YYYY-MM-DD

// —— 平台数 ——
// 2026-12-03 v13 口径统一：覆盖平台 = 全量收录活动去重平台（与小红书图三栏统计一致，12-03 用户问询后定稿）
const platCnt = new Set(all.map(a => a.platform)).size

// —— 今日新增（created_at 或 last_updated 为今天；按 id 降序取 8）——
const isNewToday = (a) => {
  const c = String(a.created_at || '').slice(0, 10)
  const u = String(a.last_updated || '').slice(0, 10)
  return c === today || u === today
}
let fresh = all.filter(isNewToday).sort((a, b) => b.id - a.id)
let freshTitleZh = `🆕 今日新增（${Number(today.slice(5, 7))}月${Number(today.slice(8, 10))}日）`
let freshTitleEn = `🆖 New today (Dec ${Number(today.slice(8, 10))})`
if (!fresh.length) {
  fresh = [...all].sort((a, b) => String(b.last_updated || '').localeCompare(String(a.last_updated || ''))).slice(0, 8)
  freshTitleZh = '🔄 最近更新（今日无新增）'
  freshTitleEn = '🔄 Recently updated (no new today)'
} else if (fresh.length > 8) {
  fresh = fresh.slice(0, 8)
}

// —— 压缩额度文本（README 空间充裕，放宽到 30 字）——
const shortCv = (cv) => {
  let s = String(cv || '以官方页面为准').replace(/\s+/g, ' ').trim()
  if (s.length <= 30) return s
  const cut = s.slice(0, 30)
  for (let j = cut.length - 1; j >= Math.max(0, 20); j--) {
    if ('，、（(·/＋+ '.includes(cut[j])) return cut.slice(0, j) + '…'
  }
  return cut + '…'
}
const shortExp = (a) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(a.expires_at || ''))
  return m ? ` · 至 ${m[1]}-${m[2]}-${m[3]}` : ''
}

// —— 自绘徽章（2026-12-03 v13 用户要求字号加大；v14 反馈 46px 太大换行 → 32px 铺满一行）——
// 输出 assets/readme-badges/*.svg，README 用 <img height="32"> 引用相对路径（GitHub 自动解析）。
// 5 个徽章总宽目标 ≤820px（GitHub 正文约 830px），超了就压缩内边距/估宽。
const BIG = { H: 32, PAD: 10, FS: 14 }
const textW = (s) => {
  let w = 0
  for (const ch of String(s)) w += ch.charCodeAt(0) > 0x2e7f ? 14 : 8  // 中文全角估宽 / ASCII
  return Math.ceil(w)
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
let badgeSeq = 0
const badge = (label, value, color, key) => {
  const lw = textW(label), vw = textW(value)
  const w = lw + vw + BIG.PAD * 4
  const split = lw + BIG.PAD * 2            // 灰/彩分界
  const cx = split / 2                      // 标签中心
  const vx = split + (vw + BIG.PAD * 2) / 2 // 数值中心
  const cy = Math.round(BIG.H / 2) + 6      // 基线
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${BIG.H}" role="img" aria-label="${esc(label)}: ${esc(value)}">` +
    `<title>${esc(label)}: ${esc(value)}</title>` +
    `<linearGradient id="g" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>` +
    `<clipPath id="r"><rect width="${w}" height="${BIG.H}" rx="8"/></clipPath>` +
    `<g clip-path="url(#r)"><rect width="${w}" height="${BIG.H}" fill="#555"/>` +
    `<rect x="${split}" width="${w - split}" height="${BIG.H}" fill="#${color}"/>` +
    `<rect width="${w}" height="${BIG.H}" fill="url(#g)"/></g>` +
    `<g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="${BIG.FS}" font-weight="600">` +
    `<text x="${cx}" y="${cy}">${esc(label)}</text>` +
    `<text x="${vx}" y="${cy}">${esc(value)}</text>` +
    `</g></svg>`
  badgeSeq++
  const file = `assets/readme-badges/badge-${badgeSeq}-${key || 'x'}.svg`
  fs.mkdirSync(path.join(ROOT, 'assets/readme-badges'), { recursive: true })
  fs.writeFileSync(path.join(ROOT, file), svg, 'utf8')
  return `<img src="${file}" alt="${esc(label)}: ${esc(value)}" height="32" valign="middle">`
}
const valOk = valuation && valuation.date === today && valuation.totalYuan > 0
// 2026-12-15 晚用户定稿：对外不写钱，统一换算成 Token 亿数（¥0.6/百万 → ¥60/亿）。
const tokenYi = valOk ? (valuation.totalYuan / 60).toFixed(1) : null
const badgesZh = [
  badge('进行中活动', acts.length, 'ff5e8c', 'zh-active'),
  badge('覆盖平台', platCnt, '7c5cff', 'zh-plat'),
  badge('收录总数', all.length, '2ea44f', 'zh-total'),
  badge('今日新增', all.filter(isNewToday).length, 'f59e0b', 'zh-new'),
  ...(valOk ? [badge('进行中可领', `${tokenYi}亿Token`, 'd97706', 'zh-val')] : []),
]
const badgesEn = [
  badge('Active offers', acts.length, 'ff5e8c', 'en-active'),
  badge('Platforms', platCnt, '7c5cff', 'en-plat'),
  badge('Total listings', all.length, '2ea44f', 'en-total'),
  badge('New today', all.filter(isNewToday).length, 'f59e0b', 'en-new'),
  ...(valOk ? [badge('Free credits', `${Math.round(valuation.totalYuan / 0.6)}M Tokens`, 'd97706', 'en-val')] : []),
]

// —— 表格 ——
const tableZh = [
  `**${freshTitleZh}**`,
  '',
  '| 平台 | 额度 | 分类 |',
  '|---|---|---|',
  ...fresh.map(a => `| **${a.platform}** | ${shortCv(a.credit_value)}${shortExp(a)} | ${a.category || '—'} |`),
].join('\n')
const tableEn = [
  `**${freshTitleEn}**`,
  '',
  '| Platform | Credits | Category |',
  '|---|---|---|',
  ...fresh.map(a => `| **${a.platform}** | ${shortCv(a.credit_value)}${shortExp(a)} | ${a.category || '—'} |`),
].join('\n')

const SITE = 'https://ai-credit-hub-44763.app.workbuddy.host/?sharecode=RIOZLFZCRN'
const syncTime = String(snap.syncedAt || '').slice(0, 16).replace('T', ' ')

const blockZh = [
  `### 📊 实时数据（每日 09:10 自动核验更新）`,
  '',
  badgesZh.join(' '),
  '',
  tableZh,
  '',
  `> 📡 共 **${acts.length} 项**进行中活动 · 已收录 **${platCnt} 个平台 / ${all.length} 项**活动，逐条标注额度 / 有效期 / 领取方式，到期自动下架 → **[查看完整清单](${SITE})**`,
  '',
  `<sub>数据快照：${syncTime}（UTC） · 折合价值为本站按官方公示单价的估算，仅供参考 · 规则以各平台官方页面为准</sub>`,
].join('\n')

const blockEn = [
  `### 📊 Live stats (auto-verified daily at 09:10 CST)`,
  '',
  badgesEn.join(' '),
  '',
  tableEn,
  '',
  `> 📡 **${acts.length}** active offers · **${platCnt}** platforms / **${all.length}** listings in total, each with credits / validity / how-to-get, auto-delisted on expiry → **[Browse all](${SITE})**`,
  '',
  `<sub>Data snapshot: ${syncTime} (UTC) · Est. value is our own estimate from official unit prices, for reference only · Terms apply per each platform</sub>`,
].join('\n')

// —— 标题行动态化（2026-12-03 v15：README 首行「50+ AI 平台」旧数字随真实数据每日刷新）——
const HS = '<!-- DYNAMIC:HEADLINE START -->'
const HE = '<!-- DYNAMIC:HEADLINE END -->'
const headlineZh = [
  `**每天自动核验更新 ${platCnt} 个 AI 平台的免费额度，一页看全，到期自动下架。**`,
  '',
  `*A daily-verified index of free AI credits, GPU compute, API tokens and video-generation quotas across ${platCnt} platforms — expired offers are delisted automatically.*`,
].join('\n')
const headlineEn = `**A daily-verified index of free AI credits, GPU compute, API tokens and video-generation quotas across ${platCnt} platforms — one page, expired offers removed automatically.**`
const injectHeadline = (file, content) => {
  const p = path.join(ROOT, file)
  let md = fs.readFileSync(p, 'utf8')
  const escRe = (s) => s.replace(/[\-\[\]{}()*+?.,\\^$|#\s]/g, '\\$&')
  const re = new RegExp(`${escRe(HS)}[\\s\\S]*?${escRe(HE)}`)
  if (md.includes(HS) && md.includes(HE)) {
    md = md.replace(re, `${HS}\n${content}\n${HE}`)
  } else {
    throw new Error(`${file}: 找不到 DYNAMIC:HEADLINE 标记`)
  }
  fs.writeFileSync(p, md, 'utf8')
}

const inject = (file, block) => {
  const p = path.join(ROOT, file)
  let md = fs.readFileSync(p, 'utf8')
  const START = '<!-- DYNAMIC:STATS START -->'
  const END = '<!-- DYNAMIC:STATS END -->'
  const wrapped = `${START}\n${block}\n${END}`
  if (md.includes(START) && md.includes(END)) {
    md = md.replace(new RegExp(`${START.replace(/[\-\[\]{}()*+?.,\\^$|#\s]/g, '\\$&')}[\\s\\S]*?${END.replace(/[\-\[\]{}()*+?.,\\^$|#\s]/g, '\\$&')}`), wrapped)
  } else {
    // 无标记 → 注入到「解决什么问题」标题前（中英文锚点都试）
    const anchors = ['## 🤔 解决什么问题', '## 🤔 What Problem', '## ✨ 功能特性', '## ✨ Features']
    const anchor = anchors.find(a => md.includes(a))
    if (!anchor) throw new Error(`${file}: 找不到注入锚点，请手动添加 ${START}/${END} 标记`)
    md = md.replace(anchor, `${wrapped}\n\n---\n\n${anchor}`)
  }
  fs.writeFileSync(p, md, 'utf8')
  console.log(`OK ${file}（${block.split('\n').length} 行动态区块）`)
}

injectHeadline('README.md', headlineZh)
injectHeadline('README.en.md', headlineEn)
inject('README.md', blockZh)
inject('README.en.md', blockEn)
console.log(`[readme] 进行中 ${acts.length} / 平台 ${platCnt} / 总数 ${all.length} / 今日新增 ${all.filter(isNewToday).length}${valOk ? ` / ¥${valuation.totalYuan}` : ''}`)
