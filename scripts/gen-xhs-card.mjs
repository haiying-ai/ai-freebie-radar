// 小红书每日分享图：1080×1440（3:4），无二维码、无链接、无站外指引
// 用法: node scripts/gen-xhs-card.mjs [YYYY-MM-DD] [--real] [--no-logo] [--online]
//   2026-12-03 用户定稿版：本地权威快照 + 平台 logo + 当日可领折合人民币 + 聚焦当日新增
//     小红书分享/<日期>.png         ← 发布用（带 logo，标题仍做「该平台」清洗）
//     小红书分享/<日期>-对照表.txt   ← 一行编号对照，发布后自己发评论区
//     小红书分享/<日期>-全量清单.txt ← 全部进行中活动，可发评论区/关联群（站内）
//   --real 额外输出明文版（仅供自己核对，不发布）；--no-logo 关闭 logo；--online 才走线上接口
import { createCanvas, loadImage } from 'canvas'
import fs from 'node:fs'
import path from 'node:path'
import https from 'node:https'

const SHARECODE = 'RIOZLFZCRN'
const API = `https://ai-credit-hub-44763.app.workbuddy.host/api/activities?sharecode=${SHARECODE}`

function getJSON(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'xhs-card-gen' } }, res => {
      // 必须按流解码：直接 buf += chunk 会逐块 toString，跨块被切断的多字节汉字会变成 �
      res.setEncoding('utf8')
      let buf = ''
      res.on('data', d => (buf += d))
      res.on('end', () => {
        try { resolve(JSON.parse(buf)) } catch (e) { reject(e) }
      })
    }).on('error', reject)
  })
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function clip(s, n) {
  s = String(s || '')
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}

// 默认只出代称（描述）版；加 --real 才额外输出明文版（仅供自己核对，不发布）
let SHOW_REAL = false
const GEN_REAL = process.argv.includes('--real')
// 2026-12-03 用户定稿：默认带平台 logo（参考同平台工具盘点类笔记实测未判违规）；--no-logo 可关闭
let LOGO_MODE = !process.argv.includes('--no-logo')
let LOGO_MAP = new Map()

// 平台定位：不点名品牌，但用「这家是干什么的」说明白，不需要任何黑话背景就能读懂
// 顺序敏感，先匹配更具体的（如魔搭属于阿里生态，但要显示为社区）
const POS = [
  [/魔搭|ModelScope/, '开源模型社区'],
  [/Hugging\s*Face/i, '海外开源模型社区'],
  [/GitCode|启智|OpenI|Gitee/, '国产开源社区'],
  [/Kaggle/, '数据竞赛社区'],
  [/华为|CodeArts|码道/, '国产算力 · 编程工具'],
  [/360|纳米/, 'AI 办公助手'],
  [/小米|MiMo/, '手机端 AI 助手'],
  [/Qwen\s*Code/i, '开源终端编程 Agent'],
  [/OpenCode/i, '模型池编程客户端'],
  [/阿里|百炼|DashScope|通义|千问|Qwen|Qoder|云工开物|万相/, '头部云厂商 · 多模型 API'],
  [/腾讯|混元|TokenHub|ADP|Cloud\s*Studio|EdgeOne|元器|WorkBuddy|CodeBuddy|BuddyOne/, '云厂商 · 模型与算力'],
  [/字节|豆包|即梦|Dreamina|火山|方舟|Seedance|Trae/, '云厂商 · 视频生成'],
  [/智谱|GLM|AutoClaw|ZCode|BigModel/, '国产大模型 · 编程强'],
  [/月之暗面|Kimi|Moonshot/, '长文本见长的大模型'],
  [/MiniMax|海螺|Hailuo/, '语音起家 · 多模态'],
  [/商汤|SenseNova|小浣熊/, '视觉大模型'],
  [/Loomy/i, '桌面AI办公搭子'],
  [/讯飞|星火|AStudio/, '语音转写 AI'],
  [/百度|千帆|文心|ERNIE|飞桨/, '大模型官方 · 对话'],
  [/美团|LongCat/, '大模型官方 · 对话'],
  [/京东/, '大模型官方 · 电商场景'],
  [/快手|可灵|Kling/, 'AI 创作 · 视频生成'],
  [/七牛/, '云存储服务商'],
  [/移动云|MoMA|联通|电信|天翼/, '运营商云'],
  [/超算|SCNet/, '国家队超算平台'],
  [/硅基流动|SiliconFlow/, '模型聚合API站'],
  [/DeepSeek|深度求索/, '开源大模型 · 对话'],
  [/英伟达|NVIDIA|NIM/, '显卡厂商的模型服务'],
  [/Oracle/, '海外云厂商'],
  [/云知声/, '语音云服务'],
  [/阶跃|StepFun|StepAudio/, '多模态大模型'],
  [/蚂蚁|百灵|Ling-|支付宝|PAYTHON/, '大模型官方 · 对话'],
  [/微信|小程序/, '小程序生态 AI'],
  [/熙娱|xiyu/i, '第三方积分平台'],
  [/MonkeyCode/i, '开源云端开发平台'],
  [/CodeGeeX/i, '开源补全插件'],
  [/Cursor|Windsurf/, '海外AI编程IDE'],
  [/AutoDL|恒源云|智星云|趋动云|算力互联|蓝耘|揽睿/, 'GPU租用平台'],
  [/Coze|扣子/, '智能体搭建平台'],
]

