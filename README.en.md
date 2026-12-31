<div align="center">

# AI Freebie Radar

<!-- DYNAMIC:HEADLINE START -->
**A daily-verified index of free AI credits, GPU compute, API tokens and video-generation quotas across 174 platforms — one page, expired offers removed automatically.**
<!-- DYNAMIC:HEADLINE END -->

[![Live demo](https://img.shields.io/badge/Live%20demo-visit-7c5cff)](https://ai-credit-hub-44763.app.workbuddy.host/?sharecode=RIOZLFZCRN)
[![Node](https://img.shields.io/badge/node-%E2%89%A518-339933)](https://nodejs.org/)
[![Dependencies](https://img.shields.io/badge/dependencies-2-blue)](package.json)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)

[Live demo](https://ai-credit-hub-44763.app.workbuddy.host/?sharecode=RIOZLFZCRN) · [Features](#features) · [Quick start](#quick-start) · [中文](README.md)

![Homepage](docs/screenshots/01-home.png)

</div>

---

<!-- DYNAMIC:STATS START -->
### 📊 Live stats (auto-verified daily at 09:10 CST)

<img src="assets/readme-badges/badge-6-en-active.svg" alt="Active offers: 176" height="32" valign="middle"> <img src="assets/readme-badges/badge-7-en-plat.svg" alt="Platforms: 174" height="32" valign="middle"> <img src="assets/readme-badges/badge-8-en-total.svg" alt="Total listings: 209" height="32" valign="middle"> <img src="assets/readme-badges/badge-9-en-new.svg" alt="New today: 8" height="32" valign="middle"> <img src="assets/readme-badges/badge-10-en-val.svg" alt="Free credits: 6300M Tokens" height="32" valign="middle">

**🆖 New today (Dec 31)**

| Platform | Credits | Category |
|---|---|---|
| **Cohere** | 每月 1000 次 API 调用（Trial Key） | 模型API额度 |
| **Openference** | DeepSeek-V4.1-Flash-1214-Free… · 至 2027-01-31 | 模型API额度 |
| **Onysoft AI Gateway** | 38 款模型 $0 调用（每账号每天 50 次） · 至 2027-01-01 | 模型API额度 |
| **巨章 DesireCore** | 动态月度免费 Credits + 排队池（软件 ¥0 永久） | Agent搭建额度 |
| **Gesso** | 每月 120 Credits（最多约 40 次生成） | 图片生成 |
| **Genspark** | 每天 100 Credits（终身总额上限）+ 1GB… · 至 2027-06-30 | 对话积分 |
| **Viktor** | 最高 $100 免费 Credits（免绑卡、不过期） | Agent搭建额度 |
| **蚂蚁百灵** | 每月10元Token抵扣券 + 一次性20元消费券 | 模型API额度 |

> 📡 **176** active offers · **174** platforms / **209** listings in total, each with credits / validity / how-to-get, auto-delisted on expiry → **[Browse all](https://ai-credit-hub-44763.app.workbuddy.host/?sharecode=RIOZLFZCRN)**

<sub>Data snapshot: 2026-12-31 09:40 (UTC) · Est. value is our own estimate from official unit prices, for reference only · Terms apply per each platform</sub>
<!-- DYNAMIC:STATS END -->

## The problem

Almost every AI platform is buying users with free credits: video-generation points from Kling and Jimeng, free GPU hours from ModelScope, millions of tokens from LLM providers, server trials from cloud vendors, deployment credits from developer tools.

The offers live on 80+ separate marketing pages and expire without notice. Curated "awesome free AI" lists go stale within weeks, so you end up with a directory of dead links.

## What this does

A scheduled job verifies every listed offer once a day at 09:30 — it re-checks the campaign URL and status, marks expired entries as dead, and removes them from the default view. Each listing shows what you get, how long it lasts, how to claim it, and when it was last verified.

## Features

| Module | Description |
|---|---|
| Five-way filter | Status, keyword, platform, resource type (compute / API / tools / video), platform category |
| Value sorting | Offers ranked by a composite score of quota / threshold / deadline / category / freshness, with a 🔥 badge; one click to switch back to "recently updated" |
| New-only | Remembers your last visit and filters offers updated since, with a "new" badge |
| Worth-claiming hints | Each card auto-generates a "💡 why it's worth claiming" line: deadline urgency, quota tier, claim threshold |
| Weekly recap | Standalone `/weekly` page: this week's updates, closing soon, top-10 value picks, platform distribution — recomputed each Monday |
| Light / dark theme | One-click theme switch with local preference; exported posters stay dark |
| Daily sync | Built-in scheduler verifies links and status, delists expired offers |
| SEO ready | Per-offer landing pages at `/a/<id>`, daily digest pages, `/weekly`, `sitemap.xml`, JSON-LD, OG cards |
| RSS / llms.txt | `/feed.xml` subscribes active offers; `/llms.txt` exposes site data to AI tools |
| Submission review | Anyone can submit an offer; approval happens through a tokenized link, no admin login needed |
| Admin console | `/admin?key=<secret>` — pending queue, manual sync, stats |
| Share poster | Client-side Canvas poster at 1080×1440 with QR code |
| Daily digest | Auto-generated digest per sync run, archived by date |
| Graceful degradation | When the database is unreachable, the frontend falls back to the static snapshot in `data/activities.json` — the page keeps working |
| Static export | `scripts/build-edgeone.mjs` exports a fully static site (pre-rendered pages + edge functions + KV visit counter) ready for free hosting on EdgeOne Pages / GitHub Pages |
| Zero framework | Native Node.js `http` server and vanilla frontend; 2 production dependencies |

## Quick start

> ⚡ **One-sentence deploy (no coding needed)**
>
> This project is open source. Paste the following sentence into your AI assistant (WorkBuddy, etc.) and it will set up a private deployment for you, then refresh the data with an automated scan every morning:
>
> **"Help me privately deploy the open-source project https://github.com/haiying-ai/ai-freebie-radar (AI Freebie Radar), set up a daily scheduled job that scans and updates free AI resource data every morning, and publish it online."**

Requires Node.js 18+ and a PostgreSQL database.

```bash
git clone https://github.com/haiying-ai/ai-freebie-radar.git
cd ai-freebie-radar
npm install
cp config.example.json config.json   # fill in database URL, admin key, sync schedule
npm start
```

The server renders offer pages server-side and runs the sync job in-process. See [`config.example.json`](config.example.json) for every option.

### Static hosting (EdgeOne Pages / GitHub Pages, free)

```bash
# Export the static site (fetches live API, falls back to the local snapshot in data/)
EDGEONE_SITE_URL=https://your-domain node scripts/build-edgeone.mjs

# Optionally push the build to a "pages" branch for Git-based import
EDGEONE_SITE_URL=https://your-domain node scripts/build-edgeone.mjs --push
```

The output in `edgeone-dist/` contains pre-rendered offer pages, digest pages, `sitemap.xml` and V8 edge functions (`activities` / `stats` / `visit` / `submit` / `qr`) that serve the API and store visit counters in KV — so the site stays fully functional without any database.

## Design notes

- **PostgreSQL with RLS on every table.** All writes go through `SECURITY DEFINER` functions that validate a server-side key, so the browser never holds write permission.
- **Native `http`, no Express.** Offer and digest pages are server-rendered for search engines; the app shell is a single-file SPA with no CDN dependency, so it loads on weak networks.
- **Verification is observable.** Every row stores its last-checked timestamp; the daily digest archive lets anyone confirm the data is actually fresh rather than trusting a badge.
- **It degrades gracefully.** If the database goes away (quota exhausted, outage), the frontend automatically serves the last synced snapshot and a static export can run the whole site without a database.

## Scope and disclaimer

This project only aggregates publicly announced free-tier campaigns and links back to their source. It does not operate accounts on anyone's behalf and charges no fees. Offer terms are governed by each platform's own page.

## License

[MIT](LICENSE)
