# -*- coding: utf-8 -*-
"""从定稿脚本派生「焦点版」：老版六格视觉不变，仅副标题点主角 + 第1格金框高亮 + 另存文件名。"""
import io
src = 'scripts/gen-xhs-card.mjs'
dst = 'scripts/gen-xhs-card-focus.mjs'
s = io.open(src, encoding='utf-8').read()

# 1) 另存文件名，绝不覆盖今日已发布 png
old_out = 'const out = path.join(outDir, `${y}-${String(m).padStart(2, \'0\')}-${String(d).padStart(2, \'0\')}.png`)'
new_out = 'const out = path.join(outDir, `${y}-${String(m).padStart(2, \'0\')}-${String(d).padStart(2, \'0\')}-焦点版.png`)'
assert old_out in s, 'out line not found'
s = s.replace(old_out, new_out, 1)

# 2) 副标题点出今日主角（其余标题/徽章/统计条/六格/底部全部不动）
old_sub = "ctx.fillText('每天人工核对 · 规则以官方页面为准', 82, 352)"
new_sub = "ctx.fillText('今日主角：小浣熊9000积分新人礼 · 规则以官方为准', 82, 352)"
assert old_sub in s, 'subtitle line not found'
s = s.replace(old_sub, new_sub, 1)

# 3) 第1格（当日主角）金框高亮：在白底绘制后追加描边
old_cell = "  ctx.fillStyle = 'rgba(255,255,255,.05)'\n  roundRect(ctx, 82, yy, 916, 86, 14); ctx.fill()"
new_cell = ("  ctx.fillStyle = 'rgba(255,255,255,.05)'\n"
            "  roundRect(ctx, 82, yy, 916, 86, 14); ctx.fill()\n"
            "  // 12-11 焦点版：当日主角（小浣熊）金框高亮，视觉其余不动\n"
            "  if (i === 0 && /小浣熊/.test(String(a.platform))) {\n"
            "    ctx.strokeStyle = 'rgba(255,215,106,.55)'\n"
            "    ctx.lineWidth = 2\n"
            "    roundRect(ctx, 82, yy, 916, 86, 14); ctx.stroke()\n"
            "  }")
assert old_cell in s, 'cell draw block not found'
s = s.replace(old_cell, new_cell, 1)

# 4) 写图后退出，避免覆盖今日已发布的对照表/分批清单等物料
old_w = "fs.writeFileSync(out, m2.buf)\nconsole.log('OK(描述版) ->', out"
new_w = "fs.writeFileSync(out, m2.buf)\nprocess.exit(0)\nconsole.log('OK(描述版) ->', out"
assert old_w in s, 'write line not found'
s = s.replace(old_w, new_w, 1)

io.open(dst, 'w', encoding='utf-8').write(s)
print('derived', dst, len(s), 'chars')