// 兜底：没收录的平台按属性给一句人话
const TYPE_POS = {
  'AI编程客户端': 'AI编程工具',
  'AI助手·办公': 'AI办公助手',
  '大模型官方': '大模型厂商',
  '云厂商': '云厂商',
  '开发者社区': '开发者社区',
  'Agent平台': '智能体平台',
  '算力平台': '算力平台',
  'AI创作平台': 'AI创作平台',
  '第三方集成': '第三方集成平台',
}
function posOf(s) {
  const t = String(s || '')
  for (const [re, name] of POS) if (re.test(t)) return name
  return null
}
function maskPlatform(a) {
  if (SHOW_REAL) return { text: a.platform, real: a.platform }
  const text = posOf(a.platform) || posOf(a.title) || TYPE_POS[a.platform_type || ''] || 'AI平台'
  return { text, real: a.platform }
}

// 标题里的公司/平台品牌词替换为「该平台」；GLM、DeepSeek、混元、文心等公开模型名保留
const TITLE_BRANDS = ['WorkBuddy', 'CodeBuddy', 'BuddyOne', 'AutoClaw', 'ZCode', 'Trae', 'Qoder',
  'SenseNova', 'LongCat', 'DashScope', 'ModelScope', 'TokenHub', 'Seedance', 'Dreamina', 'Hailuo',
  '阿里云', '腾讯云', '火山方舟', '火山引擎', '火山', '方舟', '豆包', '即梦', '百炼', '魔搭', '通义',
  '千问', 'Qwen', '智谱', 'BigModel', '商汤', '小浣熊', '讯飞', '星火', 'AStudio', '纳米',
  '月之暗面', 'Kimi', 'MiniMax', '海螺', '可灵', 'Kling', '快手', '美团', '京东', '七牛',
  '移动云', '联通', '电信', '天翼', '硅基流动', 'SiliconFlow', '阶跃', 'StepFun', '蚂蚁', '百灵',
  '360', '小米', 'MiMo', '华为', 'CodeArts', '码道', '百度', '千帆', '文心', 'ERNIE', '飞桨',
  '字节', '腾讯', '阿里', 'Coze', '扣子', '元器', '超算', 'SCNet', 'Oracle', 'Kaggle',
  '英伟达', 'NVIDIA', 'Cursor', 'Windsurf', '熙娱', 'GitCode', '启智', 'Hugging Face']
function maskTitle(t) {
  if (SHOW_REAL) return t
  let s = String(t || '')
  for (const b of TITLE_BRANDS) s = s.split(b).join('该平台')
  // 「该平台/该平台」「该平台该平台」等重复去掉
  let prev = null
  while (prev !== s) {
    prev = s
    s = s.replace(/该平台\s*[/／·、]?\s*该平台/g, '该平台')
  }
  return s.replace(/\s{2,}/g, ' ')
    .replace(/^[\s·、/／-]+/, '')
    .replace(/（\s*）|\(\s*\)/g, '')
    .trim()
}

