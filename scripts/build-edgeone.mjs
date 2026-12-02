/**
 * EdgeOne 静态站导出
 *
 * 把「数据库里的活动 + 日报」预渲染成纯静态站点，输出到 edgeone-dist/：
 *   index.html                 首页（SPA，数据走 /api/activities）
 *   a/<id>/index.html          每个活动一个 SEO 落地页
 *   daily/index.html           日报列表
 *   daily/<date>/index.html    每篇日报
 *   weekly.html / weekly/      每周盘点页
 *   data/activities.json       活动快照（/api/activities 直接读它）
 *   data/digests.json          日报快照
 *   data/qr.svg                分享海报二维码（构建时预生成）
 *   sitemap.xml / robots.txt / og-cover.png
 *   edge-functions/api/*.js    边缘函数（activities / stats / visit / submit / qr）
 *
 * 用法：
 *   node scripts/build-edgeone.mjs                       # 只构建
 *   EDGEONE_SITE_URL=https://xxx.edgeone.app node scripts/build-edgeone.mjs
 *   node scripts/build-edgeone.mjs --push                # 构建并推送到 GitHub pages 分支
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import QRCode from 'qrcode'
import { activityPage, dailyIndexPage, dailyPostPage, escapeHtml } from '../pages.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const OUT = path.join(ROOT, 'edgeone-dist')

const BACKEND = 'https://ai-credit-hub-44763.app.workbuddy.host'
const SHARE = 'RIOZLFZCRN'
const SITE_URL = String(process.env.EDGEONE_SITE_URL || 'https://ai-freebie-radar.edgeone.app').replace(/\/+$/, '')
const REPO = 'https://github.com/haiying-ai/ai-freebie-radar.git'
const PUSH = process.argv.includes('--push')

function log(...a) { console.log('[edgeone]', ...a) }
function write(rel, content) {
  const p = path.join(OUT, rel)
  fs.mkdirSync(path.dirname(p), { recursive: true })
  fs.writeFileSync(p, content)
}

async function getJson(url) {
  const r = await fetch(url, { headers: { 'Cache-Control': 'no-cache' } })
  if (!r.ok) throw new Error(`${url} -> HTTP ${r.status}`)
  return r.json()
}

function dayOf(v) { return String(v || '').slice(0, 10) }

async function main() {
  log('站点地址:', SITE_URL)
  log('拉取线上数据…')
  // 权威源 = 本地快照 data/*.json（每日定时任务落盘）；线上接口仅作备份。
  // 2026-12-02 修复双源分叉：之前线上接口优先，数据库被隔离后只回填到旧数据（79 条），
  // 静态站因此与小红书快照（93 条）不一致。改为快照优先，云库降级。
  async function getData(apiPath, localFile) {
    const p = path.join(ROOT, localFile)
    if (fs.existsSync(p)) {
      try {
        const local = JSON.parse(fs.readFileSync(p, 'utf8'))
        if (Array.isArray(local?.data) && local.data.length) {
          log(`使用本地权威快照 ${localFile}（${local.data.length} 条）`)
          return local
        }
      } catch (e) { log(`本地快照 ${localFile} 解析失败，降级线上：${e.message}`) }
    }
    return await getJson(`${BACKEND}${apiPath}?sharecode=${SHARE}`)
  }
  const actsRes = await getData('/api/activities', 'data/activities.json')
  const digRes = await getData('/api/digest', 'data/digests.json')
  const activities = Array.isArray(actsRes.data) ? actsRes.data : []
  const digests = (Array.isArray(digRes.data) ? digRes.data : []).filter(d => d && dayOf(d.digest_date))
  log(`活动 ${activities.length} 条 / 日报 ${digests.length} 篇`)

  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })

  /* ---------- 首页 ---------- */
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
  const BACKEND_HOST = new URL(BACKEND).host
  const SITE_HOST = new URL(SITE_URL).host
  // 先替换完整地址（连协议一起换），否则部署到 http 站点时会残留 https://<ip>
  html = html.split(BACKEND).join(SITE_URL)
  html = html.split(BACKEND_HOST).join(SITE_HOST)
  html = html.split(`?sharecode=${SHARE}`).join('')
  write('index.html', html)

  /* ---------- 每周盘点 ---------- */
  let weekly = fs.readFileSync(path.join(ROOT, 'weekly.html'), 'utf8')
  weekly = weekly.split(BACKEND).join(SITE_URL)
  weekly = weekly.split(BACKEND_HOST).join(SITE_HOST)
  weekly = weekly.split(`?sharecode=${SHARE}`).join('')
  write('weekly.html', weekly)
  write('weekly/index.html', weekly)

  /* ---------- 数据快照 ---------- */
  write('data/activities.json', JSON.stringify({
    data: activities,
    syncedAt: actsRes?.syncedAt || new Date().toISOString(),
  }, null, 0))
  write('data/digests.json', JSON.stringify({ data: digests }, null, 0))

  /* ---------- 活动详情页 ---------- */
  const active = activities.filter(a => (a.status || 'active') === 'active')
  for (const a of activities) {
    const related = active
      .filter(r => r.id !== a.id && (!a.category || r.category === a.category))
      .slice(0, 5)
    const page = activityPage(a, {
      related,
      canonical: `${SITE_URL}/a/${a.id}`,
      ogImage: `${SITE_URL}/og-cover.png`,
      homeUrl: '/',
    })
    write(`a/${a.id}/index.html`, page)
  }
  log(`详情页 ${activities.length} 个`)

  /* ---------- 日报 ---------- */
  write('daily/index.html', dailyIndexPage(
    digests.map(d => ({ digest_date: dayOf(d.digest_date), title: d.title, body: d.body })),
    { canonical: `${SITE_URL}/daily`, ogImage: `${SITE_URL}/og-cover.png`, homeUrl: '/' }
  ))
  for (const d of digests) {
    const date = dayOf(d.digest_date)
    write(`daily/${date}/index.html`, dailyPostPage(
      { digest_date: date, title: d.title, body: d.body },
      { canonical: `${SITE_URL}/daily/${date}`, ogImage: `${SITE_URL}/og-cover.png`, homeUrl: '/' }
    ))
  }
  log(`日报页 ${digests.length + 1} 个`)

  /* ---------- sitemap / robots ---------- */
  const nowIso = new Date().toISOString()
  const urls = [
    { loc: `${SITE_URL}/`, lastmod: nowIso, freq: 'daily', pr: '1.0' },
    { loc: `${SITE_URL}/daily`, lastmod: nowIso, freq: 'daily', pr: '0.8' },
    { loc: `${SITE_URL}/weekly`, lastmod: nowIso, freq: 'weekly', pr: '0.7' },
    ...activities.map(a => ({ loc: `${SITE_URL}/a/${a.id}`, lastmod: a.last_updated || nowIso, freq: 'weekly', pr: '0.7' })),
    ...digests.map(d => ({ loc: `${SITE_URL}/daily/${dayOf(d.digest_date)}`, lastmod: d.updated_at || d.digest_date || nowIso, freq: 'monthly', pr: '0.6' })),
  ]
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${escapeHtml(u.loc)}</loc><lastmod>${new Date(u.lastmod).toISOString().slice(0, 10)}</lastmod><changefreq>${u.freq}</changefreq><priority>${u.pr}</priority></url>`).join('\n')}
</urlset>`)
  write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`)

  /* ---------- RSS / llms.txt ---------- */
  const feedItems = active.slice(0, 50).map(a => `  <item>
    <title>${escapeHtml(`[${a.platform}] ${a.title}`)}</title>
    <link>${escapeHtml(`${SITE_URL}/a/${a.id}`)}</link>
    <guid isPermaLink="true">${escapeHtml(`${SITE_URL}/a/${a.id}`)}</guid>
    <description>${escapeHtml(`${a.credit_value ? '额度：' + a.credit_value + '。' : ''}${a.summary || a.rules || ''}`)}</description>
    <pubDate>${new Date(a.last_updated || nowIso).toUTCString()}</pubDate>
  </item>`).join('\n')
  write('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>AI资源白嫖雷达 · 进行中活动</title>
  <link>${escapeHtml(SITE_URL + '/')}</link>
  <description>各平台免费 AI 资源活动每日汇总（额度、截止时间、领取方式）</description>
  <language>zh-CN</language>
  <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
  <atom:link href="${escapeHtml(`${SITE_URL}/feed.xml`)}" rel="self" type="application/rss+xml" />
${feedItems}
</channel>
</rss>`)
  write('llms.txt', `# AI资源白嫖雷达

> 汇总各平台官方渠道公开的免费 AI 资源活动（对话积分 / 模型API额度 / 云服务器算力 / 视频图片生成额度等），每日自动同步，标注额度、截止时间与领取方式。

本站是开源项目（MIT）：https://github.com/haiying-ai/ai-freebie-radar

## 页面

- [首页](${SITE_URL}/)：全部活动列表，支持按状态/平台/资源类型筛选
- [日报](${SITE_URL}/daily)：每日 AI 资源动态日报归档
- [每周盘点](${SITE_URL}/weekly)：本周新增、即将截止、高价值 TOP、平台分布

## 机器可读数据

- [活动数据 JSON](${SITE_URL}/data/activities.json)：全量活动，字段含 platform/title/credit_value/summary/rules/url/status/expires_at/category/last_updated
- [RSS 订阅](${SITE_URL}/feed.xml)：进行中活动（最多 50 条，按更新时间排序）
- [站点地图](${SITE_URL}/sitemap.xml)：全部页面索引

## 使用建议

- 引用活动信息时以 expires_at 判断时效，status 为 active 且未过期的才可领取
- 每条活动详情页为 ${SITE_URL}/a/<id>
- 数据每日上午（Asia/Shanghai）自动更新
`)
  log('feed.xml + llms.txt 生成')

  /* ---------- 静态资源 ---------- */
  const cover = path.join(ROOT, 'article-images', 'cover-2.35x1.png')
  if (fs.existsSync(cover)) write('og-cover.png', fs.readFileSync(cover))
  const logo = path.join(ROOT, '小红书分享', '头像-雷达logo.png')
  if (fs.existsSync(logo)) write('favicon-96.png', fs.readFileSync(logo))

  const qr = await QRCode.toString(`${SITE_URL}/`, {
    type: 'svg', margin: 1, width: 480, errorCorrectionLevel: 'M',
    color: { dark: '#0b0f1a', light: '#ffffff' },
  })
  write('data/qr.svg', qr)

  /* ---------- 边缘函数 ---------- */
  const fnSrc = path.join(ROOT, 'edgeone', 'functions')
  const fnDst = path.join(OUT, 'edge-functions')
  fs.cpSync(fnSrc, fnDst, { recursive: true })
  log('边缘函数已复制:', fs.readdirSync(path.join(fnDst, 'api')).join(', '))

  const size = execFileSync('du', ['-sh', OUT], { encoding: 'utf8' }).split('\t')[0]
  log(`构建完成 → edgeone-dist（${size.trim()}）`)

  if (PUSH) {
    log('推送到 GitHub pages 分支…')
    const run = (cmd, args, cwd = OUT) => execFileSync(cmd, args, { cwd, stdio: 'inherit' })
    if (!fs.existsSync(path.join(OUT, '.git'))) run('git', ['init', '-q'])
    run('git', ['checkout', '-q', '-B', 'pages'])
    run('git', ['add', '-A'])
    try {
      run('git', ['commit', '-q', '-m', `chore: 静态站构建 ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`])
    } catch (e) { log('无变更，跳过提交') }
    run('git', ['push', '-f', REPO, 'pages'])
    log('已推送：branch pages')
  }
}

main().catch(e => {
  console.error('[edgeone] 构建失败:', e)
  process.exit(1)
})
