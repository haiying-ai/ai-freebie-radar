// ============================================================
// 生图表格卡提示词生成器（2026-12-04 用户定稿：生图版全部表格内容，
// 提示词明确图标/平台/文字具体内容）
// 从 data/activities.json 提取真实 84 行，逐行展开进提示词，
// 每页一份提示词写到 小红书分享/2026-12-AI合集/生图提示词/NN-分类名.txt
// 再由 bash 循环调 xiyu.py image（gpt2l_4k, 200积分/张）
// ============================================================
import fs from 'node:fs'
import path from 'node:path'

const snap = JSON.parse(fs.readFileSync(new URL('../data/activities.json', import.meta.url), 'utf8'))
const act = snap.data.filter(a => a.status === 'active')
const LOGO_META = JSON.parse(fs.readFileSync(new URL('../data/platform-logos.json', import.meta.url), 'utf8'))

// ---- 与 gen-monthly-collection.mjs 完全同源的分页逻辑 ----
const CATS = ['模型API额度', '对话积分', '云服务器·算力', 'Agent搭建额度', '图片生成']
const groups = []
for (const c of CATS) {
  const items = act.filter(a => a.category === c || (c === '图片生成' && a.category === '视频生成'))
  if (items.length) groups.push({ cat: c === '图片生成' ? '图片·视频创作' : c, items })
}
for (const g of groups) {
  const perPage = 24
  const raw = []
  for (let i = 0; i < g.items.length; i += perPage) raw.push(g.items.slice(i, i + perPage))
  if (raw.length > 1 && raw[raw.length - 1].length <= 2) { const l = raw.pop(); raw[raw.length - 1] = raw[raw.length - 1].concat(l) }
  g.chunks = raw
}

// ---- 字段格式化（与代码版同口径）----
function expShort(a) {
  const e = a.expires_at
  if (!e) return '长期'
  const d = new Date(e)
  if (isNaN(d)) return '长期'
  const p = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric' }).formatToParts(d)
  const g = t => p.find(x => x.type === t)?.value || ''
  return `至${parseInt(g('month'))}月${parseInt(g('day'))}日`
}
function compactCredit(s) {
  let t = String(s || '').replace(/\s+/g, ' ').trim()
  t = t.replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '')
  t = t.replace(/，.*$/, '').replace(/,.*$/, '')
  return t.trim() || String(s || '')
}
// 图标描述：从平台名/已知品牌映射成「生图可画」的自然语言
const ICON_DESC = {
  'Kimi开放平台': '深蓝色底白色月亮', '月之暗面': '深蓝色底白色月亮',
  '豆包工作': '蓝紫色渐变圆润气泡', '豆包': '蓝紫色渐变圆润气泡',
  '腾讯混元': '深蓝底白色抽象火焰花', '腾讯元器': '蓝色对话气泡',
  '百度文心': '红蓝渐变熊掌', '千问办公 QwenWork': '橙色圆点排成问号形状（通义千问）', '通义千问': '紫色渐变问号',
  '智谱 GLM Coding Plan': '蓝紫渐变六边形晶体', '智谱AI BigModel': '蓝紫渐变六边形晶体', '智谱 ZCode': '蓝紫渐变六边形晶体',
  '硅基流动': '紫蓝渐变闪电方块', 'DeepSeek': '蓝紫色鲸鱼',
  'Trae': '黑色底绿色代码三角符号', '阿里云百炼': '橙色渐变云朵（阿里云）', '阿里云': '橙色渐变云朵',
  'Qoder（阿里）': '深蓝底白色圆环几何', 'WorkBuddy': '青绿色渐变对话框机器人',
  '可灵AI': '彩色光斑视频胶片', '海绵音乐': '黑色底白色音符波浪', 'ACE Music': '蓝紫色音符星芒',
  '即梦AI': '紫色渐变蝴蝶', '魔搭社区': '天蓝底白色火箭',
  '哔哩哔哩 Index-Translate': '粉蓝色电视框', '哔哩哔哩': '粉蓝色电视框',
  '讯飞星火': '橙红色火花', '讯飞 AStudio': '橙红色火花', '讯飞 Loomy': '橙红色火花',
  '华为 CodeArts Agent': '红色花瓣放射（华为）', '华为云': '红色花瓣放射（华为）',
  'MiniMax Code': '橙红色极简几何', 'MiniMax': '橙红色极简几何',
  '京东云': '红色JOY狗轮廓', '京东': '红色JOY狗轮廓',
  '火山引擎': '蓝红色火焰三角', '火山方舟': '蓝红色火焰三角',
  '腾讯云 TokenHub': '蓝色云朵加字母T', '腾讯云ADP': '蓝色云朵',
  'Coze 扣子': '蓝色扣子形状', '金山办公 WPS 365': '红色W字标', '金山 WPS 灵犀': '红色W字标',
  '海螺AI': '深蓝底金色海螺', 'MiniMax 海螺': '深蓝底金色海螺',
  '秒悟 Meoo（阿里云）': '橙色渐变云朵（阿里云）',
  'AutoGLM': '蓝紫渐变六边形晶体', 'CodeBuddy': '蓝色代码机器人圆脸',
  'CodeGeeX': '蓝绿色几何C字', 'PhantyWork（范式智能）': '紫色星云漩涡',
  '360纳米 Work': '蓝绿色圆形纳米星球',
  'MonkeyCode': '黑色底紫色猴子代码符号', 'AtomCode': '蓝色原子轨道',
  '百度千帆': '红蓝渐变熊掌加帆船', '无问芯穹': '紫色穹顶圆弧', '商汤 SenseNova': '蓝色日文字形日',
  '趋动云': '青蓝色驱动齿轮', 'AutoDL': '绿色进度条GPU', 'Oracle Cloud': '红色椭圆形OCI',
  '字节跳动': '蓝青渐变音符泡泡（抖音风格）', '海艺AI': '蓝色画笔圆圈',
}
const iconDesc = p => ICON_DESC[p] || `${p.slice(0, 2)}字样彩色圆角图标`

