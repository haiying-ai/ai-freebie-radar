// 小红书每日分享图 · 生图模型版（2026-12-11 用户定稿）
// 用法: node scripts/gen-xhs-card-t2i.mjs [YYYY-MM-DD] [--prompt-only]
//   默认：读快照 → 选条 → 渲染提示词 → 熙娱 image2.6(gpt2l_4k) 生图 → 归档 小红书分享/<日期>.png
//   --prompt-only：只生成提示词，不调生图（供复核或余额不足时）
//   ★ 12-12 起：不再产出对照表.txt（图上已标各家平台名）
//
// 【用户定稿口径】
//   - 每日笔记图片全部走生图模型，不再用代码拼接版（gen-xhs-card.mjs 仅保留作数据核对）。
//   - 生图固定用熙娱 AI 的 image2.6 = modelKey `gpt2l_4k` / level 4K / quality low / ratio 3:4，
//     200 积分/张。除非用户有明确指令，不得换其它模型/档位。
//   - 色系、版式、五区结构见 scripts/xhs-card-t2i-template.txt，逐字不动，只填动态数据。
//   - 卡片图标必须明确写「对应平台官方 logo」+ 精确视觉特征，严禁用浣熊/波纹/文档等臆造符号。
//   - 本地快照 data/activities.json 是权威源；¥N 读 data/valuation.json（本站自测）。
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const XIYU = 'C:/Users/孙兵/.workbuddy/skills/xiyu-ai/scripts/xiyu.py'
const args = process.argv.slice(2)
const argDate = args.find(a => /^\d{4}-\d{2}-\d{2}$/.test(a))
const PROMPT_ONLY = args.includes('--prompt-only')

// ---- 日期（上海时区）----
const now = argDate ? new Date(argDate + 'T09:30:00+08:00') : new Date(Date.now() + 8 * 3600e3)
const y = now.getUTCFullYear(), m = now.getUTCMonth() + 1, d = now.getUTCDate()
const todayTag = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

// ---- 读数据（本地快照权威）----
const activities = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/activities.json'), 'utf8')).data || []
const actives = activities.filter(a => (a.status || 'active') === 'active')
const platCnt = new Set(activities.map(a => a.platform)).size
const valuation = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/valuation.json'), 'utf8'))
const valValid = valuation && valuation.date === todayTag && typeof valuation.totalYuan === 'number'
const YUAN = valValid ? String(valuation.totalYuan) : '0'

// ---- 选条：完全复用 gen-xhs-card.mjs 的定稿逻辑（内容决定格数，不为六格凑六个）----
const isNewToday = a => String(a.created_at || '').slice(0, 10) === todayTag
  || String(a.last_updated || '').slice(0, 10) === todayTag
const pickedPlat = new Set()
const picks = [...actives]
  .filter(a => isNewToday(a))
  .sort((a, b) => new Date(b.last_updated || 0) - new Date(a.last_updated || 0))
  .filter(a => {
    const k = String(a.platform || '')
    if (pickedPlat.has(k)) return false
    pickedPlat.add(k); return true
  })
  .slice(0, 6)
if (picks.length < 3) {
  for (const a of [...actives].filter(a => !isNewToday(a))
    .sort((a, b) => new Date(b.last_updated || 0) - new Date(a.last_updated || 0))) {
    if (picks.length >= 3) break
    const k = String(a.platform || '')
    if (pickedPlat.has(k)) continue
    pickedPlat.add(k); picks.push(a)
  }
}
const sectionTitle = picks.length > 0 && picks.every(isNewToday) ? '今天新上' : '今天仍在进行'

// ---- 额度：出图级缩短表（仅影响图上文案，不动数据）----
const CREDIT_T2I = [
  ['语音/视频/待机/WebSearch 均 ¥0', '音视频0元'],
  ['最高9000积分（到账后1年有效）', '最高9000积分'],
  ['免注册免Key（次数以官方为准）', '免注册免Key'],
  ['100万Token（每天 · 到账后30天有效）', '100万Token/天'],
  ['每日120积分（至12月15日）', '每日120积分'],
  ['最高 15 万元 API 额度（约 70 亿 Tokens）', '最高15万元API额度'],
  ['每日1亿Tokens（充值满100元升10亿）', '每日1亿Token'],
  ['双方各 500 积分，最高 3500 积分', '双方各500积分'],
  ['每日限额内 0 积分使用（至12月17日）', '每日限额内0积分'],
  ['限免期内输入/输出/缓存命中均 0 元', '输入输出均0元'],
  ['每天300万未缓存输入+100万输出 Token', '日300万输入+100万输出'],
  ['文本/生图/生视频 Flash 型号 API ¥0（不限量）', '全模态Flash模型¥0'],
]
function creditText(a) {
  const raw = String(a.credit_value || '免费').replace(/\s+/g, ' ').trim()
  const hit = CREDIT_T2I.find(([k]) => raw === k || raw.includes(k))
  let s = hit ? hit[1] : raw
  // 去括号说明、压掉促销词，避免生图长句出错
  s = s.replace(/（[^）]*）|\([^)]*\)/g, '').replace(/\s+/g, '').trim()
  return s.slice(0, 14) || '免费'
}

