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

// ---- 选条：聚焦当日新增 / 当日更新（2026-12-03 用户要求）----
// 同平台只保留一条；当日新增优先，其余按最近更新补足到 6 条。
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
const out = path.join(outDir, `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}-新版.png`)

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
// v2 新版式（2026-12-10 实验版）：借鉴参考笔记四个优点，不改定稿版
//   ① 大字报核心数字（参考「1.37亿 / 4亿」）→ ¥673 红色超大爆点
//   ② 顶部胶囊标签 + 当日角标（参考「AI 免费额度·已核实 / 11-29」）
//   ③ 编号清单卡 01~06（参考「4个额度一次说清」的 01/02/03 结构）
//   ④ 底部临期色条 + 口语互动（参考红条过期提示 / 提问式收尾）
//   合规沿用定稿清洗层：品牌词代称、禁词 sanitize、真实图标、¥N 同源 valuation
// ============================================================
function renderV2() {
  SHOW_REAL = false
  const SS = 2
  const canvas = createCanvas(W * SS, H * SS)
  const ctx = canvas.getContext('2d')
  ctx.scale(SS, SS)
  const FF = '"Microsoft YaHei","PingFang SC","Segoe UI",sans-serif'
  const F = (size, weight = '400') => `${weight} ${size}px ${FF}`
  const clipW = (s, maxW) => {
    s = String(s || '')
    if (ctx.measureText(s).width <= maxW) return s
    let out = s
    while (out.length > 1 && ctx.measureText(out + '…').width > maxW) out = out.slice(0, -1)
    return out + '…'
  }
  const rr = (x, y, w, h, r, fill) => { ctx.fillStyle = fill; roundRect(ctx, x, y, w, h, r); ctx.fill() }

  // 浅色杂志底（区别于定稿深蓝版）
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#FCFAF5')
  bg.addColorStop(1, '#F2EDE3')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // ① 顶部胶囊标签 + 当日角标（非截止角标，仅当日日期）
  rr(70, 54, 322, 50, 25, '#2F6BFF')
  ctx.fillStyle = '#ffffff'
  ctx.font = F(24, '700')
  ctx.fillText('每天核对 · AI资源动态', 90, 87)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#9AA0AA'
  ctx.font = F(26, '600')
  ctx.fillText(`${m}月${d}日`, 1010, 88)
  ctx.textAlign = 'left'

  // ① 大字报主标题 + 爆点数字
  ctx.fillStyle = '#1B1D21'
  ctx.font = F(64, '800')
  ctx.fillText('今天新上的 AI 资源', 70, 190)
  ctx.fillStyle = '#8A9099'
  ctx.font = F(34, '600')
  ctx.fillText('折合', 70, 292)
  ctx.fillStyle = '#FF4D4F'
  ctx.font = F(112, '800')
  ctx.fillText(valValid ? `¥${valuation.totalYuan}` : '—', 152, 300)

  // 副标题钩子（参考「4个免费额度一次说清」）
  ctx.fillStyle = '#8A9099'
  ctx.font = F(26, '400')
  ctx.fillText('6 个一次说清 · 规则以官方页面为准', 70, 344)
  ctx.fillStyle = '#2F6BFF'
  ctx.fillRect(70, 372, 940, 5)

  // ③ 编号清单标题
  ctx.fillStyle = '#2F6BFF'
  ctx.font = F(34, '800')
  ctx.fillText('今天新上的 6 个', 70, 430)

  const CREDIT_DISPLAY = [
    ['100万Token（每天 · 到账后30天有效）', '100万Token（每天到账）'],
    ['50次/天（免输入与输出费用）', '50次/天（输入输出不计费）'],
    ['每日限额内 0 积分使用（至12月17日）', '每日限额内0积分'],
    ['限免期内输入/输出/缓存命中均 0 元', '输入输出均0元'],
    ['双方各 500 积分，最高 3500 积分', '邀请双方各500积分'],
    ['最高 15 万元 API 额度（约 70 亿 Tokens）', '最高15万元API额度'],
    ['个人1亿Token（30天）/企业10亿', '个人1亿Token（30天）'],
    ['每日1亿Tokens（充值满100元升10亿）', '每日1亿Token'],
    ['每日120积分（至12月15日）', '每日登录120积分'],
    ['语音/视频/待机/WebSearch 均 ¥0', '音视频均0元'],
    // 2026-12-10 v2：SoMark 额度带「次数以官方为准」折行成孤行，出图只留核心口径
    ['免注册免Key（次数以官方为准）', '免注册免Key'],
  ]
  // v2 标题显示级缩短：MOSS 原名经 sanitize 后仍过长，出图只留可读核心
  const TITLE_DISPLAY = [
    ['实时音视频限定', 'MOSS-Live-1.1 音视频'],
  ]
  const CH = 112, GAP = 6, y0 = 452
  picks.forEach((a, i) => {
    const yy = y0 + i * (CH + GAP)
    rr(70, yy, 940, CH, 16, '#FFFFFF')
    ctx.fillStyle = '#2F6BFF'
    ctx.font = F(34, '800')
    ctx.fillText(String(i + 1).padStart(2, '0'), 90, yy + 69)

    const meta = logoOf(a.platform)
    const lx = 152, ly = yy + 26, LS = 60
    if (meta && meta.file) {
      const isLight = /模思|MOSS/.test(String(meta.file || ''))
      if (meta.dark_bg || isLight) rr(lx, ly, LS, LS, 12, meta.color || brandColor(a.platform + ' ' + a.title))
      else rr(lx, ly, LS, LS, 12, '#F0F2F5')
      const img = LOGO_MAP.get(meta.file)
      if (img) {
        ctx.save(); roundRect(ctx, lx, ly, LS, LS, 12); ctx.clip()
        const pad = Math.round(LS * 0.06)
        ctx.drawImage(img, lx + pad, ly + pad, LS - pad * 2, LS - pad * 2)
        ctx.restore()
      } else drawBadge(a, lx, ly, LS, ctx)
    } else drawBadge(a, lx, ly, LS, ctx)

    ctx.fillStyle = '#1B1D21'
    ctx.font = F(29, '700')
    const titleRaw = sanitize(maskTitle(a.title))
    const titleDisp = TITLE_DISPLAY.find(([k]) => titleRaw.includes(k) || k.includes(titleRaw))?.[1] || titleRaw
    ctx.fillText(clipW(titleDisp, 470), 232, yy + 52)
    ctx.fillStyle = '#9AA0AA'
    ctx.font = F(21, '400')
    ctx.fillText(clipW(sanitize(maskPlatform(a).text), 470), 232, yy + 84)

    const creditRaw = String(a.credit_value || '').replace(/\s+/g, ' ').trim()
    const credit = sanitize(CREDIT_DISPLAY.find(([k]) => creditRaw === k || creditRaw.includes(k))?.[1] || creditRaw)
    ctx.textAlign = 'right'
    ctx.fillStyle = '#E5484D'
    ctx.font = F(23, '700')
    ctx.fillText(clipW(credit, 300), 990, yy + 68)
    ctx.textAlign = 'left'
  })

  // ④ 底部临期色条（信息陈述，非截止角标/倒计时）
  const by = 1180
  rr(70, by, 940, 84, 14, '#FFF1CF')
  ctx.fillStyle = '#E08A00'
  ctx.beginPath(); ctx.arc(96, by + 42, 8, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#9A6200'
  ctx.font = F(25, '700')
  ctx.fillText(clipW('临期先动手：M4 12/13 收官 · Xing4.1 12/15 · 每日积分 12/16', 850), 116, by + 52)

  // ④ 口语互动收尾
  ctx.fillStyle = '#1B1D21'
  ctx.font = F(28, '800')
  ctx.fillText('关注我，每天帮你筛掉过期信息', 70, 1324)
  ctx.fillStyle = '#2F6BFF'
  ctx.font = F(24, '600')
  ctx.fillText('编号对应哪家？见评论区', 70, 1364)

  ctx.fillStyle = '#A8ADB5'
  ctx.font = F(19, '400')
  ctx.fillText('信息仅供参考 · 规则以官方页面为准', 70, 1412)
  ctx.textAlign = 'right'
  ctx.font = F(18, '400')
  ctx.fillText('每日整理', 1010, 1412)
  ctx.textAlign = 'left'
  return canvas.toBuffer('image/png')
}

// 仅出图；对照表/分批/明文版一律沿用定稿脚本产物，不覆盖
if (LOGO_MODE) {
  try { LOGO_MAP = await loadLogos(picks) }
  catch (e) { console.error('[v2] logo 加载失败，走字母兜底：' + e.message) }
}
const buf = renderV2()
fs.writeFileSync(out, buf)
console.log('OK(新版式) ->', out, `(${picks.length} 条 / ${actives.length} 进行中 / ${platCnt} 平台)`)
