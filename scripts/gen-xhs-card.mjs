// 小红书每日分享图：1080×1440（3:4），无二维码、无链接、无站外指引
// 用法: node scripts/gen-xhs-card.mjs [YYYY-MM-DD] [--real] [--no-logo] [--online]
//   2026-12-15 用户定稿：回退到一周前(12-07)版本——代码拼接出图、固定 6 格、恢复对照表 + 评论区清单。
//     ★ 本脚本是唯一发布出图口径，定时任务直接跑（不要带 --no-png），不再走生图版 gen-xhs-card-t2i.mjs。
//     小红书分享/<日期>.png              ← 发布用（代码画，带 logo，标题仍做「该平台」清洗）
//     小红书分享/<日期>-对照表.txt        ← 一行编号对照，发布后自己发评论区
//     小红书分享/<日期>-全量清单-分批/    ← 全部进行中活动分批，发评论区
//   --real 额外输出明文版（仅供自己核对，不发布）；--no-logo 关闭 logo；--online 才走线上接口；--no-png 可选(仅文本)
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
// 2026-12-15 回退：本脚本恢复为唯一发布出图口径（代码拼接版、固定 6 格）。
// 默认就写 png；--no-png 仅作可选（只产文本物料、不覆盖 png），定时任务不要带此参数。
const NO_PNG = process.argv.includes('--no-png')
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
  [/千问 Go!/, '个人AI助理'],
  [/PiRouter/i, '多协议模型路由'],
  [/Articul8|Bivia/i, '多模态决策模型'],
  [/EXAONE|LG AI/i, '海外大模型官方'],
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
  [/天翼AI开放平台|TeleChat3/, '运营商自研大模型'],
  [/AI STORE/, '运营商模型广场'],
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
  [/小红书|dots/i, '社区平台 · 大模型 API'],
  [/熙娱|xiyu/i, '第三方积分平台'],
  [/MonkeyCode/i, '开源云端开发平台'],
  [/CodeGeeX/i, '开源补全插件'],
  [/Cursor|Windsurf/, '海外AI编程IDE'],
  [/JetBrains|Junie/, '海外AI编程工具'],
  [/Vercel AI Gateway/, '模型网关·轨迹评测'],
  [/Hive/, '并行编程 Agent'],
  [/MOSS/, '多模态生成模型'],
  [/v0|Vercel/, 'AI应用生成工具'],
  [/Fish Audio/, '语音合成平台'],
  [/Captions/, 'AI视频剪辑工具'],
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
    .replace(/for\s+Science/gi, '') // 12-05：品牌词替换后残留的产品英文名，按品牌词红线清除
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
const todayTag = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

// ---- 当日可领折合人民币（2026-12-03 用户定稿 v2）：读 data/valuation.json ——
// 只按「本站已收录且 status=active」的活动逐条按官方单价测算（scripts/valuation.py 生成），
// 不照抄 aihot.news 的汇总值；活动转 expired/offline 后合计自动下降，新增活动补规则后计入。
const valPath = new URL('../data/valuation.json', import.meta.url)
let valuation = null
try { valuation = JSON.parse(fs.readFileSync(valPath, 'utf8')) } catch {}
// 当日快照日期与图不一致时（跨天）不展示旧值
const valValid = valuation && valuation.date === todayTag && typeof valuation.totalYuan === 'number'
if (valValid) console.log(`[xhs] 本站自测当日折合 ¥${valuation.totalYuan}（active ${valuation.activeCount} / 计价 ${valuation.pricedCount}）`)

// ---- 选条：聚焦当日新增 / 当日更新（2026-12-15 回退：恢复固定 6 条，同 12-07 版）----
// 用户 12-14 晚定稿：「回退到一周前的版本，图片用代码画、每天固定 6 条，先确保日更能发出去」。
// 同平台只保留一条；当日新增优先，其余按最近更新补足到固定 6 条（格数恒定 6，不再动态）。
// 2026-12-17 用户临时要求「挑 6 个最有价值的」→ 加可选 --by-value：按本站 valuation 折算金额降序挑 6 条，
// 同品牌去重（阿里云云工开物/百炼只留价值最高的云工开物）。不带该参数时走原默认口径，定时任务不受影响。
const BY_VALUE = process.argv.includes('--by-value')
// 2026-12-17 用户临时要求「图片上直接换成 6 个平台的 logo 和名称」→ 卡片区中间文字显示真实平台名，
// 同时取消对照表（图上已标平台名，对照表无意义）。默认口径不变，定时任务不带此参数。
const SHOW_NAMES = process.argv.includes('--names')
const isNewToday = a => String(a.created_at || '').slice(0, 10) === todayTag
  || String(a.last_updated || '').slice(0, 10) === todayTag
const pickedPlat = new Set()
const valMap = new Map((valuation?.items || []).map(it => [it.id, Number(it.yuan) || 0]))
const brandKey = a => BY_VALUE && /阿里云/.test(String(a.platform || '')) ? '阿里云' : String(a.platform || '')

// ---- 2026-12-17 用户定稿：无新增日按「明确角度」选条，不再「最近更新补足」----
// 用户诉求：当天 0 新增时，之前按 last_updated 补足 6 格毫无选题逻辑；改为多维度轮换。
// 12-17 二次定稿：维度池扩为 8 个（价值/门槛/知名度 + 频率时效5类），按日期轮换；
//   频率类（每天/每周/每月/长期/限时手慢无）按正则筛出该类，全取不截断6、格数可变，
//   某类不足 3 项则跳过、顺延到下一类；非频率类仍取 6。有新增日仍走原「新增优先」。
const THEMES = ['最有价值', '最容易到账', '大家都在领', '每天可领', '每周可领', '每月可领', '长期可领', '限时手慢无']
// 门槛打分：越高越容易到账（注册/登录/自动发放 > 签到/任务 > 实名/学生认证 > 限量抢/邀请）
const easeScore = a => {
  const s = `${a.title || ''} ${a.summary || ''} ${a.rules || ''}`
  let n = 0
  if (/自动发放|自动到账|开通即|注册即|登录即|注册送|注册领|登录领|无需手动|直接领/.test(s)) n += 6
  if (/每日签到|每天签到|签到/.test(s)) n += 3
  if (/完成任务|做任务|体验任务/.test(s)) n += 1
  if (/学生认证|实名|身份认证/.test(s)) n -= 2
  if (/限量|先到先得|抢完即止|邀请|限量名额/.test(s)) n -= 3
  return n + (valMap.get(a.id) || 0) / 1000
}
// 知名度打分：常见大厂/国民级产品优先
const FAMOUS = /阿里云|腾讯云|火山引擎|字节|豆包|即梦|Trae|通义|千问|夸克|百度|文心|华为|盘古|小米|DeepSeek|深度求索|Kimi|月之暗面|智谱|GLM|MiniMax|海螺|商汤|360|讯飞|蚂蚁|百炼|混元|元宝/
const fameScore = a => (FAMOUS.test(String(a.platform || '') + String(a.title || '')) ? 10 : 0)
  + (valMap.get(a.id) || 0) / 1000