// ---- 平台显示名：图上的大字名称（与对照表同源，优先官方产品名）----
const DISPLAY_NAME = [
  [/^商汤小浣熊$/, '商汤小浣熊'],
  [/^模思\s*MOSS$/i, 'MOSS-Live-1.1'],
  [/^SoMark$/i, 'SoMark OXR'],
]
function displayName(p) {
  const s = String(p || '').trim()
  return DISPLAY_NAME.find(([re]) => re.test(s))?.[1] || s
}

// ---- ★ 官方 logo 描述表（用户定稿：必须明确写官方 logo，严禁臆造抽象符号）----
// 每条 = 该平台官方 logo 的真实图形元素与配色，逐字写进提示词让模型还原。
// 未收录的平台一律写「<平台名> 官方 logo 图标（真实品牌标志原样）」，绝不编造形状。
const LOGO_DESC = [
  [/^商汤小浣熊$/, '商汤小浣熊官方 logo：白底上的深藏青色(#192842)几何化浣熊头像，尖耳朵、深色眼罩、白色口鼻部，扁平矢量图形'],
  [/^模思\s*MOSS$/i, '模思 MOSS 官方 logo：白底上的黑色双弧线交叠波纹（形似无限符号∩∩ / 字母 M），细线条扁平矢量图形'],
  [/^SoMark$/i, 'SoMark 官方 logo：深灰黑色(#4A4A4A)方形底上的白色「SoMark」粗体字样、右上角带小号™'],
  [/^Fortytwo$/i, 'Fortytwo 官方 logo：纯黑色方底，左侧 4 个白色实心圆点排成 2×2 方阵、右侧 2 条白色竖长方条（整体抽象化数字「42」），极简扁平矢量图形'],
  [/^Agnes AI$/i, 'Agnes AI 官方 logo：纯黑色圆形底，正中一个白色斜体艺术化大写字母「A」（笔画延展成羽毛笔/飘带造型），右上角一个白色小圆点（形似小写字母 i 的点），扁平矢量图形'],
  [/^TRAE$/i, 'TRAE 官方 logo：黑色圆角方底上的亮绿色(#32F08C)终端窗口图形，窗口内有两个并排的绿色菱形小点（形似机器人眼睛），扁平矢量图形'],
  [/云知声|Unisound/i, '云知声官方 logo：白底上的青绿色与深蓝色双色弧形波浪环（上下两道弯月形弧线交叠成圆环），扁平矢量图形'],
  [/智谱 ZCode|ZCode/i, '智谱 ZCode 官方 logo：深黑色(#1A1A1A)圆角方底上的白色斜体大写字母「Z」，扁平极简矢量图形'],
  [/智谱|GLM|Zhipu/i, '智谱 GLM 官方 logo：品牌主色方形底上的白色「Z」/「GLM」字样标志'],
  [/DeepSeek|深度求索/i, 'DeepSeek 官方 logo：蓝色鲸鱼图形标志'],
  [/Kimi|月之暗面|Moonshot/i, 'Kimi 官方 logo：深色底上的白色「K」/月牙图形标志'],
  [/通义|阿里|Qwen|百炼/i, '通义千问 Qwen 官方 logo：紫色渐变抽象图形标志'],
  [/豆包|字节|火山|方舟/i, '豆包官方 logo：彩色渐变圆形抽象图形标志'],
  [/MiniMax|海螺/i, 'MiniMax 官方 logo：紫色品牌字形标志'],
  [/腾讯|混元|Tencent/i, '腾讯混元官方 logo：品牌色图形标志'],
  [/百度|文心|千帆/i, '文心一言官方 logo：品牌色图形标志'],
  [/讯飞|星火/i, '讯飞星火官方 logo：品牌色图形标志'],
  [/硅基流动|SiliconFlow/i, '硅基流动 SiliconFlow 官方 logo：品牌色抽象图形标志'],
  [/UCloud|优刻得|星图/i, 'UCloud 星图官方 logo：蓝色到青蓝渐变圆角方形底，正中一个白色大写字母「U」，左上角带若干白色像素方块点阵装饰，扁平图形'],
  [/OpenRouter/i, 'OpenRouter 官方 logo：品牌色立方体图形标志'],
]
function logoDesc(p) {
  const s = String(p || '').trim()
  return LOGO_DESC.find(([re]) => re.test(s))?.[1]
    || `${s} 官方 logo 图标（真实品牌标志原样，不得替换成抽象符号或通用装饰图形）`
}