// 2026-11-17 图片被判「推广其它平台」后加的营销词清洗层：
// 把活动标题/额度里的推广式措辞（钜惠、福利、注册送、免费试用、付费套餐价等）改成中性表述
function sanitize(s) {
  let t = String(s || '')
  t = t
    .replace(/双11年终钜惠/g, '年末活动')
    .replace(/双11每周福利/g, '每周一期')
    .replace(/双11/g, '')
    .replace(/钜惠/g, '活动')
    .replace(/福利/g, '活动')
    .replace(/成长福利/g, '成长计划')
    .replace(/登录领/g, '含')
    .replace(/签到领/g, '签到含')
    .replace(/注册\s*(\d+)\s*永久积分/g, '$1 积分（永久）')
    .replace(/新手任务/g, '任务奖励')
    .replace(/免费试用/g, '体验')
    // 2026-11-19 图片违规复盘后新增：把新条目里带进来的促销/领取/折扣/截止日字样中性化
    .replace(/免费体验额度/g, '体验额度')
    .replace(/免费额度/g, '体验额度')
    .replace(/免费层/g, '基础层')
    .replace(/登录可领/g, '登录后可用')
    .replace(/可领/g, '可用')
    .replace(/\d+折起/g, '')
    .replace(/实测cost=0、?/gi, '')
    .replace(/池至\d{1,2}[-月]\d{1,2}日?/g, '')
    .replace(/\s*\+\s*(?=[）)]|$)/g, '')
    .replace(/限时免费/g, '限定期内可用')
    .replace(/白送|白嫖/g, '')
    .replace(/（\s*99元套餐\s*）|\(\s*99元套餐\s*\)/g, '')
    .replace(/（\s*\d+元套餐\s*）|\(\s*\d+元套餐\s*\)/g, '')
    .replace(/新用户/g, '初次使用')
    .replace(/新客/g, '初次使用')
    // 2026-11-19 第二轮（平台审核视角整体复查后）
    .replace(/信息汇总/g, '信息更新')
    .replace(/汇总|盘点/g, '整理')
    .replace(/限时免费/g, '限定期内可用')
    .replace(/限免/g, '限定期内')
    .replace(/全免/g, '可用')
    .replace(/免费体验包/g, '体验包')
    .replace(/免费模型/g, '可用模型')
    .replace(/免费/g, '')
    .replace(/领取后/g, '开通后')
    .replace(/可领取|领取/g, '开通')
    .replace(/新人/g, '初次使用')
    .replace(/（API与对话页可用）|\(API与对话页可用\)/g, '（含API）')
    .replace(/\s*\+\s*限定期内可用/g, '')
    .replace(/GPU包月/g, 'GPU资源包')
    .replace(/等(?:免费|可用)模型档?/g, '等')
    // 2026-11-20 复读残留补清洗：兑换码「领」动词 + （M-D清零）截止日期角标
    .replace(/兑换码\s*领/g, '兑换码含')
    .replace(/[（(]?\s*\d{1,2}-\d{1,2}\s*清零\s*[)）]?/g, '')
    // 2026-11-20 图片违规复盘补清洗：英文免费词「Free 档」漏网 + 限期/促销组合中性化（为次日新图准备，不重发今日图）
    .replace(/Free\s*档/g, '基础档')
    .replace(/Free/g, '基础')
    .replace(/\s*限期包/g, '包')
    .replace(/注册后/g, '开通后')
    // 2026-11-22 复读残留补清洗：带时分的截止日（M-D HH:MM 统一清零）、价格词、限免重复
    .replace(/[，,、]?\s*\d{1,2}-\d{1,2}\s+\d{1,2}:\d{2}\s*(?:统一)?清零/g, '')
    .replace(/\s*[¥￥]\s*0/g, '')
    .replace(/0元(?=长期|不限量|免费)/g, '')
    .replace(/限定期内期内/g, '限定期内')
    // 2026-11-24 复读残留补清洗：领取动词「申领」、促销词「代金券」中性化
    .replace(/申领/g, '可用')
    .replace(/代金券/g, '券')
    // 2026-11-26 复读残留补清洗：新入库 Miora 标题的「注册送」领取动词中性化
    .replace(/注册送/g, '含')
    // 2026-11-29 复读残留补清洗：名单日期（M-D）与「申请后」动作表述中性化
    .replace(/\d{1,2}-\d{1,2}\s*官方名单/g, '官方名单')
    .replace(/申请后/g, '开通后')
    // 2026-12-03 补清洗：单字「领」（如「领 7 天体验卡」）同样属于领取动词
    .replace(/领/g, '含')
  return t.replace(/\s{2,}/g, ' ').replace(/^[\s·、/／-]+/, '').replace(/（\s*）|\(\s*\)/g, '').trim()
}

// 数据源（2026-12-03 起）：本地快照 data/activities.json 是权威源，默认直接读。
// 这样 logo 与当日折合人民币都能正常联网刷新，不再需要预加载屏蔽脚本；--online 才尝试线上接口。
const localPath = new URL('../data/activities.json', import.meta.url)
let data
if (process.argv.includes('--online')) {
  try {
    data = await getJSON(API)
    if (!data || !Array.isArray(data.data)) throw new Error('响应结构异常')
  } catch (e) {
    console.error(`[xhs] 线上接口失败（${e.message}），回退本地快照 data/activities.json`)
    data = JSON.parse(fs.readFileSync(localPath, 'utf8'))
  }
} else {
  data = JSON.parse(fs.readFileSync(localPath, 'utf8'))
}
const activities = data.data || []
const liveStatus = a => a.status || 'active'
const actives = activities.filter(a => liveStatus(a) === 'active')
const platCnt = new Set(activities.map(a => a.platform)).size