// 频率维度分类：从 rules/summary/title 判断。限时手慢无须排除「限时折扣/优惠/5折/8折」噪声。
const freqText = a => `${a.title || ''} ${a.summary || ''} ${a.rules || ''}`
const isFreq = {
  '每天可领': a => /每日|每天|每日签到|每日0点|每日自动|每日发放|日签/.test(freqText(a)),
  '每周可领': a => /每周|周累计|周一|周末|周上限/.test(freqText(a)),
  '每月可领': a => /每月|月度|每月1号|每月自动|月初/.test(freqText(a)),
  '长期可领': a => /长期|永久|常青|不限时长|不限时间|无截止|长期有效/.test(freqText(a)),
  '限时手慢无': a => {
    const s = freqText(a)
    if (!/限时|限量|先到先得|抢完即止|限量名额|限量领取|限时领取/.test(s)) return false
    // 排除纯折扣/优惠类噪声（限时8折、限时5折、限时2折、限时优惠）——这类不是免费手慢无
    if (/限时\s*\d\s*折|限时折扣|限时优惠|付费档.*折|API.*折/.test(s) && !/限时免费|限量免费|先到先得|抢完即止/.test(s)) return false
    return true
  },
}

const newOnes = actives.filter(isNewToday)
const byValue = (a, b) => (valMap.get(b.id) || 0) - (valMap.get(a.id) || 0)
const sorterFor = t => t === '最容易到账' ? (a, b) => easeScore(b) - easeScore(a)
  : t === '大家都在领' ? (a, b) => fameScore(b) - fameScore(a)
  : byValue
// 某角度选条（含品牌去重），返回候选数组；够不够 6 个由调用方判断
const pickFor = t => {
  const source = t && isFreq[t] ? actives.filter(isFreq[t]) : actives
  const seen = new Set()
  return [...source].sort(sorterFor(t)).filter(a => {
    const k = brandKey(a)
    if (seen.has(k)) return false
    seen.add(k); return true
  })
}

// ---- 角度进度（2026-12-17 定稿：按序不重复、用完等新角度、凑不够6跳过）----
const progressPath = new URL('../data/theme-progress.json', import.meta.url)
const PICKS_ONLY = process.argv.includes('--picks-only')
const argTheme = process.argv.slice(2).find(a => a.startsWith('--use-theme='))?.split('=')[1]
let progress = { used: [], skipped: [] }
try { progress = JSON.parse(fs.readFileSync(progressPath, 'utf8')) } catch {}

const newOnesSort = (a, b) => {  // 有新增：原「新增优先 + 最近更新补足」
  const na = isNewToday(a) ? 1 : 0, nb = isNewToday(b) ? 1 : 0
  if (na !== nb) return nb - na
  return new Date(b.last_updated || 0) - new Date(a.last_updated || 0)
}
const freshPicks = () => [...actives].sort(newOnesSort).filter((a, i, arr) => {
  const k = brandKey(a)
  return arr.findIndex(x => brandKey(x) === k) === i
}).slice(0, 6)

let theme = null, picks = [], needNewThemes = false
if (BY_VALUE) {                       // 历史参数：强制最有价值，不写进度
  theme = '最有价值'; picks = pickFor(theme).slice(0, 6)
} else if (argTheme) {                 // 手动指定角度验证，不写进度
  theme = argTheme; picks = pickFor(theme).slice(0, 6)
} else if (newOnes.length) {           // 有新增：走原口径
  picks = freshPicks()
} else {                               // 无新增：按序取第一个「未用过 + 够6个」的角度
  // used 是 [{theme,date}]，须按 .theme 判断，不能用 includes(字符串)
  const usedThemes = progress.used.map(u => u.theme ?? u)
  // 同一天重复出图：复用当天已用角度，不重复消耗（定时任务每天一次，此为防止手工重跑污染）
  const todayUsed = progress.used.find(u => u.date === todayTag)
  let chosen = todayUsed ? (todayUsed.theme ?? todayUsed) : null
  if (!chosen) {
    const remaining = THEMES.filter(t => !usedThemes.includes(t))
    for (const t of remaining) {
      const c = pickFor(t)
      if (c.length >= 6) { chosen = t; break }
      else if (!progress.skipped.includes(t)) {
        console.log(`[xhs] 角度「${t}」去重后仅 ${c.length} 项(<6)，跳过待补录`)
        if (!PICKS_ONLY) progress.skipped.push(t)
      }
    }
  }
  if (chosen) {
    theme = chosen
    picks = pickFor(chosen).slice(0, 6)
    if (!PICKS_ONLY && !todayUsed) { progress.used.push({ theme: chosen, date: todayTag }); progress.skipped = [] }
  } else {
    // 全部角度用尽或都凑不够6 → 回退默认补足，提醒补充新角度
    needNewThemes = true
    picks = freshPicks()
    console.log(`[xhs] ⚠️ 8角度已用尽或均不足6项，回退默认补足；需补充新角度（宁缺毋滥）`)
  }
}