// ---- 渲染 CARDS_BLOCK ----
const CN = ['零', '一', '二', '三', '四', '五', '六', '七']
const nCn = CN[picks.length] || String(picks.length)
const CARDS_BLOCK = picks.map((a, i) => {
  const name = displayName(a.platform)
  return `  卡片${CN[i + 1]}：最左侧是【${logoDesc(a.platform)}】；中间白色大字「${name}」；右侧金色大字「${creditText(a)}」`
}).join('\n')

// ---- 填模板 ----
let tpl = fs.readFileSync(path.join(ROOT, 'scripts/xhs-card-t2i-template.txt'), 'utf8')
const prompt = tpl
  .replace(/\{\{YUAN\}\}/g, YUAN)
  .replace(/\{\{STAT_ACTIVE\}\}/g, String(actives.length))
  .replace(/\{\{STAT_PLAT\}\}/g, String(platCnt))
  .replace(/\{\{STAT_TOTAL\}\}/g, String(activities.length))
  .replace(/\{\{SECTION\}\}/g, sectionTitle)
  .replace(/\{\{N_CN\}\}/g, nCn)
  .replace(/\{\{CARDS_BLOCK\}\}/g, CARDS_BLOCK)

const outDir = path.join(ROOT, '小红书分享')
fs.mkdirSync(outDir, { recursive: true })
const promptPath = path.join(outDir, `${todayTag}-生图提示词.txt`)
fs.writeFileSync(promptPath, prompt, 'utf8')

// ---- 对照表已取消（2026-12-12 用户定稿）：图上已标各家平台名，不再产出对照表.txt ----

console.log(`[t2i] ${todayTag} | ${picks.length} 格 |「${sectionTitle}」| ¥${YUAN} | ${actives.length}进行中/${platCnt}平台/${activities.length}收录`)
console.log('[t2i] 提示词 ->', promptPath)

if (PROMPT_ONLY) { console.log('[t2i] --prompt-only：未调用生图'); process.exit(0) }

// ---- 调熙娱 image2.6 生图（固定档位，除非用户明确指令不得改）----
const imgOut = path.join(ROOT, 'xiyu-output', 'tables', `${todayTag}-card-t2i`)
fs.mkdirSync(imgOut, { recursive: true })
const py = 'python'  // 与已验证的生图命令一致（熙娱 CLI 用系统 PATH 里的 python）
console.log('[t2i] 调用熙娱 image2.6 (gpt2l_4k / 4K / low / 3:4, 200积分) …')
try {
  execFileSync(py, [XIYU, 'image', '--model-key', 'gpt2l_4k', '--level', '4K',
    '--quality', 'low', '--ratio', '3:4', '--out', imgOut, '--prompt', prompt],
    { stdio: 'inherit', timeout: 420000 })
} catch (e) {
  console.error('[t2i] 生图失败：' + e.message); process.exit(1)
}
// 找产物并归档为当天发布图
const files = fs.readdirSync(imgOut).filter(f => /^img_.*\.png$/i.test(f))
  .map(f => ({ f, t: fs.statSync(path.join(imgOut, f)).mtimeMs }))
  .sort((a, b) => b.t - a.t)
if (!files.length) { console.error('[t2i] 未找到生图产物'); process.exit(1) }
const dest = path.join(outDir, `${todayTag}.png`)
fs.copyFileSync(path.join(imgOut, files[0].f), dest)
console.log('[t2i] 归档发布图 ->', dest)
console.log('[t2i] 请务必 ViewImage 逐字复读：中文零错、官方logo正确、色系深蓝紫、格数与文案一致')