// 日期（上海时区）；参数里的 --real 等 flag 不参与日期解析
const argDate = process.argv.slice(2).find(a => /^\d{4}-\d{2}-\d{2}$/.test(a))
const now = argDate ? new Date(argDate + 'T09:30:00+08:00') : new Date(Date.now() + 8 * 3600e3)
const y = now.getUTCFullYear()
const m = now.getUTCMonth() + 1
const d = now.getUTCDate()
const week = ['日', '一', '二', '三', '四', '五', '六'][now.getUTCDay()]
const dateStr = `${String(y).slice(2)}.${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')}`
const dateCn = `${m}月${d}日`

// ---- 当日可领折合人民币：优先在线刷新 aihot.news，失败回退本地缓存 data/aihot.json ----
// 口径来自 aihot.news/free-tokens：按官方价折成人民币（1 美元≈6.66 元），暂不折价项不计。
const aihotPath = new URL('../data/aihot.json', import.meta.url)
let dailyValue = null
try { dailyValue = JSON.parse(fs.readFileSync(aihotPath, 'utf8')) } catch {}
try {
  const html = await new Promise(resolve => {
    const req = https.get('https://aihot.news/free-tokens',
      { headers: { 'User-Agent': 'xhs-card-gen' }, timeout: 6000 }, res => {
        res.setEncoding('utf8')
        let b = ''
        res.on('data', c => (b += c))
        res.on('end', () => resolve(b))
      })
    req.on('timeout', () => { req.destroy(); resolve('') })
    req.on('error', () => resolve(''))
  })
  const mm = html.match(/共\s*(\d+)\s*项[^（(]*[（(]可折算\s*[¥￥](\d+)/)
  if (mm) {
    const tag = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    dailyValue = { ...(dailyValue || {}), date: tag, totalYuan: +mm[2], itemCount: +mm[1],
      sourceUrl: 'https://aihot.news/free-tokens', mdUrl: 'https://aihot.news/free-tokens.md' }
    fs.writeFileSync(aihotPath, JSON.stringify(dailyValue, null, 1), 'utf8')
    console.log(`[xhs] aihot 当日折合 ¥${dailyValue.totalYuan}（${dailyValue.itemCount} 项）`)
  }
} catch (e) { console.error('[xhs] aihot 刷新失败，用本地缓存：' + e.message) }

// ---- 选条：聚焦当日新增 / 当日更新（2026-12-03 用户要求）----
// 同平台只保留一条；当日新增优先，其余按最近更新补足到 6 条。
const todayTag = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const isNewToday = a => String(a.created_at || '').slice(0, 10) === todayTag
  || String(a.last_updated || '').slice(0, 10) === todayTag
const pickedPlat = new Set()
const picks = [...actives]
  .sort((a, b) => {
    const na = isNewToday(a) ? 1 : 0, nb = isNewToday(b) ? 1 : 0
    if (na !== nb) return nb - na
    return new Date(b.last_updated || 0) - new Date(a.last_updated || 0)
  })
  .filter(a => {
    const k = String(a.platform || '')
    if (pickedPlat.has(k)) return false
    pickedPlat.add(k)
    return true
  })
  .slice(0, 6)
const sectionTitle = picks.length && isNewToday(picks[0]) ? '今天新上' : '今天仍在进行'

const outDir = '小红书分享'
fs.mkdirSync(outDir, { recursive: true })
const out = path.join(outDir, `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}.png`)

const W = 1080, H = 1440

// ---- logo 支持（--logo 模式，仅供核对，严禁发布）----
// 平台 → 官方域名（用于拉 favicon）；顺序敏感，先匹配更具体的
const LOGO_DOMAINS = [
  [/阿里.*Qwen|Qwen\s*Code/i, 'qwen.ai'],
  [/TokenHub/i, 'tencentcloud.com'],
  [/腾讯云|混元|EdgeOne|Cloud\s*Studio|ADP/i, 'cloud.tencent.com'],
  [/蚂蚁|百灵|Ling-/i, 'antgroup.com'],
  [/OpenCode/i, 'opencode.ai'],
  [/DeepSeek|深度求索/i, 'deepseek.com'],
  [/阿里云|百炼|DashScope|万相|通义|千问/i, 'aliyun.com'],
  [/魔搭|ModelScope/i, 'modelscope.cn'],
  [/智谱|GLM|AutoClaw|ZCode|BigModel/i, 'bigmodel.cn'],
  [/Kimi|月之暗面|Moonshot/i, 'moonshot.cn'],
  [/豆包|火山|方舟|即梦|Dreamina|Seedance|Trae/i, 'volcengine.com'],
  [/MiniMax|海螺|Hailuo/i, 'minimaxi.com'],
  [/硅基流动|SiliconFlow/i, 'siliconflow.cn'],
  [/可灵|Kling|快手/i, 'klingai.com'],
  [/Coze|扣子/i, 'coze.cn'],
  [/百度|千帆|文心|飞桨/i, 'qianfan.baidu.com'],
  [/华为|CodeArts|码道/i, 'huawei.com'],
  [/讯飞|星火|AStudio/i, 'xfyun.cn'],
  [/商汤|SenseNova|小浣熊/i, 'sensenova.cn'],
  [/英伟达|NVIDIA|NIM/i, 'nvidia.com'],
  [/Kaggle/i, 'kaggle.com'],
  [/Hugging\s*Face/i, 'huggingface.co'],
  [/GitCode|启智|OpenI|Gitee/i, 'gitcode.com'],
  [/美团|LongCat/i, 'meituan.com'],
  [/京东/i, 'jd.com'],
  [/360|纳米/i, '360.com'],
  [/小米|MiMo/i, 'xiaomi.com'],
  [/七牛/i, 'qiniu.com'],
  [/移动云/i, 'ecloud.10086.cn'],
  [/联通/i, 'unicom.cn'],
  [/电信|天翼/i, 'ctyun.cn'],
  [/Oracle/i, 'oracle.com'],
  [/百度/i, 'baidu.com'],
  [/美团/i, 'meituan.com'],
]
function logoDomain(a) {
  const t = String(a.platform || '') + ' ' + String(a.title || '')
  for (const [re, d] of LOGO_DOMAINS) if (re.test(t)) return d
  return null
}

// 品牌色徽章：favicon 拉不到时用它兜底，视觉上对标参考笔记里的彩色圆形平台标识
const BRAND = [
  [/阿里|Qwen|Qoder|百炼|通义|千问|DashScope/i, '#FF6A00'],
  [/腾讯|混元|TokenHub|EdgeOne|CloudBase|Cloud\s*Studio|微信|CodeBuddy|WorkBuddy/i, '#07C160'],
  [/字节|豆包|即梦|火山|方舟|Trae|Seedance/i, '#3B5BDB'],
  [/智谱|GLM|BigModel|AutoClaw|ZCode/i, '#4263EB'],
  [/移动|MobileClaw|10086|联通|电信|天翼/i, '#0091D4'],
  [/百度|文心|ERNIE|千帆|飞桨/i, '#2F41DE'],
  [/华为|CodeArts|码道/i, '#D21F3C'],
  [/讯飞|星火|AStudio/i, '#1C6BFF'],
  [/魔搭|ModelScope/i, '#7048E8'],
  [/小米|MiMo/i, '#FF6900'],
  [/Cloudflare/i, '#F38020'],
  [/哔哩哔哩|Bilibili/i, '#FB7299'],
  [/快手|可灵|Kling/i, '#FF4D4F'],
  [/硅基流动|SiliconFlow/i, '#5C7CFA'],
  [/DeepSeek/i, '#4DABF7'],
  [/Coze|扣子/i, '#228BE6'],
  [/Kimi|月之暗面|Moonshot/i, '#1B1B3A'],
  [/MiniMax|海螺/i, '#7048E8'],
  [/海绵|ACE|EKHOS|Music|OpenRouter/i, '#8B5CF6'],
]
function brandColor(s) {
  for (const [re, c] of BRAND) if (re.test(String(s || ''))) return c
  return '#5B6B9E'
}
function dlBuf(url, timeoutMs = 6000) {
  return new Promise(resolve => {
    const req = https.get(url, { headers: { 'User-Agent': 'xhs-card-gen' }, timeout: timeoutMs }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        dlBuf(new URL(res.headers.location, url).href, timeoutMs).then(resolve)
        res.resume()
        return
      }
      if (res.statusCode !== 200) { res.resume(); resolve(null); return }
      const chunks = []
      res.on('data', c => chunks.push(c))
      res.on('end', () => resolve(Buffer.concat(chunks)))
    })
    req.on('timeout', () => { req.destroy(); resolve(null) })
    req.on('error', () => resolve(null))
  })
}
const LOGO_CACHE_DIR = 'assets/logos'
async function loadLogos(picks) {
  fs.mkdirSync(LOGO_CACHE_DIR, { recursive: true })
  const domains = [...new Set(picks.map(logoDomain).filter(Boolean))]
  const map = new Map()
  await Promise.all(domains.map(async d => {
    const cache = path.join(LOGO_CACHE_DIR, `${d.replace(/[^a-z0-9.-]/gi, '_')}.png`)
    let buf = null
    try { if (fs.existsSync(cache)) buf = fs.readFileSync(cache) } catch {}
    if (!buf || buf.length < 150) {
      for (const url of [`https://favicon.im/${d}?larger=true`, `https://api.iowen.cn/favicon/${d}.png`]) {
        buf = await dlBuf(url)
        // favicon.im 会返回 SVG / ICO，node-canvas 无法解析，跳过走徽章兜底
        if (buf && (buf[0] === 0x3c || buf.slice(0, 4).toString('hex') === '00000100')) buf = null
        if (buf && buf.length > 150) { try { fs.writeFileSync(cache, buf) } catch {}; break }
        buf = null
      }
    }
    if (buf) {
      try { map.set(d, await loadImage(buf)) } catch { map.set(d, null) }
    } else {
      map.set(d, null) // null = 已尝试失败，走字母块兜底
    }
  }))
  return map
}
function render(showReal) {
SHOW_REAL = showReal
const canvas = createCanvas(W, H)
const ctx = canvas.getContext('2d')
const FF = '"Microsoft YaHei","PingFang SC",sans-serif'
const F = (size, weight = '400') => `${weight} ${size}px ${FF}`

// 背景（小红书版用更亮的深蓝渐变，突出「情报」感）
const bg = ctx.createLinearGradient(0, 0, W, H)
bg.addColorStop(0, '#101828')
bg.addColorStop(.5, '#16213b')
bg.addColorStop(1, '#0b1224')
ctx.fillStyle = bg
ctx.fillRect(0, 0, W, H)

// 光晕
const glow = ctx.createRadialGradient(W * .8, 130, 30, W * .8, 130, 560)
glow.addColorStop(0, 'rgba(255,94,140,.22)')
glow.addColorStop(1, 'rgba(255,94,140,0)')
ctx.fillStyle = glow
ctx.fillRect(0, 0, W, 760)

// 雷达波纹（左上角装饰）
ctx.strokeStyle = 'rgba(255,94,140,.22)'
ctx.lineWidth = 2
for (let i = 1; i <= 4; i++) {
  ctx.beginPath()
  ctx.arc(96, 132, 36 * i, 0, Math.PI * 2)
  ctx.stroke()
}
ctx.fillStyle = '#ff5e8c'
ctx.beginPath(); ctx.arc(96, 132, 12, 0, Math.PI * 2); ctx.fill()

// 标语（不写日期，避免长尾分发时显得过期）+ 标题
ctx.fillStyle = '#ff5e8c'
ctx.font = F(34, '800')
ctx.fillText('每天早上更新 · AI资源动态', 82, 208)
ctx.fillStyle = '#ffffff'
ctx.font = F(76, '800')
ctx.fillText('今天的AI资源', 82, 296)
ctx.fillStyle = '#8b98b8'
ctx.font = F(30)
ctx.fillText('每天人工核对 · 规则以官方页面为准', 82, 352)

// 顶部价值条（2026-12-03 用户定稿）：醒目展示当日可领折合人民币，右侧保留统计
ctx.fillStyle = 'rgba(255,94,140,.13)'
roundRect(ctx, 82, 396, 916, 112, 18); ctx.fill()
if (dailyValue && dailyValue.totalYuan) {
  ctx.fillStyle = '#ffd76a'
  ctx.font = F(58, '800')
  ctx.fillText(`¥${dailyValue.totalYuan}`, 118, 458)
  ctx.fillStyle = '#e6eaf2'
  ctx.font = F(21, '700')
  ctx.fillText('今天还能领 · 折合人民币', 118, 490)
  ctx.strokeStyle = 'rgba(255,255,255,.16)'
  ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(440, 420); ctx.lineTo(440, 484); ctx.stroke()
  const stats = [['进行中活动', actives.length], ['收录总数', activities.length]]
  stats.forEach(([label, val], i) => {
    const x = 480 + i * 260
    ctx.fillStyle = '#ffffff'; ctx.font = F(42, '800'); ctx.fillText(String(val), x, 458)
    ctx.fillStyle = '#8b98b8'; ctx.font = F(22); ctx.fillText(label, x, 490)
  })
} else {
  const stats = [['进行中活动', actives.length], ['覆盖平台', platCnt], ['收录总数', activities.length]]
  stats.forEach(([label, val], i) => {
    const x = 82 + 36 + i * 300
    ctx.fillStyle = '#ffffff'; ctx.font = F(44, '800'); ctx.fillText(String(val), x, 458)
    ctx.fillStyle = '#8b98b8'; ctx.font = F(23); ctx.fillText(label, x, 490)
  })
}

// 今日新增 6 条
ctx.fillStyle = '#ff5e8c'
roundRect(ctx, 82, 552, 10, 36, 5); ctx.fill()
ctx.fillStyle = '#ffffff'
ctx.font = F(32, '700')
ctx.fillText(sectionTitle, 106, 580)
// 按像素宽度截断（中英混排比按字数更准）
function clipW(ctx, s, maxW) {
  s = String(s || '')
  if (ctx.measureText(s).width <= maxW) return s
  let out = s
  while (out.length > 1 && ctx.measureText(out + '…').width > maxW) out = out.slice(0, -1)
  return out + '…'
}

// 当天到期角标：expires_at 为上海时区今天 → 该行右上角压红色角标
function shanghaiParts(d) {
  const f = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
  const p = {}
  for (const { type, value } of f.formatToParts(d)) p[type] = value
  return p
}
function deadlineBadge(a) {
  if (!a.expires_at) return null
  const d = new Date(a.expires_at)
  if (isNaN(d)) return null
  const p = shanghaiParts(d)
  const now = shanghaiParts(new Date())
  const today = `${now.year}-${now.month}-${now.day}`
  if (`${p.year}-${p.month}-${p.day}` !== today) return null
  return `今日 ${p.hour}:${p.minute} 截止`
}

picks.forEach((a, i) => {
  const yy = 612 + i * 104
  ctx.fillStyle = 'rgba(255,255,255,.05)'
  roundRect(ctx, 82, yy, 916, 86, 14); ctx.fill()
  // 序号角标
  ctx.fillStyle = 'rgba(255,94,140,.9)'
  roundRect(ctx, 102, yy + 24, 38, 38, 10); ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.font = F(24, '800')
  ctx.fillText(String(i + 1), 112, yy + 51)
  // 平台定位：--logo 模式画 logo 图标（白色底托，favicon 拉不到画首字母块）；否则画品类化定位词
  const pl = maskPlatform(a)
  if (LOGO_MODE) {
    const d = logoDomain(a)
    const img = d ? LOGO_MAP.get(d) : undefined
    const lx = 150, ly = yy + 21, LS = 44
    ctx.fillStyle = 'rgba(255,255,255,.92)'
    roundRect(ctx, lx, ly, LS, LS, 10); ctx.fill()
    if (img) {
      ctx.save()
      roundRect(ctx, lx, ly, LS, LS, 10); ctx.clip()
      ctx.drawImage(img, lx, ly, LS, LS)
      ctx.restore()
    } else {
      // 彩色品牌徽章兜底：品牌色圆角块 + 白色首字，视觉上与参考笔记的彩色 logo 一致
      const raw = String(a.platform || '?').trim()
      const ch = raw.charAt(0).toUpperCase()
      ctx.fillStyle = brandColor(a.platform + ' ' + a.title)
      roundRect(ctx, lx, ly, LS, LS, 10); ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.font = F(22, '800')
      ctx.textAlign = 'center'
      ctx.fillText(ch, lx + LS / 2, ly + LS / 2 + 8)
      ctx.textAlign = 'left'
    }
  } else {
    ctx.fillStyle = '#a5b4fc'
    ctx.font = F(24, '700')
    ctx.fillText(clipW(ctx, pl.text, 460), 158, yy + 35)
  }
  ctx.fillStyle = '#e6eaf2'
  ctx.font = F(26)
  if (LOGO_MODE) ctx.fillText(clipW(ctx, sanitize(maskTitle(a.title)), 430), 206, yy + 51)
  else ctx.fillText(clipW(ctx, sanitize(maskTitle(a.title)), 470), 158, yy + 70)
  // 额度（右侧按像素宽度自动折行，最多 3 行，尽量完整显示）
  const credit = sanitize(String(a.credit_value || '免费').replace(/\s+/g, ' ').trim())
  const CW = 330
  ctx.textAlign = 'right'
  ctx.font = F(22, '700')
  if (ctx.measureText(credit).width <= CW) {
    ctx.fillText(credit, 976, yy + 53)
  } else {
    const lines = []
    let rest = credit
    while (rest && lines.length < 3) {
      if (ctx.measureText(rest).width <= CW) { lines.push(rest); rest = ''; break }
      let cut = rest.length
      let w = 0
      const isAl = c => /[A-Za-z0-9]/.test(c)
      for (let j = 0; j < rest.length; j++) {
        w += ctx.measureText(rest[j]).width
        if (w > CW) { cut = j; break }
      }
      // 断点落在英文单词/数字中间时，回退到词首
      if (cut > 0 && cut < rest.length && isAl(rest[cut]) && isAl(rest[cut - 1])) {
        let k = cut - 1
        while (k > 0 && isAl(rest[k - 1])) k--
        if (k > 0) cut = k
      }
      // 在断点附近优先找标点回退
      let p = -1
      for (let j = cut; j > Math.max(0, cut - 8); j--) {
        if ('·，；：（( +/'.includes(rest[j])) { p = j + 1; break }
      }
      if (p > 0) cut = p
      lines.push(rest.slice(0, cut).trim())
      rest = rest.slice(cut).trim()
    }
    if (rest && lines.length === 3) lines[2] = clipW(ctx, (lines[2] + ' ' + rest).trim(), CW)
    ctx.font = F(20, '700')
    if (lines.length === 2) {
      ctx.fillText(clipW(ctx, lines[0], CW), 976, yy + 40)
      ctx.fillText(clipW(ctx, lines[1], CW), 976, yy + 67)
    } else {
      ctx.font = F(19, '700')
      ctx.fillText(clipW(ctx, lines[0], CW), 976, yy + 32)
      ctx.fillText(clipW(ctx, lines[1], CW), 976, yy + 55)
      ctx.fillText(clipW(ctx, lines[2], CW), 976, yy + 78)
    }
  }
  ctx.textAlign = 'left'
  // 2026-11-17：红色「今日 HH:MM 截止」角标被平台审核判违规，永久禁用。
  // 紧迫感类视觉元素（倒计时/截止角标）一律不上图，到期信息只写正文陈述句。
})

// 底部卡片：关注引导 + 互动钩子（无链接、无二维码）
const fy = 1276
ctx.fillStyle = 'rgba(255,94,140,.10)'
roundRect(ctx, 82, fy, 916, 112, 18); ctx.fill()
ctx.strokeStyle = 'rgba(255,94,140,.35)'
ctx.lineWidth = 2
roundRect(ctx, 82, fy, 916, 112, 18); ctx.stroke()
ctx.fillStyle = '#ffffff'
ctx.font = F(27, '700')
ctx.fillText('🔔 每天早上更新，关注我不迷路', 122, fy + 44)
ctx.fillStyle = '#ffb3c8'
ctx.font = F(24)
// 2026-12-03 用户定稿：只写「评论区」，不写「置顶评论」
ctx.fillText(showReal ? '💬 更多内容见评论区' : '💬 编号对应哪家？见评论区', 122, fy + 84)

// 免责（无链接、无「各平台」等聚合表述）+ 中文署名水印（不用英文站名）
ctx.fillStyle = '#5b6780'
ctx.font = F(20)
ctx.fillText('信息仅供参考 · 规则以官方页面为准', 82, 1424)
ctx.textAlign = 'right'
ctx.fillStyle = '#5b6780'
ctx.font = F(18)
ctx.fillText('每日整理', 998, 1424)
ctx.textAlign = 'left'

return { buf: canvas.toBuffer('image/png'), picks }
}

