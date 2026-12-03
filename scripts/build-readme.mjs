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
const platCnt = new Set(acts.map(a => a.platform)).size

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

// —— shields.io 徽章（静态生成，随 commit 固化）——
const badge = (label, value, color) => {
  const enc = (s) => encodeURIComponent(s).replace(/-/g, '--')
  return `![${label}](https://img.shields.io/badge/${enc(label)}-${enc(String(value))}-${color})`
}
const valOk = valuation && valuation.date === today && valuation.totalYuan > 0
const badgesZh = [
  badge('进行中活动', acts.length, 'ff5e8c'),
  badge('覆盖平台', platCnt, '7c5cff'),
  badge('收录总数', all.length, '2ea44f'),
  badge('今日新增', all.filter(isNewToday).length, 'f59e0b'),
  ...(valOk ? [badge('进行中折合', `¥${valuation.totalYuan}`, 'd97706')] : []),
]
const badgesEn = [
  badge('Active offers', acts.length, 'ff5e8c'),
  badge('Platforms', platCnt, '7c5cff'),
  badge('Total listings', all.length, '2ea44f'),
  badge('New today', all.filter(isNewToday).length, 'f59e0b'),
  ...(valOk ? [badge('Est. value', `$${(valuation.totalYuan / 6.66).toFixed(0)}`, 'd97706')] : []),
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
  `> 📡 共 **${acts.length} 项**进行中活动（覆盖 ${platCnt} 个平台），逐条标注额度 / 有效期 / 领取方式，到期自动下架 → **[查看完整清单](${SITE})**`,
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
  `> 📡 **${acts.length}** active offers across **${platCnt}** platforms, each with credits / validity / how-to-get, auto-delisted on expiry → **[Browse all](${SITE})**`,
  '',
  `<sub>Data snapshot: ${syncTime} (UTC) · Est. value is our own estimate from official unit prices, for reference only · Terms apply per each platform</sub>`,
].join('\n')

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

inject('README.md', blockZh)
inject('README.en.md', blockEn)
console.log(`[readme] 进行中 ${acts.length} / 平台 ${platCnt} / 总数 ${all.length} / 今日新增 ${all.filter(isNewToday).length}${valOk ? ` / ¥${valuation.totalYuan}` : ''}`)
