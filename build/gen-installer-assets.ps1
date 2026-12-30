# gen-installer-assets.ps1 —— 已废弃（2026-12-30）
#
# 本脚本旧版绘制深蓝显示器 + 四色任务点，属于已移除的早期品牌方案，且硬编码本机绝对路径。
# NSIS 安装头图 / 安装侧栏 / 卸载侧栏（PNG + 24 位 BMP）现统一由 npm run icons:gen 生成。

Write-Error "gen-installer-assets.ps1 已废弃：请改用 npm run icons:gen（规格源 src/shared/brand.ts）。"
exit 1