const dateTag = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const outReal = path.join(outDir, `${dateTag}-明文.png`)

// 平台 logo：默认开启；favicon 拉不到时自动画首字母块兜底
if (LOGO_MODE) {
  try { LOGO_MAP = await loadLogos(picks) }
  catch (e) { console.error('[xhs] logo 加载失败，走字母兜底：' + e.message) }
}

// ① 明文版（真实平台名）：默认不生成，仅 --real 时输出，供自己核对，不用于发布
if (GEN_REAL) {
  const r = render(true)
  fs.writeFileSync(outReal, r.buf)
  console.log('OK(明文版·仅供参考) ->', outReal, `(${r.picks.length} 条精选 / ${actives.length} 进行中 / ${platCnt} 平台)`)
}

// ② 描述版（无品牌词，唯一发布口径）
const m2 = render(false)
fs.writeFileSync(out, m2.buf)
console.log('OK(描述版) ->', out, `(${m2.picks.length} 条精选 / ${actives.length} 进行中 / ${platCnt} 平台)`)

// 对照表：发布后由用户自己发一条评论贴出，不随图发布
// 格式刻意压成一行「1智谱，2阶跃星辰，…」，方便直接复制粘贴到评论区
SHOW_REAL = false
{
  // 压掉空格但保留全名，避免「讯飞 Loomy」与「讯飞星火」都缩成「讯飞」
  const short = (p) => String(p || '').trim().replace(/\s+/g, '')
  const line = m2.picks.map((a, i) => `${i + 1}${/^\d/.test(short(a.platform)) ? ' ' : ''}${short(a.platform)}`).join('，')
  const side = path.join(outDir, `${dateTag}-对照表.txt`)
  fs.writeFileSync(side, line + '\n', 'utf8')
  console.log('对照表 ->', side)
  console.log('  ' + line)
}

// ③ 全量清单（2026-12-03 用户新增）：全部进行中活动，可在小红书站内评论区/关联群发布，
//    让粉丝不出小红书就能看到完整权益；纯文本、无链接、无二维码。
{
  const header = `今天还能领 ${actives.length} 项` +
    (dailyValue && dailyValue.totalYuan ? `（按官方价折合约 ¥${dailyValue.totalYuan}）` : '')
  const lines = [...actives].sort((a, b) => a.id - b.id).map((a, i) => {
    const exp = a.expires_at ? ` · 至 ${String(a.expires_at).slice(0, 10)}` : ''
    const cv = String(a.credit_value || '以官方页面为准').replace(/\s+/g, ' ').trim()
    return `${i + 1}. ${a.platform}｜${cv}${exp}`
  })
  const p = path.join(outDir, `${dateTag}-全量清单.txt`)
  fs.writeFileSync(p, header + '\n' + lines.join('\n') + '\n规则以各家官方公告为准。\n', 'utf8')
  console.log('全量清单 ->', p, `(${lines.length} 项)`)
}