const outDir = path.join('小红书分享', '2026-12-AI合集', '生图提示词')
fs.mkdirSync(outDir, { recursive: true })

let idx = 1
const BASE_STYLE = '小红书竖版信息图表，3:4竖版，浅色纸质感背景（米白色#f3eff8），顶部一条淡紫色渐变横幅。设计精致工整，类似攻略合集内页：表头浅紫色圆角底条，表头三列浅紫粗体字（左「平台 / 项目」、中右对齐「可享额度」、右右对齐「有效期」），表头下细分隔线。表格行行距均匀、每行左侧小圆角图标（36像素）+深紫色粗体平台名、中部紫色粗体额度、右侧灰紫色有效期。隔行极淡紫色斑马纹底。所有文字清晰锐利无错字无变形，排版严格对齐。'

for (const g of groups) {
  g.chunks.forEach((items, ci) => {
    const partTag = g.chunks.length > 1 ? `（${ci + 1}/${g.chunks.length}）` : ''
    const title = `${g.cat}${partTag}｜12月AI合集`
    const lines = items.map((a, i) => {
      const nm = String(a.platform || '').trim()
      const cr = compactCredit(a.credit_value)
      const ex = expShort(a)
      return `第${i + 1}行：图标是${iconDesc(nm)}，平台名「${nm}」，额度「${cr}」，有效期「${ex}」。`
    })
    const prompt = `${BASE_STYLE}顶部居中紫色特大粗体标题「${title}」。
表格共${items.length}行，逐行内容如下（必须严格按此逐行渲染，不得增删行、不得改动任何文字）：
${lines.join('\n')}
表格底部左侧小字「本类 ${g.items.length} 项 · 额度均为官方公示口径」，页面底部左侧小字「规则以官方页面为准」。右上角不要页码，右下角不要水印。`
    const fname = `${String(idx).padStart(2, '0')}-${g.cat}${partTag ? `-${ci + 1}` : ''}.txt`
    fs.writeFileSync(path.join(outDir, fname), prompt, 'utf8')
    console.log(`${fname}  ${items.length}行  提示词${prompt.length}字`)
    idx++
  })
}
console.log(`\n共 ${idx - 1} 份提示词 -> ${outDir}`)