// 持久化进度（仅正式出图、有选定角度时写；--picks-only 不写）
if (!PICKS_ONLY && theme && !BY_VALUE && !argTheme && !newOnes.length) {
  fs.writeFileSync(progressPath, JSON.stringify(progress, null, 2) + '\n', 'utf8')
  console.log(`[xhs] 角度进度：已用 ${progress.used.length}/8 -> ${progress.used.map(u => u.theme).join('、')}`)
}
if (theme) console.log(`[xhs] 无新增日选题角度：${theme}`)
// 校验模式：只打印选条，不写任何文件（不覆盖当天物料）
if (PICKS_ONLY) {
  console.log(`[picks-only] 角度=${theme || '新增优先'} 有新增=${newOnes.length} 格数=${picks.length} needNew=${needNewThemes}`)
  console.log(`[picks-only] 进度 used=${JSON.stringify(progress.used)} skipped=${JSON.stringify(progress.skipped)}`)
  picks.forEach((a, i) => console.log(`  ${i + 1}. ${a.platform} | ¥${valMap.get(a.id) || 0} | ease=${easeScore(a).toFixed(2)} | fame=${fameScore(a)}`))
  process.exit(0)
}
// 标题口径：只要第一条是有由头就写「今天新上」，否则「今天仍在进行」（与固定 6 格一致）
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
// 品牌色徽章兜底（favicon 缺失时）：圆角块 + 白色首字
function drawBadge(a, lx, ly, LS, ctx) {
  const raw = String(a.platform || '?').trim()
  const ch = raw.charAt(0).toUpperCase()
  ctx.fillStyle = brandColor(a.platform + ' ' + a.title)
  roundRect(ctx, lx, ly, LS, LS, 10); ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.font = '800 22px "Microsoft YaHei","PingFang SC",sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(ch, lx + LS / 2, ly + LS / 2 + 8)
  ctx.textAlign = 'left'
}
// 本地图标映射（scripts/build-logos.py 产出）：平台名 -> {file, color, dark_bg}
let LOGO_META = new Map()
try {
  const metaRaw = JSON.parse(fs.readFileSync(new URL('../data/platform-logos.json', import.meta.url), 'utf8'))
  for (const [k, v] of Object.entries(metaRaw)) LOGO_META.set(k, v)
} catch {}
// 12-05：映射 key 归一化（去空格/大小写），避免「TRAE/Trae」「Kimi 开放平台/Kimi开放平台」精确匹配失败走字母徽章
const normKey = s => String(s || '').replace(/\s+/g, '').toLowerCase()
const logoOf = plat => LOGO_META.get(String(plat || '')) || LOGO_META.get(normKey(plat))
  || [...LOGO_META.entries()].find(([k]) => normKey(k) === normKey(plat))?.[1] || null
async function loadLogos(picks) {
  fs.mkdirSync(LOGO_CACHE_DIR, { recursive: true })
  const files = [...new Set(picks.map(a => logoOf(a.platform)?.file).filter(Boolean))]
  const map = new Map()
  await Promise.all(files.map(async f => {
    const p = path.join(LOGO_CACHE_DIR, f)
    try {
      if (fs.existsSync(p)) map.set(f, await loadImage(p))
    } catch { /* 单个图标失败走徽章兜底 */ }
  }))
  return map
}
// ============================================================
// 复读自检清单（2026-12-04 起在 ViewImage 逐字核对基础上追加两条，源自 xhs-cover skill）：
// ① 3 秒测试：把成图缩到信息流缩略图大小，能否一眼读到「¥N 徽章 + 今天新上」——读不到就调层级/对比，不加装饰。
// ② 色彩语义审计：金色只许出现在 ¥N 徽章、粉色只许出现在品牌行/统计条/点缀，出现第三种强调色即违规。
// 装饰用量红线（xhs-cover skill：每图最多 2 种装饰维度，过载即廉价）：金框徽章 + 粉色系底条已是全部额度，
// 禁止再加星尘/金币/发光/描边卡片等第四种装饰（v4~v7 实验已废弃，勿复活）。
// ============================================================
function render(showReal) {
SHOW_REAL = showReal
// 画布规格升级（2026-12-04，xhs-cover skill 画布铁律）：2 倍超采样导出 2160×2880，
// 平台二次压缩后小字号（额度 20~22px）仍锐利；坐标体系不变，全部绘制代码仍按 W×H 逻辑尺寸写。
const SS = 2
const canvas = createCanvas(W * SS, H * SS)
const ctx = canvas.getContext('2d')
ctx.scale(SS, SS)
const FF = '"Microsoft YaHei","PingFang SC",sans-serif'
const F = (size, weight = '400') => `${weight} ${size}px ${FF}`

// 背景（2026-12-03 v8 用户定稿：恢复平时发布的配色，弃用 v5/v6 的提亮与星尘实验）
const bg = ctx.createLinearGradient(0, 0, W, H)
bg.addColorStop(0, '#101828')
bg.addColorStop(.5, '#16213b')
bg.addColorStop(1, '#0b1224')
ctx.fillStyle = bg
ctx.fillRect(0, 0, W, H)

// 光晕（平时版本仅有粉色一处）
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

// 标语（不写日期，避免长尾分发时显得过期）+ 标题（2026-12-03 v2 用户定稿：今日新上的AI资源）
ctx.fillStyle = '#ff5e8c'
ctx.font = F(34, '800')
ctx.fillText('每天早上更新 · AI资源动态', 82, 208)
ctx.fillStyle = '#ffffff'
ctx.font = F(76, '800')
ctx.fillText('今日新上的AI资源', 82, 296)
ctx.fillStyle = '#8b98b8'
ctx.font = F(30)
ctx.fillText('每天人工核对 · 规则以官方页面为准', 82, 352)

// 右上角价值徽章（2026-12-03 v8 用户定稿：恢复 v2 平时样式的金框与原配色，去发光）
const hasVal = valValid && valuation.totalYuan > 0
if (hasVal) {
  // 2026-12-15 用户定稿：图片金框徽章保留 ¥N（Token 版字太长、显丑），仅对外文字用 Token 值。
  const label = '今日可领折合'
  ctx.font = F(22, '700')
  const lw = ctx.measureText(label).width
  ctx.font = F(50, '800')
  const vw = ctx.measureText(`¥${valuation.totalYuan}`).width
  const bw = Math.max(lw, vw) + 72
  const bx = 998 - bw, by = 172
  ctx.fillStyle = 'rgba(255,215,106,.14)'
  roundRect(ctx, bx, by, bw, 108, 20); ctx.fill()
  ctx.strokeStyle = 'rgba(255,215,106,.45)'
  ctx.lineWidth = 2
  roundRect(ctx, bx, by, bw, 108, 20); ctx.stroke()
  ctx.textAlign = 'center'
  ctx.fillStyle = '#e6d9b0'
  ctx.font = F(22, '700')
  ctx.fillText(label, bx + bw / 2, by + 34)
  ctx.fillStyle = '#ffd76a'
  ctx.font = F(50, '800')
  ctx.fillText(`¥${valuation.totalYuan}`, bx + bw / 2, by + 84)
  ctx.textAlign = 'left'
}

// 三栏统计条（2026-12-03 v8 用户定稿：恢复平时版本的粉底样式）
const statsBar = (y) => {
  ctx.fillStyle = 'rgba(255,94,140,.13)'
  roundRect(ctx, 82, y, 916, 112, 18); ctx.fill()
  const stats = [['进行中活动', actives.length], ['覆盖平台', platCnt], ['收录总数', activities.length]]
  stats.forEach(([label, val], i) => {
    const x = 82 + 36 + i * 300
    // 文字层级（2026-12-04，xhs-cover skill 公式 H1=76 为基准）：数字 44→38（≈H1 的 1/2），
    // 与主标题拉开 2 倍层级比；数字亮白、标签灰的对比保留，数据自行跳出，不加装饰。
    ctx.fillStyle = '#ffffff'
    ctx.font = F(38, '800')
    ctx.fillText(String(val), x, y + 60)
    ctx.fillStyle = '#8b98b8'
    ctx.font = F(23)
    ctx.fillText(label, x, y + 94)
  })
}
statsBar(396)

// 今日新增（格数=实际有由头条数，3~6 格；2026-12-11 用户改版：不为六格硬凑）
ctx.fillStyle = '#ff5e8c'
roundRect(ctx, 82, 552, 10, 36, 5); ctx.fill()
ctx.fillStyle = '#ffffff'
ctx.font = F(32, '700')
ctx.fillText(sectionTitle, 106, 580)
// 格数组自适应撑满整块区域（2026-12-11 用户改版：3格时不能再留大片空白）
// 6格=原版(高86/步长104/总606)，格数越少每格越高、间距越大，始终撑满 612~1218
const GRID_TOP = 612, GRID_BOTTOM = 1218, GRID_SPAN = GRID_BOTTOM - GRID_TOP
const N = picks.length
const CELL_GAP = 18 + (6 - N) * 20              // 6格18 / 5格38 / 4格58 / 3格78
const CELL_H = Math.max(86, Math.round((GRID_SPAN - (N - 1) * CELL_GAP) / N))
const CELL_STEP = CELL_H + CELL_GAP
const gridStartY = GRID_TOP
// 高格子里的图标/文字统一按格子垂直中心对齐（原固定86高时即 yy+43，观感不变）
const cellMid = yy => yy + CELL_H / 2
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
  const yy = gridStartY + i * CELL_STEP
  const mid = cellMid(yy)
  ctx.fillStyle = 'rgba(255,255,255,.05)'
  roundRect(ctx, 82, yy, 916, CELL_H, 14); ctx.fill()
  // 平台图标（2026-12-03 v2 用户定稿：编号角标取消——图上已显示图标，编号重复）
  const pl = maskPlatform(a)
  const meta = logoOf(a.platform)
  const lx = 102, ly = Math.round(mid - 22), LS = 44
  if (LOGO_MODE && meta && meta.file) {
    // 真实图标：白色/近白图形垫品牌色深底，其余垫白托，视觉对标参考笔记
    if (meta.dark_bg) {
      ctx.fillStyle = meta.color || brandColor(a.platform + ' ' + a.title)
      roundRect(ctx, lx, ly, LS, LS, 10); ctx.fill()
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.92)'
      roundRect(ctx, lx, ly, LS, LS, 10); ctx.fill()
    }
    const img = LOGO_MAP.get(meta.file)
    if (img) {
      ctx.save()
      roundRect(ctx, lx, ly, LS, LS, 10); ctx.clip()
      // 内容已裁边放大到画布 88%，这里留 6% 内边距画
      const pad = Math.round(LS * 0.06)
      ctx.drawImage(img, lx + pad, ly + pad, LS - pad * 2, LS - pad * 2)
      ctx.restore()
    } else {
      drawBadge(a, lx, ly, LS, ctx)
    }
  } else {
    drawBadge(a, lx, ly, LS, ctx)
  }
  ctx.fillStyle = '#e6eaf2'
  ctx.font = F(26)
  // 2026-12-17 用户临时要求：--names 模式下卡片区直接显示平台真实名称（配 logo 一眼认出是哪家）
  const titleShown = SHOW_NAMES
    ? String(a.platform || '').replace(/\s+/g, '')
    : (/2亿\s*Tokens/.test(String(a.title || '')) ? '桌面智能体注册礼' : sanitize(maskTitle(a.title)))
  // 标题显示级缩短（仅出图，不动数据）：过长标题被 clipW 截断成「…」，出图只保留核心口径
  const TITLE_DISPLAY = [
    ['基础档每日/每月各500万', 'TabPFN 每日每月500万Token'],
    // 2026-12-23 新增四条显示级缩短：过长标题被 clipW 截断出「…」，仅出图缩短、不动数据
    ['V2.5-TTS', 'V2.5-TTS 三款模型限时免费'],
    ['每日 500 万 Tokens', '每日500万Tokens免费'],
    ['基础 $0 档每日 100 次请求', 'Free档每日100次/5万Tokens'],
    ['可用模型每日 50 次请求', '免费模型每日50次请求'],
    // 2026-12-24 新增两条显示级缩短：过长标题被 clipW 截断出「…」，仅出图缩短、不动数据
    ['MOSS-MOVA-1.1', 'MOSS-MOVA-1.1 视频生成'],
    ['langchain/raven-1', 'raven-1 评测 Agent 轨迹'],
    // 2026-12-25 新增两条显示级缩短：过长标题被 clipW 截断出「…」，仅出图缩短、不动数据
    ['1000 文档识别积分', '1000 文档识别积分（约10美元）'],
    ['5 美元 + 每月 5 美元决策模型额度', '5美元 + 每月5美元决策额度'],
    // 2026-12-26 新增四条显示级缩短：过长标题被 clipW 截断出「…」，仅出图缩短、不动数据
    ['无限量可用模型', '4款模型不限量+每月100评审积分'],
    ['December Build Pass', 'December Build Pass 至1月3日'],
    ['初次使用注册即含', '初次使用注册即含3亿Tokens+3个月Pro'],
    ['圣诞礼包 1 亿', '圣诞礼包1亿GLM-5.4 Tokens'],
    // 2026-12-27 新增四条显示级缩短：避免标题截断出省略号
    ['基础档每天 1,500 Credits', '每天1500Credits（月上限1.5万）'],
    ['基础档每天 10 次 Economy', '每天10次Economy交互+$1'],
    ['基础档每月至少 100 万任意模型', '每月至少100万任意模型Tokens'],
    ['基础档每月 100 积分', '每月100积分（3D/图像生成）'],
    // 2026-12-28 新增六条显示级缩短：避免标题截断出省略号
    ['初次使用含 80 元赠送金', '含80元赠送金（3个月有效）'],
    ['加入含 25 美元 Token Factory', '含25美元Token Factory等伙伴额度'],
    ['基础层每天 200 次开源模型请求', '每天200次开源模型请求'],
    ['档每模型每日 100 万~400 万 Tokens', '每模型每日100万~400万Tokens'],
    ['档每周 1000 万 DeepSeek V4.1 Flash', '每周1000万DeepSeek V4.1 Flash'],
    ['Key 每天 20 万 Tokens', '每天20万Tokens+100万Embedding'],
    // 2026-12-29 新增三条显示级缩短：避免标题截断出省略号与「初次使用」误替换
    ['邀1初次使用得1亿Token', '年终加油季 · 邀1人得1亿Token'],
    ['新年3天 GPT-6.2 Sol', '新年3天GPT-6.2 Sol通道'],
    ['官方落地页送 10 亿 Bivia Tokens', '落地页送10亿Bivia Tokens'],
    // 2026-12-31 新增三条显示级缩短：避免标题截断出省略号与「免」被清洗后残留「版」
    ['每月1日10元抵扣券', '每月10元券+20元券'],
    ['版动态月度 Credits', '动态月度Credits+排队池'],
    ['基础档每天 100 Credits', '每天100Credits·终身额度'],
    // 2027-01-01 新增三条显示级缩短：避免标题截断出省略号
    ['小程序成长计划三期', '三期·10亿Token+10万张图'],
    ['新年限定期内', '两款Flash新年限免两周'],
    ['绑定 Telegram 每日100万', '绑Telegram每日100万+3000万'],
  ]
  const titleFinal = TITLE_DISPLAY.find(([k]) => titleShown.includes(k))?.[1] || titleShown
  ctx.fillText(clipW(ctx, titleFinal, 480), 158, mid + 8)
  // 额度（右侧按像素宽度自动折行，最多 3 行，尽量完整显示）
  // 显示级缩短表（仅出图，不动 data/activities.json）：避免折行不齐与「免…」促销措辞
  const CREDIT_DISPLAY = [
    ['100万Token（每天 · 到账后30天有效）', '100万Token（每天到账）'],
    ['50次/天（免输入与输出费用）', '50次/天（输入输出不计费）'],
    // 2026-12-04 新增两条显示级缩短：避免额度折行造成孤行括号/孤字
    ['每日限额内 0 积分使用（至12月17日）', '每日限额内0积分'],
    ['限免期内输入/输出/缓存命中均 0 元', '输入输出均0元'],
    // 2026-12-05 新增两条显示级缩短：新条目额度折行会造成孤行括号/孤字
    ['双方各 500 积分，最高 3500 积分', '邀请双方各500积分'],
    ['最高 15 万元 API 额度（约 70 亿 Tokens）', '最高15万元API额度'],
    // 2026-12-06 新增：雄安国际Token双档额度折行造成孤行「/ 企业10亿」，出图仅显示个人档
    ['个人1亿Token（30天）/企业10亿', '个人1亿Token（30天）'],
    // 2026-12-07 新增：复活条目的充值升档描述过长、新增条目带截止角标，均只在出图层缩短
    ['每日1亿Tokens（充值满100元升10亿）', '每日1亿Token'],
    ['每日120积分（至12月15日）', '每日登录120积分'],
    // 2026-12-10 新增：模思 MOSS-Live 限免额度结尾「均 ¥0」折行成孤字，出图只保留核心口径
    ['语音/视频/待机/WebSearch 均 ¥0', '音视频均0元'],
    // 2026-12-11 新增：商汤小浣熊新人积分带有效期括号，折行成孤行括号，出图只保留核心口径
    ['最高9000积分（到账后1年有效）', '新人最高9000积分'],
    // 2026-12-11 动态格数改版：SoMark 括号说明折行成孤行，出图只保留核心口径
    ['免注册免Key（次数以官方为准）', '免注册免Key'],
    // 2026-12-15 回退首日：AutoClaw 新用户注册礼带官网自标价值括号，折行成孤行，出图只保留核心额度
    ['2亿 Tokens（官网标价值120元）', '新用户领2亿Tokens'],
    // 2026-12-18 新增四条显示级缩短：括号/金额折行会留孤行或触发营销观感
    ['免费模型档（额度未公布）', '免费模型档'],
    ['5 美元一次性额度 + 每天 7 条消息', '一次性额度+每天7条'],
    ['8000 积分/月（约 7 分钟语音生成）', '每月8000积分'],
    ['最高 200 积分（一次性）', '最高200积分'],
    // 2026-12-19 新增两条：新条目额度带括号说明，折行会留孤行括号
    ['免费共享 API（每日额度按账号重置）', '共享API每日重置'],
    ['新用户100积分 + 4款MiniCPM模型限时免费', '100积分+4款限免模型'],
    // 2026-12-24 新增三条：括号孤行与 -Free 被清洗成「-基础」的显示级修正，仅出图、不动数据
    ['20 美元 Hive Credits', '20美元积分（永久·免绑卡）'],
    ['三款星辰 -Free 模型共享超 1 万亿 Token', '三款星辰模型共享超1万亿Token'],
    ['1 亿 Tokens 免费试用', '1亿Tokens体验（3个月有效）'],
    // 2026-12-25 新增：避免额度折行孤行
    ['5 美元（GPT-6 Luna，14 天试用）', '5美元（14天试用）'],
    // 2026-12-26 新增三条显示级缩短：避免额度折行孤行/孤字
    ['每月 1000 API Credits（免绑卡）', '每月1000 API Credits'],
    ['100 托管积分 + 免费用至 2027-01-03', '100托管积分·至1月3日'],
    ['3 亿 Tokens + 3 个月 Pro（基础版永久免费）', '3亿Tokens+3个月Pro'],
    // 2026-12-27 新增两条显示级缩短：避免额度折行孤行括号
    ['每月至少 100 万 Tokens（任意模型）', '每月至少100万Tokens'],
    ['每月 100 积分（每月1日 UTC 重置）', '每月100积分（月初重置）'],
    // 2026-12-28 新增：避免右侧额度折行孤行「Tokens」
    ['每模型每日 100 万 / 400 万 Tokens', '每模型每日100万/400万'],
    // 2026-12-29 新增三条显示级缩短：避免右侧额度折行孤行括号
    ['每邀1人3000积分（1亿Token）· 最高10亿', '每邀1人1亿Token·最高10亿'],
    ['GPT-6.2 Sol（$0余额）', '12/29-12/31 GPT-6.2 Sol'],
    ['10 亿 Bivia Tokens（免订阅免绑卡）', '10亿Bivia Tokens'],
    // 2026-12-31 新增六条显示级缩短：避免右侧额度折行孤行/孤括号
    ['每月10元Token抵扣券 + 一次性20元消费券', '每月10元券+20元券'],
    ['最高 $100 免费 Credits（免绑卡、不过期）', '最高$100Credits（不过期）'],
    ['每天 100 Credits（终身总额上限）+ 1GB AI Drive', '每天100Credits+1GB Drive'],
    ['每月 120 Credits（最多约 40 次生成）', '每月120Credits（约40次）'],
    ['动态月度免费 Credits + 排队池（软件 ¥0 永久）', '动态月度Credits+排队池'],
    ['38 款模型 $0 调用（每账号每天 50 次）', '38款模型$0（每天50次）'],
    // 2027-01-01 新增六条显示级缩短：避免右侧额度折行孤括号/过长
    ['10亿Token + 10万张生图（三期，申请后6个月有效）', '10亿Token+10万张图（6个月）'],
    ['每日赠送免费额度（两款模型限时免费至 1月14日）', '两款Flash每日赠送免费额度'],
    ['每日 1000 万 Tokens（1月1日~31日，每账号每天1次）', '每日1000万Tokens（1月限定）'],
    ['免费 $100 Credits（1 credit = $1，免绑卡、12个月有效）', '$100Credits（免绑卡·12个月）'],
    ['一次性 $150 免费额度（免绑卡，约 15000 页 Balanced 解析）', '一次性$150（免绑卡）'],
    ['每日 100 万 Token + 一次性 3000 万 Token（30天）', '每日100万+3000万Token'],
  ]
  const creditRaw = String(a.credit_value || '免费').replace(/\s+/g, ' ').trim()
  const credit = sanitize(CREDIT_DISPLAY.find(([k]) => creditRaw === k || creditRaw.includes(k))?.[1] || creditRaw)
  const CW = 330
  ctx.textAlign = 'right'
  ctx.font = F(22, '700')
  if (ctx.measureText(credit).width <= CW) {
    ctx.fillText(credit, 976, mid + 10)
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
      ctx.fillText(clipW(ctx, lines[0], CW), 976, mid - 3)
      ctx.fillText(clipW(ctx, lines[1], CW), 976, mid + 24)
    } else {
      ctx.font = F(19, '700')
      ctx.fillText(clipW(ctx, lines[0], CW), 976, mid - 11)
      ctx.fillText(clipW(ctx, lines[1], CW), 976, mid + 12)
      ctx.fillText(clipW(ctx, lines[2], CW), 976, mid + 35)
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
// 2026-12-17 --names 模式：图上已直接标平台名、且取消对照表，底部不再引导「编号对应哪家」
ctx.fillText(showReal ? '💬 更多内容见评论区' : (SHOW_NAMES ? '💬 完整清单见评论区' : '💬 编号对应哪家？见评论区'), 122, fy + 84)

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
if (GEN_REAL && !NO_PNG) {
  const r = render(true)
  fs.writeFileSync(outReal, r.buf)
  console.log('OK(明文版·仅供参考) ->', outReal, `(${r.picks.length} 条精选 / ${actives.length} 进行中 / ${platCnt} 平台)`)
}

// ② 描述版（无品牌词）：--no-png 时跳过写图，仅保留 render 供分批清单取 picks
const m2 = render(false)
if (!NO_PNG) {
  fs.writeFileSync(out, m2.buf)
  console.log('OK(描述版) ->', out, `(${m2.picks.length} 条精选 / ${actives.length} 进行中 / ${platCnt} 平台)`)
} else {
  console.log('OK(仅文本物料·跳过png) ->', `(${m2.picks.length} 条精选 / ${actives.length} 进行中 / ${platCnt} 平台)`)
}

// 对照表（2026-12-15 回退恢复）：一周前版本评论区会发一条编号对照表 + 全量清单分批。
// 格式刻意压成一行「1智谱，2阶跃星辰，…」，方便直接复制粘贴到评论区。
// 2026-12-17 --names 模式：图上已直接标平台名，用户要求取消对照表 → 跳过生成。
SHOW_REAL = false
if (!SHOW_NAMES) {
  const short = (p) => String(p || '').trim().replace(/\s+/g, '')
  // 2026-12-26 用户定稿：有新增日须列全当日全部新增（前 6 格对应图上 6 格，其余为未上图的新增）；无新增日仍按图上 6 格列
  const tableNew = actives.filter(a => String(a.created_at || '').slice(0, 10) === todayTag)
  const tableItems = tableNew.length
    ? [...tableNew].sort((a, b) => new Date(b.last_updated || 0) - new Date(a.last_updated || 0))
    : m2.picks
  const line = tableItems.map((a, i) => `${i + 1}${/^\d/.test(short(a.platform)) ? ' ' : ''}${short(a.platform)}`).join('，')
  // 尾部入群句按 12-07 原版恢复（站内群聊、配合官方关联群卡片、无站外链接）
  const side = path.join(outDir, `${dateTag}-对照表.txt`)
  fs.writeFileSync(side, line + '\n完整活动清单已同步到群聊，入群随时查看📊\n', 'utf8')
  console.log('对照表 ->', side)
  console.log('  ' + line)
}

// ③ 全量清单（2026-12-03 用户新增；12-03 v7 按用户反馈改为分批版；v9 语义压缩无省略号）：
//    小红书评论区单条约 300 字上限，3210 字发不完 → 按类型分组自动拆批，每批 ≤300 字；
//    额度语义压缩（去空格/去括号/多段取核心），不再机械截断加「…」（12-03 用户反馈看不懂）；
//    同平台多条加区分后缀（签到/新户/学生认证等）；孤行批（≤2 行）自动并入前批。
{
  // 12-05：cap 从 300 调为 286——写文件时尾部固定句「规则以官方页面为准。」+换行共 12 字，
  // 原按 300 拆批会让实际 txt 达 307/305 字超出评论区 300 上限；286 保证落盘文件 ≤300。分批算法结构不变。
  // 12-28：用户明确评论区单条不得超 300 字，286 上限下最高 297 太贴边，收紧到 266 保证落盘 ≤280 留余量。
  const cap = 266
  const sorted = [...actives].sort((a, b) => a.id - b.id)

  // ——人工核对压缩表（2026-12-03 逐条核对）：语义压缩引擎处理不佳的行，按 credit_value 全文精确匹配——
  const CREDIT_COMPACT = new Map([
    ['8款模型Token Plan公测免费 + U1.5/U1.6 Lite生图公测免费（每5小时1500次）', '8款模型公测+生图公测'],
    ['每日最高500万Tokens/模型', '每日500万Tokens/模型'],
    ['个人 200 万 Tokens / 企业 500 万 Tokens（1 年有效）', '个人200万/企业500万Tokens'],
    ['每日3亿（工作日）/5亿（周末）Tokens + Start Plan 新客每天800万（5天）', '每日3亿~5亿Tokens'],
    ['每日100 Credits + 模型免费 + 新人300 Credits', '每日100Credits+新人300'],
    ['注册 5000 永久积分 + 每日 5000（刷新不累积）+ 新手任务 1 万', '注册5000+每日5000积分'],
    ['每日免费额度（数值未公布，倍率0.00x，用完后按积分计）', '每日免费额度（模型限免）'],
    ['基础会员 ¥0 永久免费（基础模型）+ 每日签到 100 积分 + 邀请 1 人 5000 积分', '会员¥0+每日签到100积分'],
    ['体验版 ¥0（基础500积分/月）+ 限免期补全不限次、自动任务99个', '体验版¥0+补全不限次'],
    ['cogview-3-flash 生图 + cogvideox-flash 生视频（0元长期不限量）', '生图+生视频长期免费'],
    ['新户1000积分（3个月）+ 每日100积分', '新户1000+每日100积分'],
    ['1个月个人标准版会员 + 2000通用积分（积分1个月有效）', '标准版会员1个月+2000积分'],
    ['30天个人基础版会员（含500积分）', '基础版会员30天（含500积分）'],
    ['5000积分（新用户）+ 每日首登2000积分', '新户5000+每日首登2000'],
    ['3000积分（新用户）+ 300积分/天签到 + 邀请双方各3000', '新户3000+每日签到300'],
    ['12000积分（登录即得）+ 常规拍摄限定期内可用', '12000积分（登录即得）'],
    ['100积分（每天 · 次日5点清零）', '100积分/天（次日5点清零）'],
    ['4首歌（每天 · 不累积）', '4首歌/天（不累积）'],
    ['100万Token（每天 · 到账后30天有效）', '100万Token/天（30天有效）'],
    ['10亿Token + 10万张生图（6个月）', '10亿Token+10万张生图'],
    ['图文翻译接口（免注册 · 次数以官方为准）', '图文翻译接口（免注册）'],
    ['40个免费端点，不限Token（多数模型40次/分钟，名单动态调整）', '40端点不限Token（限速）'],
    ['每周2500积分（约2.6亿U2-Flash Token/月）+5个语音OCR资源包+U2-Flash新用户1亿', '每周2500积分+OCR资源包'],
    ['300 元/年抵扣金（可换 Qoder CN 专业版 1 个月 / Meoo 5 万积分 / 百炼 50 元节省计划）', '300元/年抵扣金'],
    ['每月10000分钟GPU（T4 16G）+ 1万分钟开发时长', '每月10000分钟GPU'],
    ['每周 30 小时 GPU（T4×2，按资源浮动）', '每周30小时GPU'],
    ['GPU 36小时/月 + 2000次API/天', 'GPU36时/月+2000次API/天'],
    ['各100万Tokens（1年有效）+ 视频/3D生成积分包', '各100万Tokens（1年有效）'],
    ['7000万~1亿Tokens（每模型约100万）', '7000万~1亿Tokens'],
    ['100~1000+小时GPU', '100~1000小时GPU'],
    ['兑换码领4500万Token限期包（12-09清零）+ 注册后每日约3500万Token日额度', '4500万Token+每日3500万'],
    ['Lite 免费30天（每日1000名）/ Pro体验版 免费7天（每日10:00放100名）', 'Lite免费30天/Pro免费7天'],
    ['内置 GLM-5.3/GLM-5.1，单账号默认每分钟50次请求', '内置GLM-5.3，每分钟50次'],
    ['新用户注册得2000万Tokens', '新户2000万Tokens'],
    ['500万Tokens（每模型50万）', '500万Tokens'],
    ['500万Tokens（30天有效）', '500万Tokens（30天有效）'],
    ['2500万Tokens（30天有效）', '2500万Tokens·30天有效'],
    ['每日50灵感值（约200张图）', '每日50灵感值≈200张图'],
    ['每天5次免费生成3D模型（Hy3D 3.6）', '每天5次3D模型生成'],
    ['1个月Ultra订阅 + 20000 Credits', 'Ultra订阅1个月+2万Credits'],
    ['免费试用包/月（数额不固定）', '试用包/月（数额不固定）'],
    ['60~100积分/天 + 新人300', '60~100积分/天+新人300'],
    ['新人1000 + 100积分/天', '新人1000+100积分/天'],
    ['100积分/天 + 新用户限时300积分 + 邀请最高2000积分', '100积分/天+新人300+邀请'],
    ['10亿Token（新用户）', '新户10亿Token'],
    ['1000万Tokens（新用户实名）', '新户1000万Tokens（实名）'],
    ['累计1000+积分', '累计1000+积分'],
    ['本地转写1次/天（最长30分钟）', '本地转写1次/天（30分钟）'],
    ['50次/天（免输入与输出费用）', '50次/天（输入输出不计费）'],
    ['每日10000 Neurons 算力点（按日刷新）', '每日10000Neurons'],
    ['8点/天 + 新手100点', '8点/天+新手100点'],
    ['12款零价格模型（11-27 官方名单，动态增减）', '12款零价格模型'],
    ['0元/百万tokens', '0元/百万tokens'],
    // 2026-12-07 新增：清单尾部已带 expires_at 日期，额度里不再重复「至12月15日」
    ['每日120积分（至12月15日）', '每日120积分'],
    // 2026-12-11 新增：商汤小浣熊新人积分，按人工核对表固定压缩，避免兜底切割
    ['最高9000积分（到账后1年有效）', '新人最高9000积分'],
    // 2026-12-12 新增：模思 MOSS 限免额度兜底切割成「WebSear」，清单压缩为短口径
    ['语音/视频/待机/WebSearch 均 ¥0', '音视频均0元'],
    // 2026-12-18 新增四条人工压缩表，避免兜底切割产生孤行/超长批
    ['免费模型档（额度未公布）', '免费模型档'],
    ['5 美元一次性额度 + 每天 7 条消息', '一次性额度+每天7条'],
    ['8000 积分/月（约 7 分钟语音生成）', '每月8000积分'],
    ['最高 200 积分（一次性）', '最高200积分'],
  ])

  // 语义压缩：人工表优先 → 兜底通用规则（去空格/去括号/多段贪心，永不产生省略号）
  const shortCredit = (cv) => {
    const raw = String(cv || '以官方页面为准').replace(/\s+/g, ' ').trim()
    if (CREDIT_COMPACT.has(raw)) return CREDIT_COMPACT.get(raw)
    // 兜底：去空格；≤16 直接用；>16 去括号取主体，再贪心取段
    let s = raw.replace(/\s+/g, '')
    if (s.length <= 16) return s
    const m = /^([^（(]*)（([^）]*)）(.*)$/.exec(s)
    let kept = ''
    if (m) {
      if (m[2].length <= 6 && (m[3] || m[1].length > 16)) { kept = `（${m[2]}）`; s = m[1] + m[3] }
      else s = m[1] + m[3]
    }
    if (s.length <= 16) return s + kept
    const parts = s.split('+')
    let core = ''
    for (const p of parts) {
      if (!core) { core = p.slice(0, 16); if (p.length > 16) break; continue }
      if (core.length + 1 + p.length <= 16) core += '+' + p
      else break
    }
    return (core + (core.length <= 12 && kept ? kept : '')).slice(0, 18)
  }
  // 日期精简：2026-12-31 → ·至12月31日（省 8 字）
  const shortDate = (exp) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(exp || ''))
    return m ? `·至${m[2]}月${m[3]}日` : ''
  }
  // 同平台多条 → 从 title 提取区分关键词（2026-12-03 用户反馈：不能出现看不出区别的重复行）
  const VAR_RULES = [
    // 2026-12-07：同平台两条需可区分（品牌升级期翻倍 vs 原个人免费版每日积分）
    ['品牌升级期', '升级翻倍'], ['个人免费版', '个人免费版'],
    ['每日签到', '签到'], ['签到', '签到'], ['每月基础', '月度基础'],
    ['成长计划', '任务'], ['教育公益', '教师版'], ['限免', '限免额度'],
    ['新用户注册', '新户'], ['注册礼包', '新户'], ['学生认证', '学生认证'],
    ['电商认证', '电商认证'], ['桌面端', '桌面端激活'], ['每日积分', '每日发放'],
    ['激励计划', '开发者激励'], ['Notebook', 'GPU算力'],
    ['视觉位', '视觉生图视频'], ['SparkAudio', '语音基座'],
    ['X2.6', 'X2.6大模型'], ['限时免费位', '模型限免位'],
    ['Developer Pass', '开源贡献'], ['Qwen3.8', 'Qwen免额'], ['体验版', '体验版'],
  ]
  const variantTag = (a) => {
    const t = String(a.title || '')
    for (const [k, tag] of VAR_RULES) if (t.includes(k)) return tag
    return ''
  }
  const platCntMap = {}
  for (const a of sorted) platCntMap[a.platform] = (platCntMap[a.platform] || 0) + 1
  const seenMap = {}
  const platDisp = (a) => {
    const p = String(a.platform).replace(/\s+/g, '')
    if (platCntMap[a.platform] === 1) return p
    seenMap[a.platform] = (seenMap[a.platform] || 0) + 1
    const tag = variantTag(a)
    return tag ? `${p}·${tag}` : `${p}·${seenMap[a.platform]}`
  }

  // 分组（视频+图片合并为「图片·视频创作」；组内超 300 字自动续批）
  const GROUPS = ['模型API额度', '对话积分', '云服务器·算力', 'Agent搭建额度', '图片·视频创作']
  const groupOf = (a) => {
    if (a.category === '视频生成' || a.category === '图片生成') return '图片·视频创作'
    return GROUPS.includes(a.category) ? a.category : '其他'
  }
  const byGroup = {}
  for (const g of GROUPS) byGroup[g] = []
  for (const a of sorted) (byGroup[groupOf(a)] || (byGroup[groupOf(a)] = [])).push(a)

  const batches = []
  let no = 1
  for (const g of GROUPS) {
    const items = byGroup[g] || []
    if (!items.length) continue
    let cur = [], curLen = 0
    const flush = (title) => {
      const text = `【${title}】\n` + cur.join('\n')
      batches.push({ title, text, chars: text.length })
      cur = []; curLen = 0
    }
    for (const a of items) {
      const ln = `${no}${platDisp(a)}｜${shortCredit(a.credit_value)}${shortDate(a.expires_at)}`
      if (cur.length && curLen + ln.length + 1 > cap) flush(g)
      if (!cur.length) curLen += g.length + 3
      cur.push(ln); curLen += ln.length + 1
      no++
    }
    if (cur.length) flush(g)
  }
  // 孤行批（≤2 行）处理（12-03 用户反馈：批04 单行太孤单）：
  // ① 能并入前批则并入；② 并不下（超字数）→ 从前批尾部拉行进来凑到 ≥3 行，编号全局连续不受影响
  for (let i = batches.length - 1; i >= 1; i--) {
    const b = batches[i], prev = batches[i - 1]
    const bLines = b.text.split('\n').length - 1
    if (bLines > 2) continue
    const tail = b.text.split('\n').slice(1)
    const merged = `${prev.text}\n${tail.join('\n')}`
    if (merged.length <= cap + 6) {
      batches[i - 1] = { title: prev.title, text: merged, chars: merged.length }
      batches.splice(i, 1)
    } else {
      const prevLines = prev.text.split('\n').slice(1)
      while (prevLines.length > 3 && tail.length < 3) tail.unshift(prevLines.pop())
      const prevText = `【${prev.title}】\n` + prevLines.join('\n')
      const bText = `【${prev.title}·续】\n` + tail.join('\n')
      batches[i - 1] = { title: prev.title, text: prevText, chars: prevText.length }
      batches[i] = { title: prev.title + '·续', text: bText, chars: bText.length }
    }
  }

  // 写文件：每批一个 txt + 总览（先清理旧批次文件，避免改名/合并后残留）
  const listDir = path.join(outDir, `${dateTag}-全量清单-分批`)
  fs.mkdirSync(listDir, { recursive: true })
  for (const f of fs.readdirSync(listDir)) {
    if (/^批\d/.test(f)) { try { fs.unlinkSync(path.join(listDir, f)) } catch { /* 忽略 */ } }
  }
  batches.forEach((b, i) => {
    const f = path.join(listDir, `批${String(i + 1).padStart(2, '0')}-${b.title}.txt`)
    fs.writeFileSync(f, b.text + '\n规则以官方页面为准。\n', 'utf8')
  })
  const overview = [
    `全量清单分批版（共 ${no - 1} 项 / ${batches.length} 批，每批 ≤300 字可单发评论区）：`,
    '',
    ...batches.map((b, i) => `批${String(i + 1).padStart(2, '0')} ${b.title}（${b.chars} 字）：文件 批${String(i + 1).padStart(2, '0')}-${b.title}.txt`),
    '',
    '建议发布顺序：按批号依次发评论；编号连续（1~' + (no - 1) + '），跨批可对照。',
    '规则以官方页面为准。',
  ].join('\n')
  const ov = path.join(listDir, '00-发布说明.txt')
  fs.writeFileSync(ov, overview + '\n', 'utf8')
  // 兼容旧引用：主清单文件改写为指向分批目录的说明
  const legacy = path.join(outDir, `${dateTag}-全量清单.txt`)
  fs.writeFileSync(legacy,
    `（评论区单条约 300 字上限，完整清单已按类型拆成 ${batches.length} 批）\n目录：小红书分享/${dateTag}-全量清单-分批/\n共 ${no - 1} 项，按批号依次发布即可；各批内容见对应 txt。\n`,
    'utf8')
  console.log(`全量清单分批 -> ${listDir} (${no - 1} 项 / ${batches.length} 批)`)
  batches.forEach((b, i) => console.log(`  批${String(i + 1).padStart(2, '0')} ${b.title}: ${b.chars} 字${b.chars > 300 ? ' !!超限' : ''}`))
}
